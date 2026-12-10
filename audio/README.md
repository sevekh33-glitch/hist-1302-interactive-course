# Audio lessons

Short spoken versions of a module, for students who listen better than they
read, or who read on a phone in a bus. Each `.mp3` is generated from the `.txt`
next to it, and the `.vtt` next to that is the caption track edge-tts produces
while it speaks.

```bash
python tools/make_audio.py --all          # regenerate every transcript
python tools/make_audio.py audio/m2-gilded-age.txt
```

The generator fails on: missing transcript, U+FFFD in the transcript, a voice
that errors, an output under 20 KB, or a duration outside 100–145 s. It warns if
the speaking rate leaves 125–175 wpm. So "about two minutes" is enforced, not
estimated.

| file | module | length | words |
|---|---|---|---|
| `m2-gilded-age` | 2 — The Gilded Age | 2:00 | ~320 |

## Where each claim comes from

The audio must not say anything the module itself does not support. Everything
below is from `js/data.js` → `modules[1].reading`, or from the primary source the
module cites.

| spoken line | backed by |
|---|---|
| "Mark Twain gave the era its name… base metal underneath" | module lede |
| transcontinental railroad, 1869, one market | reading § *The machine age* |
| Standard Oil refined "close to ninety percent" | reading § *The machine age* |
| vertical integration, "from the well to the customer" | glossary *Vertical integration* |
| railroad strikes 1877; Knights of Labor, 700,000 | reading § *Workers organize* |
| Haymarket 1886, Homestead 1892, Pullman 1894 | reading § *Workers organize* |
| immigrants, tenements, political machines, Tammany Hall | reading § *Cities, immigrants, machines* |
| Civil Service Act of 1883 replaced patronage with merit | reading § *Cities…*, glossary |
| Omaha Platform 1892: income tax, railroad control, direct election of senators | reading § *The Populist revolt*; platform text quoted in module 2 |
| free silver, Bryan, "Cross of Gold", McKinley's money, 1896 | reading § *The Populist revolt* |

Deliberately **not** said: that the United States was the world's largest
industrial economy by 1890. It is the standard textbook claim, but the module
does not make it, and an audio lesson is the worst place to introduce an
unfootnoted superlative.

## Adding a lesson

1. Write the transcript as plain prose, one idea per paragraph. Numbers spoken
   as words ("eighteen sixty-nine") read better than digits.
2. Every claim must already exist in the module's reading or its cited source.
   Add a row to the table above when you add a claim.
3. Run the generator. If the duration is out of band, cut words — do not speed
   the voice up past ~170 wpm.
