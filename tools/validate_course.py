#!/usr/bin/env python3
"""Structural and pedagogical validator for the HIST 1302 course data.

`check_sources.py` proves that every quotation exists on the page it cites.
This script proves something different: that the course *data itself* is
well-formed and internally consistent -- every module complete, every answer
index inside its option list, every glossary term actually used in the
reading, no duplicated sentences, no options that mean the same thing.

It parses `js/data.js` with Node (no npm packages, no bundler) and validates
the resulting object in pure Python.

    python tools/validate_course.py
    python tools/validate_course.py --strict      # warnings fail too
    python tools/validate_course.py --json out.json

Exit code 1 on any error.

The tone rules in the LINT section are adapted from OpenMAIC's teaching skills
(THU-MAIC/OpenMAIC, MIT): a claim must carry its conditions and units, an
unsupported premise must not be repeated, and a summary must not be stronger
than the evidence behind it. Those are checkable, which is why they live here
instead of in a style guide nobody runs.
"""

from __future__ import annotations

import argparse
import json
import re
import subprocess
import sys
import unicodedata
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
DATA = ROOT / "js" / "data.js"

REQUIRED = [
    "id", "number", "theme", "title", "era", "tagline", "objectives",
    "video", "reading", "matching", "ordering", "flashcards", "source", "quiz",
]

FIELDS = {
    "id": "module id (short, unique, e.g. m1)",
    "number": "module number",
    "theme": "colour theme",
    "title": "module title",
    "era": "date range",
    "tagline": "one-sentence hook",
    "objectives": "learning objectives",
    "video": "video block",
    "reading": "reading block",
    "matching": "matching game",
    "ordering": "timeline game",
    "flashcards": "flashcard deck",
    "source": "primary source block",
    "quiz": "quiz questions",
}

TERM_RE = re.compile(r"<span class='term'\s*data-def='([^']*)'\s*>(.*?)</span>", re.S)
TERM_BARE_RE = re.compile(r"<span class='term'[^>]*>", re.I)
TAG_RE = re.compile(r"<[^>]+>")
SENT_SPLIT = re.compile(r"(?<=[.!?])\s+")

ABSOLUTES = re.compile(
    r"\b(everyone|no one|nobody|all Americans|invariably)\b", re.I)
SUPERLATIVES = re.compile(
    r"\b(most|greatest|biggest|largest|worst|best)\s+(\w+\s+){0,3}"
    r"(important|significant|powerful|influential|deadly|violent|corrupt|successful)\b", re.I)
VAGUE_CAUSE = re.compile(r"^(this|that|which)\s+(led to|caused|meant|made|produced|resulted in)\b", re.I)
INTENSIFIERS = re.compile(r"\b(obviously|clearly|naturally|of course|undoubtedly|without doubt|needless to say)\b", re.I)
PROOF = re.compile(r"\b(proves|proved|proof that)\b", re.I)
PLACEHOLDER = re.compile(r"\b(lorem ipsum|todo|tbd|placeholder|xxx)\b", re.I)
YEAR_RE = re.compile(r"\b(1[6-9]\d\d|20\d\d)\b")

errors: list[str] = []
warnings: list[str] = []


def err(code: str, where: str, msg: str) -> None:
    errors.append(f"[{code}] {where}: {msg}")


def warn(code: str, where: str, msg: str) -> None:
    warnings.append(f"[{code}] {where}: {msg}")


# ---------------------------------------------------------------- loading

NODE_DUMP = r"""
const fs = require('fs');
const path = process.argv[1];
let src = fs.readFileSync(path, 'utf8');
if (src.charCodeAt(0) === 0xFEFF) src = src.slice(1);
const COURSE = new Function(src + '; return typeof COURSE !== "undefined" ? COURSE : null;')();
process.stdout.write(JSON.stringify(COURSE));
"""


def load_course() -> dict:
    if not DATA.exists():
        sys.exit(f"cannot find {DATA}")
    try:
        out = subprocess.run(
            ["node", "-e", NODE_DUMP, str(DATA)],
            capture_output=True, text=False, timeout=60,
        )
    except FileNotFoundError:
        sys.exit("node is required to parse js/data.js (it is only used as a JS parser here)")
    except subprocess.TimeoutExpired:
        sys.exit("node timed out while parsing js/data.js")
    if out.returncode != 0:
        sys.exit("node could not evaluate js/data.js:\n" + out.stderr.decode("utf-8", "replace"))
    raw = out.stdout.decode("utf-8", "replace")
    if not raw.strip() or raw.strip() == "null":
        sys.exit("js/data.js did not define COURSE")
    return json.loads(raw)


# ---------------------------------------------------------------- helpers

def plain(s: str) -> str:
    return TAG_RE.sub("", s or "")


def is_text(v) -> bool:
    return isinstance(v, str) and v.strip() != ""


def strings(v) -> list[str]:
    return [x for x in v if isinstance(x, str)] if isinstance(v, list) else []


def norm_key(s: str) -> str:
    s = unicodedata.normalize("NFKD", plain(s)).encode("ascii", "ignore").decode()
    return re.sub(r"[^a-z0-9]+", " ", s.lower()).strip()


def similar(a: str, b: str) -> float:
    """Token-level Jaccard; good enough to spot options that say the same thing."""
    ta, tb = set(norm_key(a).split()), set(norm_key(b).split())
    if not ta or not tb:
        return 0.0
    return len(ta & tb) / len(ta | tb)


def sentences(text: str) -> list[str]:
    return [s.strip() for s in SENT_SPLIT.split(plain(text)) if s.strip()]


def collect_text(obj) -> list[str]:
    if isinstance(obj, str):
        return [obj]
    if isinstance(obj, dict):
        out = []
        for v in obj.values():
            out.extend(collect_text(v))
        return out
    if isinstance(obj, list):
        out = []
        for v in obj:
            out.extend(collect_text(v))
        return out
    return []


def _stems(s: str) -> list[str]:
    """Crude stem: 7 characters is enough to match plural and inflected forms."""
    return [t[:7] for t in norm_key(s).split()]


def appears(term: str, haystack_norm: str) -> bool:
    """All of the term's stems occur in the text (order-insensitive, so
    'initiative, referendum and recall' still matches 'initiative referendum recall')."""
    t = _stems(term)
    if not t:
        return False
    h = {x[:7] for x in haystack_norm.split()}
    return all(x in h for x in t)


def check_mcq(items, where: str, min_n: int = 1) -> None:
    if not isinstance(items, list) or len(items) < min_n:
        err("Q00", where, f"expected at least {min_n} question(s)")
        return
    answers: list[int] = []
    for i, q in enumerate(items, 1):
        w = f"{where} q{i}"
        if not isinstance(q, dict):
            err("Q01", w, "question is not an object")
            continue
        for key in ("q", "explain"):
            if not is_text(q.get(key)):
                err("Q01", w, f"missing `{key}`")
        opts = q.get("options")
        if not isinstance(opts, list) or len(opts) < 2:
            err("Q02", w, "`options` must be a list of at least 2 choices")
            continue
        if len(opts) != 4:
            warn("Q03", w, f"{len(opts)} options (4 is the house style)")
        ans = q.get("answer")
        if not isinstance(ans, int) or isinstance(ans, bool):
            err("Q04", w, "`answer` must be an integer index")
        elif not 0 <= ans < len(opts):
            err("Q04", w, f"`answer` {ans} is outside 0..{len(opts) - 1}")
        else:
            answers.append(ans)
        seen = {}
        for j, o in enumerate(opts):
            if not is_text(o):
                err("Q05", w, f"option {j} is empty")
                continue
            k = norm_key(o)
            if k in seen:
                err("Q06", w, f"options {seen[k]} and {j} are identical")
            seen[k] = j
        for a in range(len(opts)):
            for b in range(a + 1, len(opts)):
                if not (is_text(opts[a]) and is_text(opts[b])):
                    continue
                s = similar(opts[a], opts[b])
                if s >= 0.82:
                    warn("Q07", w, f"options {a} and {b} overlap {s:.0%} -- may be ambiguous")

    # a deck where the answer is nearly always in the same slot teaches the slot, not the history
    if len(answers) >= 4:
        top = max(set(answers), key=answers.count)
        share = answers.count(top) / len(answers)
        if share > 0.6:
            warn("Q08", where, f"answer index {top} is correct in {share:.0%} of questions -- shuffle the options")


def lint_text(text: str, where: str) -> None:
    p = plain(text)
    if "\ufffd" in text:
        err("T01", where, "contains U+FFFD (encoding damage)")
    if "  " in p:
        warn("T02", where, "double space")
    if PLACEHOLDER.search(p):
        err("T03", where, f"placeholder text: {PLACEHOLDER.search(p).group(0)!r}")
    for s in sentences(p):
        words = len(s.split())
        if ABSOLUTES.search(s):
            warn("L01", where, f"absolute claim ({ABSOLUTES.search(s).group(0)!r}): {s[:80]}...")
        m = SUPERLATIVES.search(s)
        if m and not re.search(r"\d", s):
            warn("L02", where, f"superlative without a figure ({m.group(0)!r}): {s[:80]}...")
        if VAGUE_CAUSE.search(s):
            warn("L03", where, f"causal claim with a bare pronoun subject: {s[:80]}...")
        if INTENSIFIERS.search(s):
            warn("L04", where, f"intensifier standing in for evidence ({INTENSIFIERS.search(s).group(0)!r})")
        if PROOF.search(s):
            warn("L05", where, f"history rarely 'proves' ({PROOF.search(s).group(0)!r}): {s[:70]}...")
        if words > 55:
            warn("L06", where, f"sentence of {words} words -- split it")


# ---------------------------------------------------------------- validators

def validate_module(m: dict, idx: int) -> None:
    mid = m.get("id") if isinstance(m, dict) else None
    where = mid or f"module[{idx}]"
    if not isinstance(m, dict):
        err("M00", where, "module is not an object")
        return

    missing = [k for k in REQUIRED if k not in m]
    if missing:
        err("M01", where, "missing required field(s): " + ", ".join(f"`{k}` ({FIELDS.get(k, '')})" for k in missing))
    for k in ("id", "title", "era", "tagline", "theme"):
        if k in m and not is_text(m[k]):
            err("M02", where, f"`{k}` must be a non-empty string")
    if not isinstance(m.get("number"), int):
        err("M02", where, "`number` must be an integer")

    # objectives
    objs = m.get("objectives")
    if not isinstance(objs, list) or len(objs) < 2:
        err("M03", where, "`objectives` needs at least 2 entries")
    else:
        for o in objs:
            if not is_text(o):
                err("M03", where, "objective is empty")
        for a in range(len(objs)):
            for b in range(a + 1, len(objs)):
                if is_text(objs[a]) and is_text(objs[b]) and similar(objs[a], objs[b]) >= 0.8:
                    warn("M04", where, f"objectives {a + 1} and {b + 1} overlap")

    # video
    v = m.get("video")
    if not isinstance(v, dict):
        err("V00", where, "`video` is not an object")
    else:
        vid = v.get("id") or ""
        if not re.fullmatch(r"[A-Za-z0-9_-]{11}", str(vid)):
            err("V01", where, f"video id {vid!r} is not a YouTube id (11 chars of [A-Za-z0-9_-])")
        for k in ("title", "credit", "question"):
            if not is_text(v.get(k)):
                err("V02", where, f"video.{k} is missing")

    # reading
    r = m.get("reading")
    prose: list[str] = []
    module_text = norm_key(" ".join(collect_text(m)))
    if not isinstance(r, dict):
        err("R00", where, "`reading` is not an object")
    else:
        if not is_text(r.get("lede")):
            err("R01", where, "reading.lede is missing")
        else:
            prose.append(r["lede"])
        sections = r.get("sections")
        if not isinstance(sections, list) or len(sections) < 2:
            err("R02", where, "reading.sections needs at least 2 sections")
            sections = []
        for i, s in enumerate(sections, 1):
            if not isinstance(s, dict) or not is_text(s.get("h")) or not is_text(s.get("p")):
                err("R03", where, f"reading section {i} needs `h` and `p`")
                continue
            prose.append(s["p"])
            if len(s["p"].split()) > 220:
                warn("R04", where, f"section {i} is {len(s['p'].split())} words -- consider splitting")
            for defn, label in TERM_RE.findall(s["p"]):
                if not defn.strip():
                    err("R05", where, f"term {label!r} has an empty data-def")
            if TERM_BARE_RE.search(s["p"]) and not TERM_RE.search(s["p"]):
                err("R06", where, f"section {i} has a malformed <span class='term'> (no data-def)")
            opens = s["p"].count("<span")
            closes = s["p"].count("</span>")
            if opens != closes:
                err("R07", where, f"section {i}: {opens} <span> vs {closes} </span>")

        terms = {norm_key(label): defn for defn, label in TERM_RE.findall(" ".join(prose))}
        _ = terms  # inline definitions are independent of the glossary by design
        body = norm_key(" ".join(prose))
        gloss = r.get("glossary")
        if not isinstance(gloss, list) or len(gloss) < 3:
            err("R08", where, "reading.glossary needs at least 3 entries")
            gloss = []
        gterms = {}
        for g in gloss:
            if not isinstance(g, dict) or not is_text(g.get("t")) or not is_text(g.get("d")):
                err("R09", where, "glossary entry needs `t` and `d`")
                continue
            gterms[norm_key(g["t"])] = g["d"]
        for t in gterms:
            if not t:
                continue
            if not appears(t, body):
                err("R10", where, f"glossary term {t!r} never appears in the reading")
            elif not appears(t, module_text):
                err("R10", where, f"glossary term {t!r} appears in no part of the module")

    # matching
    ma = m.get("matching")
    if not isinstance(ma, dict):
        err("A00", where, "`matching` is not an object")
    else:
        for k in ("title", "prompt"):
            if not is_text(ma.get(k)):
                err("A01", where, f"matching.{k} is missing")
        pairs = ma.get("pairs")
        if not isinstance(pairs, list) or len(pairs) < 3:
            err("A02", where, "matching.pairs needs at least 3 pairs")
            pairs = []
        for side in ("a", "b"):
            vals = [norm_key(p.get(side, "")) for p in pairs if isinstance(p, dict)]
            if len(set(vals)) != len(vals):
                err("A03", where, f"duplicate value in matching side `{side}` -- two rows would be interchangeable")
        for i, p in enumerate(pairs, 1):
            if not isinstance(p, dict) or not is_text(p.get("a")) or not is_text(p.get("b")):
                err("A04", where, f"matching pair {i} needs `a` and `b`")

    # ordering
    o = m.get("ordering")
    if not isinstance(o, dict):
        err("O00", where, "`ordering` is not an object")
    else:
        for k in ("title", "prompt"):
            if not is_text(o.get(k)):
                err("O01", where, f"ordering.{k} is missing")
        items = o.get("items")
        if not isinstance(items, list) or len(items) < 4:
            err("O02", where, "ordering.items needs at least 4 events")
            items = []
        years = []
        for i, it in enumerate(items, 1):
            if not isinstance(it, dict) or not is_text(it.get("text")) or not is_text(str(it.get("year", ""))):
                err("O03", where, f"ordering item {i} needs `year` and `text`")
                continue
            if not re.fullmatch(r"\d{4}", str(it["year"])):
                err("O04", where, f"ordering item {i} year {it['year']!r} is not a 4-digit year")
            years.append(str(it["year"]))
            if YEAR_RE.search(plain(it["text"])):
                warn("O05", where, f"ordering item {i} text repeats its own year ({it['year']}) -- the timeline is meant to be solved by position")
        if len(set(years)) != len(years):
            warn("O06", where, "two ordering items share a year -- the correct order is ambiguous")

    # flashcards
    f = m.get("flashcards")
    if not isinstance(f, list) or len(f) < 3:
        err("F01", where, "flashcards needs at least 3 cards")
        f = []
    fronts = {}
    for i, c in enumerate(f, 1):
        if not isinstance(c, dict) or not is_text(c.get("front")) or not is_text(c.get("back")):
            err("F02", where, f"flashcard {i} needs `front` and `back`")
            continue
        k = norm_key(c["front"])
        if k in fronts:
            err("F03", where, f"flashcards {fronts[k]} and {i} have the same front")
        fronts[k] = i
        if len(c["back"].split()) > 40:
            warn("F04", where, f"flashcard {i} back is {len(c['back'].split())} words")

    # primary source
    s = m.get("source")
    if not isinstance(s, dict):
        err("S00", where, "`source` is not an object")
    else:
        for k in ("meta", "title", "text", "credit"):
            if not is_text(s.get(k)):
                err("S01", where, f"source.{k} is missing")
        url = s.get("url")
        if not is_text(url):
            err("S02", where, "source.url is missing -- a quotation with no link cannot be verified")
        elif not str(url).startswith("https://"):
            err("S02", where, f"source.url must be https ({url})")
        if not is_text(s.get("urlLabel")):
            err("S03", where, "source.urlLabel is missing -- the link needs a human label")
        if is_text(s.get("text")) and "[...]" not in s["text"] and len(s["text"].split()) > 90:
            warn("S04", where, "long source excerpt with no [...] elisions")
        if is_text(s.get("text")) and re.search(r"<[a-z/][^>]*>", s["text"], re.I):
            err("S05", where, "source.text contains HTML markup -- a quotation must be plain text")
        check_mcq(s.get("questions"), f"{where} source", min_n=2)

    # quiz
    check_mcq(m.get("quiz"), f"{where} quiz", min_n=3)

    # duplicate-sentence detection across the whole module prose
    pool: list[str] = list(prose)
    for it in (o.get("items") or []) if isinstance(o, dict) else []:
        if isinstance(it, dict):
            pool.append(str(it.get("text", "")))
    for c in f:
        if isinstance(c, dict):
            pool.extend([str(c.get("back", "")), str(c.get("front", ""))])
    seen: dict[str, str] = {}
    for chunk in pool:
        for sent in sentences(chunk):
            if len(sent) < 45:
                continue
            k = norm_key(sent)
            if k in seen:
                err("T04", where, f"repeated sentence (copy-paste): {sent[:70]}...")
            else:
                seen[k] = sent

    for chunk in pool:
        lint_text(chunk, where)


def validate(course: dict) -> None:
    if not isinstance(course, dict):
        err("C00", "COURSE", "is not an object")
        return
    for k in ("title", "subtitle"):
        if k in course and not is_text(course[k]):
            err("C01", "COURSE", f"`{k}` must be a non-empty string")
    mods = course.get("modules")
    if not isinstance(mods, list) or not mods:
        err("C02", "COURSE", "`modules` is empty")
        return

    ids, numbers = {}, {}
    for i, m in enumerate(mods):
        validate_module(m, i)
        if isinstance(m, dict):
            mid = m.get("id")
            if is_text(mid):
                if mid in ids:
                    err("C03", mid, f"duplicate module id (also module {ids[mid] + 1})")
                ids[mid] = i
            n = m.get("number")
            if isinstance(n, int):
                if n in numbers:
                    err("C04", f"module[{i}]", f"duplicate module number {n}")
                numbers[n] = i
    expect = list(range(1, len(mods) + 1))
    if sorted(numbers) != expect:
        err("C05", "COURSE", f"module numbers are {sorted(numbers)}, expected {expect}")

    # the course claims exactly one primary source per module; enforce the pairing
    for m in mods:
        if isinstance(m, dict) and isinstance(m.get("source"), dict):
            if not is_text(m["source"].get("meta")) or "Primary source" not in m["source"]["meta"]:
                warn("C06", m.get("id", "?"), "source.meta does not say 'Primary source'")


def main() -> int:
    ap = argparse.ArgumentParser(description="Validate the HIST 1302 course data.")
    ap.add_argument("--json", metavar="PATH", help="write the report as JSON")
    ap.add_argument("--strict", action="store_true", help="treat warnings as failures")
    ap.add_argument("--quiet", action="store_true", help="only print the summary")
    args = ap.parse_args()

    try:
        sys.stdout.reconfigure(encoding="utf-8", errors="replace")
    except Exception:
        pass

    course = load_course()
    validate(course)

    mods = course.get("modules") or []
    nq = sum(len(m.get("quiz") or []) for m in mods if isinstance(m, dict))
    nsq = sum(len((m.get("source") or {}).get("questions") or []) for m in mods if isinstance(m, dict))
    nf = sum(len(m.get("flashcards") or []) for m in mods if isinstance(m, dict))
    nterms = sum(len((m.get("reading") or {}).get("glossary") or []) for m in mods if isinstance(m, dict))

    if not args.quiet:
        print(f"Validating {len(mods)} module(s)")
        print(f"  {nq} quiz questions, {nsq} source questions, {nf} flashcards, {nterms} glossary terms\n")
        for w in warnings:
            print("WARN " + w)
        if warnings:
            print()
        for e in errors:
            print("FAIL " + e)
        if errors:
            print()

    print("=" * 62)
    if errors:
        print(f"FAILED - {len(errors)} error(s), {len(warnings)} warning(s)")
    elif warnings and args.strict:
        print(f"FAILED (--strict) - 0 errors, {len(warnings)} warning(s)")
    else:
        print(f"PASSED - 0 errors, {len(warnings)} warning(s)")

    if args.json:
        Path(args.json).write_text(
            json.dumps({"ok": not errors, "errors": errors, "warnings": warnings,
                        "counts": {"modules": len(mods), "quiz": nq, "source_questions": nsq,
                                   "flashcards": nf, "glossary": nterms}},
                       indent=2, ensure_ascii=False),
            encoding="utf-8")
        print(f"report -> {args.json}")

    return 1 if (errors or (args.strict and warnings)) else 0


if __name__ == "__main__":
    sys.exit(main())
