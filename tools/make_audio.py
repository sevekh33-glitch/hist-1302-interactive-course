#!/usr/bin/env python3
"""Turn a lesson transcript into an mp3 with edge-tts, and measure the result.

The audio is the course's accessibility layer, so it has to be checkable: same
words as the transcript, a duration that matches the promised "about two
minutes", and no silent truncation. edge-tts writes subtitles alongside the
audio, which gives exact timings without ffmpeg.

    python tools/make_audio.py audio/m2-gilded-age.txt
    python tools/make_audio.py audio/m2-gilded-age.txt --voice en-US-AriaNeural
    python tools/make_audio.py --all

Exit 1 if a voice fails, the file is empty, or the duration is outside the
target band (so a slow network or a bad voice never ships quietly).
"""
from __future__ import annotations

import argparse
import re
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
DEFAULT_VOICE = "en-US-GuyNeural"
MIN_SEC, MAX_SEC = 100.0, 145.0     # "about two minutes"
WARN_WPM = (125.0, 175.0)


def stamp(text: str) -> float:
    """Last cue end time in a WebVTT file, in seconds."""
    times = re.findall(
        r"(\d{2}):(\d{2}):(\d{2})[,.](\d{3})\s*-->\s*(\d{2}):(\d{2}):(\d{2})[,.](\d{3})",
        text)
    if not times:
        return 0.0
    h, m, s, ms = (int(v) for v in times[-1][4:])
    return h * 3600 + m * 60 + s + ms / 1000


def words(text: str) -> int:
    return len(re.findall(r"[A-Za-z']+", text))


def build(src: Path, voice: str, rate: str) -> int:
    if not src.exists():
        print(f"FAIL {src.name}: transcript missing")
        return 1
    script = src.read_text(encoding="utf-8")
    if "\ufffd" in script:
        print(f"FAIL {src.name}: transcript contains U+FFFD")
        return 1
    n = words(script)

    mp3 = src.with_suffix(".mp3")
    vtt = src.with_suffix(".vtt")
    cmd = [sys.executable, "-m", "edge_tts", "--voice", voice, "--rate", rate,
           "--file", str(src), "--write-media", str(mp3), "--write-subtitles", str(vtt)]
    r = subprocess.run(cmd, capture_output=True)
    if r.returncode != 0:
        print(f"FAIL {src.name}: edge-tts exited {r.returncode}")
        print(r.stderr.decode("utf-8", "replace")[-600:])
        return 1
    if not mp3.exists() or mp3.stat().st_size < 20_000:
        print(f"FAIL {src.name}: output is empty or too small")
        return 1

    # edge-tts writes CRLF captions on Windows; the repo is LF everywhere
    vtt.write_bytes(vtt.read_text(encoding="utf-8").replace("\r\n", "\n").encode("utf-8"))

    secs = stamp(vtt.read_text(encoding="utf-8"))
    wpm = n / (secs / 60) if secs else 0.0
    mm, ss = divmod(int(round(secs)), 60)
    status = "OK  " if MIN_SEC <= secs <= MAX_SEC else "FAIL"
    print(f"{status} {src.name} -> {mp3.name}  {mp3.stat().st_size / 1024:.0f} KB  "
          f"{n} words  {mm}:{ss:02d}  {wpm:.0f} wpm  voice={voice} rate={rate}")
    if not MIN_SEC <= secs <= MAX_SEC:
        print(f"     duration outside {MIN_SEC:.0f}-{MAX_SEC:.0f}s band")
        return 1
    if not WARN_WPM[0] <= wpm <= WARN_WPM[1]:
        print(f"     WARN speaking rate outside {WARN_WPM[0]:.0f}-{WARN_WPM[1]:.0f} wpm")
    return 0


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("transcripts", nargs="*", type=Path)
    ap.add_argument("--all", action="store_true")
    ap.add_argument("--voice", default=DEFAULT_VOICE)
    ap.add_argument("--rate", default="+0%")
    args = ap.parse_args()

    try:
        sys.stdout.reconfigure(encoding="utf-8", errors="replace")
    except Exception:
        pass

    jobs = args.transcripts
    if args.all:
        jobs = sorted((ROOT / "audio").glob("*.txt"))
    if not jobs:
        ap.error("give a transcript, or --all")

    rc = 0
    for src in jobs:
        rc |= build(src, args.voice, args.rate)
    return rc


if __name__ == "__main__":
    sys.exit(main())
