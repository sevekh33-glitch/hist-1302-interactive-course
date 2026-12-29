# Chronicle 1302 · Chapter I: Reconstruction (HD-2D RPG)

Interactive HTML/CSS/JS historical RPG companion to **HIST 1302 Module 1: Reconstruction & the New South (1865–1877)**. No build step and no external dependencies beyond Google Fonts.

## Run locally

From the **repository root** (one level above `rpg/`):

```bash
python -m http.server 8000
```

Then open <http://localhost:8000/rpg/>.

Serving over HTTP (rather than opening `rpg/index.html` directly via `file://`) is recommended so the `../#/m1` links back to Module 1 and browser media behavior work consistently.

## Historical framing and characters

- **Protagonist — Elijah Mercer** is a **fictional composite character**, not a documented historical individual. He represents Black United States Colored Troops (USCT) veterans returning to Louisiana after emancipation. His `role` and status card label him `USCT Veteran (Fictional)`.
- **Newspaper — *The Louisiana Chronicle*** is a **fictional newspaper** created for the game. All dispatch headers and the finale masthead state `(FICTIONAL NEWSPAPER)` or `FICTIONAL NEWSPAPER`.
- **Charlotte Forten Grimké (1837–1914)** — taught freed children at Penn School on **St. Helena Island, South Carolina (Sea Islands), from 1862 to May 1864**, not in Louisiana, and published her account as *"Life on the Sea Islands"* (*The Atlantic Monthly*, May–June 1864). In the game's **1865 Louisiana classroom**, her **1864 published testimony and letters are being shared and read** with students. Her intro video is labeled `1864 SEA ISLANDS TESTIMONY · SHARED IN LOUISIANA, 1865`. Her dialogue does **not** claim that sharecropping had already spread across Louisiana in 1865; it notes that sharecropping expanded chiefly in **1866–1868**.
- **Gen. Philip Sheridan (1831–1888)** — commander of the **5th Military District (Louisiana and Texas), 1867 to March 1869**, under Congressional Reconstruction. The finale warning cites the end of his district command in March 1869, not an open-ended command into 1872.
- **P. B. S. Pinchback (1837–1921)** — presented in the 1868–1872 assembly scene as an **orator and state legislator** who helped draft Louisiana's 1868 constitution. He served as governor of Louisiana for **35 days (December 1872–January 1873)**, after the main 1868–1872 setting of the scene. Because **Act III spans 1868–1872**, the 14th (ratified 1868) and 15th (ratified 1870) Amendments are already part of the Constitution by the time Pinchback convenes the finale — the choices concern **enforcing and defending** them, not ratifying them for the first time.

## Primary sources in the game (verbatim, linked, live-verified)

Three documents appear as collectible scrolls. Each is a **verbatim quotation** from a live page, with `[...]` marking omitted text, a clickable source link in the dialogue box, and the same quotation and link in the Field Journal (`N`). `tools/check_sources.py` fetches all three URLs and verifies every `[...]`-separated segment on the live page (segments under 25 normalized characters fail rather than being skipped):

1. **Freedwoman's Labor Contract, Columbia, La. (Aug. 1, 1865)** — Freedmen and Southern Society Project, University of Maryland: <https://www.freedmen.umd.edu/Webber.htm>
2. **St. Landry Parish Black Code (1865)** — Cengage US History Resource Center ("Louisiana Black Code (1865)"): <https://college.cengage.com/history/us/resources/students/primary/blackcode.htm>
3. **Reconstruction Act of March 2, 1867** — Ruhr-Universität Bochum source collection: <https://www.ruhr-uni-bochum.de/gna/Quellensammlung/05/05_reconstructionacts_1867.htm>

`Charlotte Forten Grimké's` note also references a verified quotation from *Life on the Sea Islands* (1864), available via the American Yawp reader: <https://www.americanyawp.com/reader/reconstruction/charlotte-forten-teaches-freed-children-in-south-carolina-1864/>.

Interpretive background on sharecropping and debt peonage in the minigame cites **Eric Foner, *Reconstruction: America's Unfinished Revolution, 1863–1877* (New York: Harper & Row, 1988)** as **paraphrased interpretive context, explicitly without a direct quotation**.

## Progression, retries and ranks

- Interviewing **Charlotte** (Location 1) and **Sheridan** (Location 2) and collecting **at least 2 of 3** primary sources unlocks the finale with **Pinchback** (Location 3). Missing requirements are listed dynamically in the HUD and in Pinchback's dialogue.
- Rejecting Pinchback before you qualify does **not** add `assembly-session` to `witnesses`. Pinchback is added to `witnesses` only when you choose a headline and publish (`showEnding`).
- Each NPC question grants its **Sharp Insight at most once per figure** (`insightEarned` set). Choosing the incorrect option (`insight: false`) grants no insight; you may re-talk to the figure to review notes or practice the question and earn the insight on a later correct answer, but repeating a correct answer never farms `insights` (`insights` is always 0–2).
- Ranks on publication:
  - **Master Historian**: 3/3 primary sources, all 3 figures recorded, 2/2 Sharp Insights, and `sharecropDone === true` (completing The Sharecropping Ledger).
  - **Reconstruction Correspondent**: any other completed finale.
- **Replay Chapter I** (`#btnReplay`) fully resets sets, XP, level, insights, `sharecropDone`, `published`, dialogue/modal state, video element, and restores default tile grids from `CHAPTER1.scenes`.

## The Sharecropping Ledger — model rules and verified numbers

The minigame models **structural debt peonage** under crop-lien tenancy, not a game you are expected to "win" by escaping debt. It is a **stylized teaching model**: 50% share rent, a 50% store-credit markup over cash prices ("time price" vs. cash price), and 25% annual interest on carried-over debt are representative parameters, not figures transcribed from one contract.

### State and rates (`SharecropGame.cfg`, `loans`, `seasons`)

- Start: **`$40` cash on hand**, **`$0` store debt**.
- Each year has **2 decisions**: (1) spring supply advance, (2) rations in cash or on store credit.
- **Landlord share rent**: `50%` of gross cotton value (`rent = round(gross * 0.5)`; `farmerShare = gross - rent`).
- **Credit markup**: `1.5×` cash price on supply loans and store-credit rations (`+50%`).
- **Interest on prior debt**: `25%` per year on debt carried into the season (`oldInterest = round(prevDebt * 0.25)`).
- **Rations**: `$36` cash (`cashSpent = 36`) or `$54` store credit (`rationCredit = round(36 * 1.5)`). If `cash on hand < $36`, the cash option is disabled in the UI with an explanation and returns `null` in `computeSeason`.

| Loan | Cash cost | Autumn store charge (+50%) | Baseline crop value |
|---|---:|---:|---:|
| Minimal | $34 | $51 | $140 |
| Standard | $56 | $84 | $225 |
| Full | $76 | $114 | $275 |

| Season | Harvest (yield) | Cotton price | Event |
|---|---|---|---|
| 1867 | +10% (`1.10`) | +10% (`1.10`) | Good spring rains and strong postwar demand |
| 1868 | +15% (`1.15`) | −25% (`0.75`) | Bumper crop glut drives cotton prices down |
| 1869 | −25% (`0.75`) | −20% (`0.80`) | Boll worms / drought and weak market demand |

### Pure formula (`computeSeason(prevDebt, prevCash, seasonIdx, loanIdx, rationMode)`)

All intermediate money amounts are non-negative integers rounded with `Math.round`; subtotals are exact integer sums/differences:

1. `gross = Math.round(cropBase * yieldFactor * priceFactor)`
2. `rent = Math.round(gross * 0.5)`; `farmerShare = gross - rent`
3. `newLoanCharge = Math.round(loan.cost * 1.5)`
4. Cash rations: `cashSpent = 36, rationCredit = 0` (only if `prevCash >= 36`, else `null`). Credit rations: `cashSpent = 0, rationCredit = 54`.
5. `oldInterest = Math.round(prevDebt * 0.25)`
6. `totalDue = prevDebt + oldInterest + newLoanCharge + rationCredit`
7. `afterCrop = farmerShare - totalDue` (integer, never rounded) and `cashAfterRations = prevCash - cashSpent`.
8. If `afterCrop >= 0`: `usedCashToDebt = 0`, `newDebt = 0`, `newCash = cashAfterRations + afterCrop`. Otherwise `shortfall = -afterCrop`, `usedCashToDebt = Math.min(cashAfterRations, shortfall)`, `newDebt = shortfall - usedCashToDebt`, `newCash = cashAfterRations - usedCashToDebt`.
9. `debtDelta = newDebt - prevDebt` (reported to the player strictly as change from prior debt `$A` to `$B`, never as `abs(net)`).

`SharecropGame.enumerateAll()` computes all reachable sequences by DFS in the browser (no hardcoded outcome counts).

### Verified enumeration results

- **99 reachable complete 3-season sequences**; **99 of 99 end owing store debt** (`endInDebtCount = 99`).
- Final store debt: **minimum `$30`**, **median `$67`**, **mean `$69`**, **maximum `$125`**.
- Best sequence: `[[1,"cash"],[1,"cash"],[0,"credit"]]` (Standard supplies + cash rations in 1867 and 1868, then Minimal supplies + store-credit rations in 1869) → ends with **`$30` debt and `$0` cash**. Cash on hand rises to **`$56`** after 1867 and **`$33`** after 1868; because `$33 < $36` in 1869, the cash ration button is disabled.
- Best final debt if you never switch loan size: **Minimal `$53`**, **Standard `$38`**, **Full `$62`** — mixing loan sizes beats any single fixed loan size, though **nothing escapes debt**.
- End-of-year cash genuinely moves above the starting `$40` on strong paths (`max` intermediate cash after a season is `$56`), and leftover cash is automatically applied to any harvest shortfall before debt is carried forward.

### XP rule

`sharecropDone` and the **+120 XP** reward are granted **only inside the click handler of `#scFinish` ("Return to Investigation")** after all 3 seasons are complete, and **only once per chapter** (`if (!Game.state.sharecropDone)`). Closing the modal mid-run or after finishing via `Close`, `Escape`, or "Try Different Choices" grants **no XP** and leaves `sharecropDone` unchanged. Every fresh `open()` starts a brand-new run at `$40` cash / `$0` debt / Season 1.

## Controls, mobile, modals and development mode

- **Move**: `WASD`, arrow keys (when no button/link has focus), clicking the floor, or the on-screen **D-pad** on touch devices (`pointer: coarse`).
- **Interact / advance dialogue**: `E`, `Space`, `Enter` (or clicking `#dlgNext` / clicking inside the dialogue box).
- **Field Journal**: `N` or `Field Journal (N)` button. **`Escape`** (or Close button) closes it.
- **`Escape` behavior**: closes **only the topmost open overlay** (`videoOverlay` → returns to notebook if opened from there; `sharecropOverlay`; `notebookOverlay`; `trainOverlay`; `endingOverlay`), otherwise closes an open dialogue without choosing an answer, otherwise exits dev grid editor. Escape in the sharecropping minigame never grants XP.
- **Modal discipline**: modals never stack; opening a modal locks HUD buttons, scene tabs, hotkeys (`1`/`2`/`3`), movement, and `handleAction()`; keyboard `Space`/arrow keys over an open modal never move the player and are never `preventDefault()`-ed so focused buttons still work. During NPC/choice dialogue, `Space`/`Enter` on a focused button activate that button natively; `Space`/`E` advances non-choice dialogue steps.
- **Viewport**: overlays are direct children of `<body>` (`position: fixed`, top-safe scrolling). `.game-frame` keeps an exact **4:3** aspect ratio via `Game.fitFrame()` sized to fit inside the viewport. Status card and prompt pill are compacted on small screens so they do not overlap.
- **Tile editor (development only)**: `M` or `Edit Grid` button, localStorage persistence (`chronicle1302_grids_v1`), and grid editing are **disabled in normal play**. They activate **only** when the page URL includes `?dev=1` (e.g. `http://localhost:8000/rpg/?dev=1`), and grids saved in localStorage are ignored in normal mode. Replaying a chapter always restores grids from `CHAPTER1.scenes`.
- **Save persistence**: game progress is intentionally session-only (not saved to localStorage across page reloads); course lesson progress in `localStorage` under `hist1302_progress_v1` belongs to the course pages and is untouched by the RPG.
