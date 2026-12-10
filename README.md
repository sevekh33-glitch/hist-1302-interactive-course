# HIST 1302 — Interactive U.S. History Survey

[![GitHub Pages](https://img.shields.io/badge/site-GitHub%20Pages-blue?style=flat-square)](https://sevekh33-glitch.github.io/hist-1302-interactive-course/)
[![License: MIT](https://img.shields.io/badge/license-MIT-green?style=flat-square)](LICENSE)
[![No build step](https://img.shields.io/badge/build-none-orange?style=flat-square)](.)

> A survey course of U.S. History since 1876 built like an interactive experience: video, games, primary-source analysis, instant-feedback quizzes and an AI tutor that knows the course content.

**Live demo:** https://sevekh33-glitch.github.io/hist-1302-interactive-course/

---

## Why this project

HIST 1302 is usually taught as a slide deck followed by a multiple-choice exam. This project asks a different question: *what if the survey course were designed around feedback and curiosity instead?*

Every module follows the same learning loop:

1. **Watch** — a short curated video (Crash Course U.S. History) with a guiding question.
2. **Read** — concise, sourced notes with hoverable definitions.
3. **Play** — a matching activity and a chronology puzzle.
4. **Investigate** — a real primary source with questions modeled on historical reasoning.
5. **Prove it** — a Coursera-style quiz: one question at a time, instant explanation after each answer.
6. **Ask** — an AI tutor grounded in that module's actual content, with a built-in offline knowledge base so it never stalls.

Progress (XP, badges and best quiz scores) is stored in `localStorage`. No accounts, no backend, no tracking.

## Features

- 4 complete pilot modules (1865–1920), 24 quiz questions, 8 source-analysis questions
- A 2-minute narrated audio lesson for module 2, with captions and a plain-text transcript — for students who listen better than they read
- 12 interactive games (matching + chronology per module)
- 24 flip cards, hover glossary, instant feedback on every question
- XP, badges, per-module progress bars and a dashboard
- Hash-based router — works on GitHub Pages with zero configuration
- Fully responsive (desktop, tablet, phone) and keyboard-accessible flashcards
- AI tutor: free public endpoint by default; bring your own OpenAI / OpenRouter key optionally
- Zero dependencies, zero build step — plain HTML, CSS and JavaScript

## Run it locally

```bash
git clone https://github.com/sevekh33-glitch/hist-1302-interactive-course.git
cd hist-1302-interactive-course
python -m http.server 8000
```

Open <http://localhost:8000>. That's it — no `npm install`.

## Publish on GitHub Pages

1. Push this folder to a new **public** repository.
2. In the repo: **Settings → Pages → Build and deployment**.
3. Source: **Deploy from a branch** → branch `main`, folder `/ (root)` → **Save**.
4. Your site is live at https://sevekh33-glitch.github.io/hist-1302-interactive-course/ (already configured).

## Project structure

```
hist1302-interactive/
├── index.html          # app shell + navigation + tutor mount
├── css/styles.css      # complete design system (parchment / navy / rust / gold)
├── js/
│   ├── data.js         # ALL course content — the only file you need to edit to add modules
│   ├── ui.js           # quiz engine, games, flashcards, source questions
│   ├── tutor.js        # AI tutor + offline fallback knowledge base
│   └── app.js          # router, progress persistence, home and dashboard
├── tools/
│   ├── check_sources.py    # verifies every cited source and video against the live web
│   ├── make_audio.py       # generates the audio lessons with edge-tts, enforces the length band
│   └── validate_course.py  # validates the course data: structure, answer keys, glossary, tone
├── audio/                  # narrated lessons: .txt transcript -> .mp3 + .vtt captions
│   └── README.md           # how to add a lesson, and where each spoken claim comes from
├── .nojekyll           # lets GitHub Pages serve the folder as-is
└── README.md
```

### Add a module

Add one object to `COURSE.modules` in `js/data.js` with: `id`, `number`, `theme`, `title`, `era`, `tagline`, `objectives`, `video`, `reading`, `matching`, `ordering`, `flashcards`, `source`, `quiz`. Add an optional `audio` object (see `audio/README.md`) and the module page grows a player with captions and a transcript link:

```js
audio: {
  src: "audio/m2-gilded-age.mp3",
  vtt: "audio/m2-gilded-age.vtt",
  transcript: "audio/m2-gilded-age.txt",
  length: "2:02",
  note: "The reading, spoken. Same claims, same sources — nothing added for the ear."
}
```

Inside `source`, always include `url` and `urlLabel` next to `title`, `text` and `credit`:

```js
source: {
  meta: "Primary source · 1866",
  title: "The Black Codes of St. Landry Parish, Louisiana",
  url: "https://…",              // the page you actually read
  urlLabel: "Cengage · Primary Sources",
  text: "…",                     // quoted verbatim; use [...] for elisions
  credit: "…"
}
```

The router, cards, progress dashboard and AI tutor context all pick it up automatically. No other file needs to change.

### Verify the citations

Every primary source in this course is checked against the page it cites:

```bash
python tools/check_sources.py
```

```
OK   The Black Codes of St. Landry Parish, Louisiana
    Cengage · Primary Sources · HTTP 200 · 100% of excerpt found verbatim

OK   Preamble to the People's Party (Populist) Platform, Omaha
    Teaching American History · Omaha Platform (1892) · HTTP 200 · 100% of excerpt found verbatim

OK   Upton Sinclair, The Jungle (Chapter 14)
    Project Gutenberg, eBook #140 · HTTP 200 · 100% of excerpt found verbatim

OK   Woodrow Wilson, Fourteen Points (excerpts)
    Yale Avalon Project · HTTP 200 · 100% of excerpt found verbatim

==============================================================
PASSED — all 8 citations verified against the live pages
```

The rule is deliberately strict: a quote you cannot find on the page you cite is an invented quote. Each excerpt is split on `[...]` and **every** fragment must appear verbatim on the cited page (case, curly quotes, dashes and hyphen/space differences are ignored; words are not). Video ids are checked through YouTube's oEmbed endpoint.

Exit codes are separated so a red build means something:

| Exit | Meaning |
| --- | --- |
| `0` | every excerpt found on its page |
| `1` | a quote is not on the page it cites — a content error |
| `2` | a page could not be read (429, 5xx, timeout) after retries — proves nothing either way |

Retries honour `Retry-After`. A `2` is a request to run it again, not a verdict.

This caught three real errors the first time it ran: a fabricated opening sentence in the Populist platform excerpt, "floormen" for Sinclair's "floorsmen", and "integrity **of** great and small states" for Wilson's "integrity **to**".

### Validate the course data

`check_sources.py` proves the quotations. A second checker proves the data behind the page:

```bash
python tools/validate_course.py
```

```
Validating 4 module(s)
  24 quiz questions, 8 source questions, 24 flashcards, 24 glossary terms

==============================================================
PASSED - 0 errors, 0 warning(s)
```

It parses `js/data.js` with Node (no packages, no bundler — Node is only used as a JS parser) and then applies about thirty rules in pure Python:

- **Structure** — every module has all fourteen fields; ids and numbers are unique and sequential; the video id is a real YouTube id; `url` is https and has a label.
- **Answer keys** — `answer` is an index inside `options`; no two options are identical; options that overlap by more than 82% are flagged as ambiguous; and if one slot is correct more than 60% of the time, the deck is flagged because it teaches the slot instead of the history.
- **Glossary honesty** — a term defined in the glossary must actually appear in the reading (plural and inflected forms count, scattered words do not).
- **Copy-paste damage** — any sentence of 45+ characters repeated inside a module is an error.
- **Markup** — `<span class='term'>` must balance and carry a non-empty `data-def`; quotations in `source.text` must be plain text, with no markup to break verbatim comparison.
- **Tone** — absolute claims (*everyone*, *no one*), superlatives with no number attached, causal claims whose subject is a bare *this*, intensifiers standing in for evidence (*obviously*), and *proves* where history only argues. Warnings, not failures; `--strict` makes them fail.

The tone rules are adapted from OpenMAIC's teaching skills ([THU-MAIC/OpenMAIC](https://github.com/THU-MAIC/OpenMAIC), MIT), which state the same requirements as checkable rules: a claim carries its conditions and units, an unsupported premise is not repeated, and a summary may not be stronger than the evidence behind it.

It found two real content gaps and one teaching defect on its first run: *Radical Republicans* were defined in the glossary and quizzed but never named in the reading, the glossary defined *Trust* while the Gilded Age reading never used the word, and every correct answer in module 2 sat in slot B.

### AI tutor setup

By default the tutor uses a free public text endpoint — it works without configuration. If you want reliable access, click the **⚙** button in the tutor panel and add an OpenRouter or OpenAI key. The key is stored only in your browser's `localStorage`; it is never sent anywhere except the provider you choose.

If no AI endpoint is reachable, the tutor automatically answers from its built-in glossary and reading knowledge base and tells the student it is in offline mode.

## Content & credits

- Video overviews: **Crash Course U.S. History** (PBS / Complexly), embedded from YouTube with enhanced privacy. All rights to the videos remain with their creators; the embeds link back to the originals.
- Primary sources (Black Codes, Omaha Platform, *The Jungle*, Fourteen Points) are in the U.S. public domain. Each one is quoted from the edition linked in the course — Cengage's primary-source collection, Teaching American History's text of the 1892 Omaha Platform, Project Gutenberg's *The Jungle* (eBook #140) and Yale's Avalon Project — and `tools/check_sources.py` verifies the wording against those pages.
- Reading notes are original to this project and intended as study scaffolding, not a substitute for the textbook.
- Code released under the [MIT license](LICENSE).

## LinkedIn post draft

> I built an interactive HIST 1302 course — and published it as a free, open-source web app. 🎓
>
> Instead of a slide deck, students move through four modules (Reconstruction → WWI) with:
> ▶ short video overviews
> ⇄ matching and chronology games
> ❝ real primary sources with historian-style questions
> ✦ instant-feedback quizzes
> 🤖 an AI tutor that actually knows the course content
>
> Everything is vanilla HTML/CSS/JS — no build step, no backend, no paywall. Progress and badges are saved locally, and adding a new module is just one entry in a data file.
>
> The interesting engineering problem was the tutor: it needs the module's real content as context, but must degrade gracefully when no AI service is reachable. The offline knowledge base handles that.
>
> Live demo + code in the comments. Feedback welcome — especially from history teachers.

## What's next

- Modules 5–15 (1920s → present) — the engine already supports them
- Instructor dashboard with exportable quiz results (requires a backend)
- "Exam mode" that shuffles all questions across modules
- Optional spaced-repetition scheduling for the flashcards
