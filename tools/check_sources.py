"""Verify every primary source and video in js/data.js (and verbatim RPG docs in
rpg/js/data.js) against the live web.

Why: a citation you cannot find on the page you cite is an invented citation.
This script turns that rule into a hard check, the same way Claudemy's
check_lessons.py refuses any lesson that cites a page the research never read.

For each primary source it checks:
  1. the URL answers 200 (and reports any redirect it had to follow);
  2. the quoted excerpt -- split on "[...]" -- actually appears on that page,
     ignoring case, curly quotes, dashes and hyphen/space differences.

For each video it checks the YouTube id resolves through oEmbed.

Usage:
    python tools/check_sources.py                 # human report, exit 1 on failure
    python tools/check_sources.py --json out.json # also write machine-readable results
    python tools/check_sources.py --timeout 30

Exit codes: 0 = everything verified, 1 = at least one hard failure.
No dependencies beyond the standard library.
"""
from __future__ import annotations

import argparse
import html
import json
import re
import ssl
import sys
import time
import urllib.error
import urllib.parse
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
DATA = ROOT / "js" / "data.js"
RPG_DATA = ROOT / "rpg" / "js" / "data.js"
UA = ("Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 "
      "(KHTML, like Gecko) Chrome/120.0 Safari/537.36")
MIN_CHUNK = 25  # characters; shorter fragments are too generic to prove anything

# Network outcomes that mean "ask again later", not "the citation is wrong"
RETRYABLE = {0, 429, 500, 502, 503, 504}
RETRY_AFTER = {429: 3, 503: 3}


# ---------------------------------------------------------------- parsing

def source_blocks(text: str) -> list[dict]:
    """Pull every `source: { ... }` block out of data.js with a tiny field reader."""
    blocks = []
    for m in re.finditer(r"source:\s*\{(.*?)\n\s{6}\},?\n", text, re.S):
        block = m.group(1)

        def field(name: str) -> str | None:
            f = re.search(rf'{name}:\s*"((?:[^"\\]|\\.)*)"', block)
            return f.group(1).replace('\\"', '"') if f else None

        title = field("title")
        if not title:
            continue
        blocks.append({
            "title": title,
            "url": field("url"),
            "urlLabel": field("urlLabel"),
            "credit": field("credit"),
            "text": field("text") or "",
        })
    return blocks


def video_ids(text: str) -> list[dict]:
    """Every `video: { id: "...", title: "..." }` pair."""
    out = []
    for m in re.finditer(r'video:\s*\{[^}]*?id:\s*"([\w-]{6,})"[^}]*?title:\s*"((?:[^"\\]|\\.)*)"', text, re.S):
        out.append({"id": m.group(1), "title": m.group(2).replace('\\"', '"')})
    return out


def rpg_doc_sources(text: str) -> list[dict]:
    """Pull doc entries out of rpg/js/data.js `docs: [ ... ]`.

    Every entry carrying sourceUrl is verified; an entry marked `verbatim: true`
    without a sourceUrl is reported so main() can fail on it.
    """
    m = re.search(r"\n  docs:\s*\[(.*?)\n  \],", text, re.S)
    if not m:
        return []
    out = []
    for item in re.finditer(r"\{\s*\n(.*?)\n    \},?", m.group(1), re.S):
        block = item.group(1)

        def field(name: str) -> str | None:
            f = re.search(rf'{name}:\s*"((?:[^"\\]|\\.)*)"', block)
            return f.group(1).replace('\\"', '"') if f else None

        verbatim = bool(re.search(r"\bverbatim:\s*true\b", block))
        url = field("sourceUrl")
        if not url and not verbatim:
            continue
        out.append({
            "title": f"[RPG] {field('title') or field('id') or 'doc'}",
            "url": url,
            "urlLabel": field("sourceLabel"),
            "credit": None,
            "text": field("quote") or "",
        })
    return out


# ------------------------------------------------------------ normalizing

def norm(s: str) -> str:
    s = html.unescape(s)
    s = re.sub(r"<[^>]+>", " ", s)          # tags -> space
    s = s.replace("\u00ad", "")              # soft hyphen
    s = re.sub(r"[\u200b-\u200d\ufeff]", "", s)  # zero-width
    s = (s.replace("\u2019", "'").replace("\u2018", "'")
          .replace("\u201c", '"').replace("\u201d", '"')
          .replace("\u2014", "-").replace("\u2013", "-")
          .replace("\xa0", " "))
    s = s.replace("-", " ")                  # hyphen / space equivalence
    s = re.sub(r"[ \t\r\n\f\v]+", " ", s)
    return s.strip().lower()


def chunks(excerpt: str) -> list[str]:
    parts = [p.strip() for p in re.split(r"\[\s*\.\.\.\s*\]", excerpt)]
    return [p for p in parts if len(norm(p)) >= MIN_CHUNK]


# --------------------------------------------------------------- fetching

def fetch(url: str, timeout: float, attempts: int = 3) -> tuple[int, str, str]:
    ctx = ssl.create_default_context()
    ctx.check_hostname = False
    ctx.verify_mode = ssl.CERT_NONE
    req = urllib.request.Request(url, headers={
        "User-Agent": UA,
        "Accept": "text/html,application/xhtml+xml,text/plain;q=0.9,*/*;q=0.8",
    })
    last: tuple[int, str, str] = (0, "", "not attempted")
    for i in range(attempts):
        try:
            with urllib.request.urlopen(req, timeout=timeout, context=ctx) as r:
                raw = r.read(4_000_000)
                ctype = r.headers.get("Content-Type") or ""
                if "charset=" in ctype.lower():
                    charset = ctype.lower().split("charset=")[1].split(";")[0].strip()
                else:
                    charset = "utf-8"
                try:
                    body = raw.decode(charset, "replace")
                except LookupError:
                    body = raw.decode("utf-8", "replace")
                return r.status, body, r.geturl()
        except urllib.error.HTTPError as e:
            last = (e.code, "", url)
            if e.code not in RETRYABLE or i == attempts - 1:
                return last
            wait = RETRY_AFTER.get(e.code, 2 * (i + 1))
            try:  # respect a server-provided hint when there is one
                wait = max(wait, int(e.headers.get("Retry-After") or 0))
            except (TypeError, ValueError):
                pass
            time.sleep(wait)
        except Exception as e:  # noqa: BLE001 - network errors are results here
            last = (0, "", f"{type(e).__name__}: {e}")
            if i == attempts - 1:
                return last
            time.sleep(2 * (i + 1))
    return last


def check_youtube(vid: str, timeout: float) -> tuple[int, str]:
    q = urllib.parse.urlencode({
        "url": f"https://www.youtube.com/watch?v={vid}",
        "format": "json",
    })
    status, _, _ = fetch(f"https://www.youtube.com/oembed?{q}", timeout)
    return status, "video resolves" if status == 200 else "oembed did not return 200"


# ------------------------------------------------------------------ main

def main() -> int:
    ap = argparse.ArgumentParser(description="Verify cited sources and videos in js/data.js")
    ap.add_argument("--json", metavar="PATH", help="write machine-readable results here")
    ap.add_argument("--timeout", type=float, default=25.0)
    args = ap.parse_args()

    try:  # Windows consoles default to cp1252 and choke on check marks
        sys.stdout.reconfigure(encoding="utf-8", errors="replace")
    except Exception:
        pass

    if not DATA.exists():
        print(f"! data.js not found at {DATA}", file=sys.stderr)
        return 1
    text = DATA.read_text(encoding="utf-8")
    sources = source_blocks(text)
    if RPG_DATA.exists():
        sources += rpg_doc_sources(RPG_DATA.read_text(encoding="utf-8"))
    videos = video_ids(text)

    results = {"sources": [], "videos": [], "failed": 0, "unverified": 0}
    print(f"Checking {len(sources)} primary sources and {len(videos)} videos\n")

    for s in sources:
        name = s["title"]
        rec = {"title": name, "url": s["url"], "status": None, "chunks": [],
               "verified_chars": 0, "total_chars": 0, "ok": False, "notes": []}

        if not s["url"]:
            rec["notes"].append("no url field — cannot verify")
            results["failed"] += 1
            print(f"FAIL {name}\n    no url: add `url:` + `urlLabel:` to the source block\n")
            results["sources"].append(rec)
            continue

        status, body, final = fetch(s["url"], args.timeout)
        rec["status"] = status
        rec["final_url"] = final
        if status != 200:
            rec["notes"].append(f"HTTP {status}")
            # 429/5xx/timeout means the page could not be read, which is not the
            # same finding as a quote that is not on the page.
            if status in RETRYABLE:
                rec["unverified"] = True
                results["unverified"] += 1
                print(f"UNVERIFIED {name}\n    HTTP {status} after retries — {s['url']}\n"
                      f"    the source could not be read; this is not evidence about the quotation\n")
            else:
                results["failed"] += 1
                print(f"FAIL {name}\n    HTTP {status} — {s['url']}\n")
            results["sources"].append(rec)
            continue

        page = norm(body)
        raw_parts = [p.strip() for p in re.split(r"\[\s*\.\.\.\s*\]", s["text"]) if p.strip()]
        parts = chunks(s["text"])
        if len(parts) != len(raw_parts):
            rec["notes"].append("excerpt contains a segment shorter than MIN_CHUNK")
            results["failed"] += 1
            print(f"FAIL {name}\n    an excerpt segment between [...] is shorter than {MIN_CHUNK} "
                  f"normalized characters and cannot be verified safely\n")
            results["sources"].append(rec)
            continue
        for i, part in enumerate(parts):
            n = norm(part)
            rec["total_chars"] += len(n)
            found = n in page
            if found:
                rec["verified_chars"] += len(n)
            rec["chunks"].append({
                "index": i,
                "chars": len(n),
                "found": found,
                "preview": n[:90],
            })

        rec["ok"] = bool(rec["chunks"]) and all(c["found"] for c in rec["chunks"])
        pct = (100.0 * rec["verified_chars"] / rec["total_chars"]) if rec["total_chars"] else 0.0
        rec["verified_pct"] = round(pct, 1)
        if final.rstrip("/") != s["url"].rstrip("/"):
            rec["notes"].append(f"redirected to {final}")
        if not rec["ok"]:
            results["failed"] += 1

        mark = "OK  " if rec["ok"] else "FAIL"
        print(f"{mark} {name}")
        print(f"    {s['urlLabel'] or 'source'} · HTTP {status} · {pct:.0f}% of excerpt found verbatim")
        if final.rstrip("/") != s["url"].rstrip("/"):
            print(f"    → redirected to {final}")
        for c in rec["chunks"]:
            if not c["found"]:
                print(f"    ! chunk {c['index'] + 1} not found on the page: \"{c['preview']}...\"")
        print()

        results["sources"].append(rec)

    if videos:
        print("Videos")
        for v in videos:
            status, note = check_youtube(v["id"], args.timeout)
            ok = status == 200
            code = 0 if ok else 1
            results["videos"].append({"id": v["id"], "title": v["title"], "status": status, "ok": ok})
            if not ok:
                if status in RETRYABLE:
                    results["unverified"] += 1
                    print(f"UNVERIFIED {v['title']} ({v['id']}) · HTTP {status} · could not reach oEmbed")
                else:
                    results["failed"] += 1
                    print(f"FAIL {v['title']} ({v['id']}) · HTTP {status} · {note}")
            else:
                print(f"OK   {v['title']} ({v['id']}) · HTTP {status} · {note}")
        print()

    total = len(sources) + len(videos)
    print("=" * 62)
    if results["failed"]:
        print(f"FAILED — {results['failed']} of {total} checks did not verify")
        if results["unverified"]:
            print(f"         ({results['unverified']} more could not be read, so they prove nothing either way)")
    elif results["unverified"]:
        print(f"INCOMPLETE — {total - results['unverified']} of {total} verified, "
              f"{results['unverified']} could not be read (retry later)")
    else:
        print(f"PASSED — all {total} citations verified against the live pages")

    if args.json:
        Path(args.json).write_text(json.dumps(results, indent=1), encoding="utf-8")
        print(f"wrote {args.json}")

    if results["failed"]:
        return 1
    return 2 if results["unverified"] else 0


if __name__ == "__main__":
    sys.exit(main())
