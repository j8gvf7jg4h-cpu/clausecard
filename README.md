# ClauseCard

**A 100% offline plain-language reader for accessibility and low-literacy users — zero cloud, zero sign-up.**

ClauseCard turns a telecom bill, contract excerpt or equipment notice into short plain-English cards for
people who find telecom paperwork hard to read: older customers, people with low literacy, dyslexia,
ADHD or cognitive disabilities, people learning English, and blind or low-vision users who want a
short structure and read-aloud.

**Measured on the shipped build:** 193/193 checks · 0 axe-core violations · 159/159 FACT LOCK facts kept · Flesch–Kincaid grade 7.4 → 6.1.

- **Live app:** https://clausecard-parkhaeyong.netlify.app/ · https://j8gvf7jg4h-cpu.github.io/clausecard/
- **Source:** https://github.com/j8gvf7jg4h-cpu/clausecard

Before anything is shown it checks that every number, amount, date, time limit, percentage and
negative word from the original is still there; if not, that sentence is shown word for word instead.
Then it pulls out a dated **next-steps checklist** and a **ready-to-send message** that the customer
checks and sends themselves.

It runs entirely in the browser tab: **no server, no account, no network request, works offline.**

Built for the *Improove — Innovate for Inclusion 2* hackathon (theme: **Plain talk**), by **Park Hae Yong**.

---

## Open it

No build step, no dependencies.

```bash
# 1) just open the file
open index.html            # or double-click it

# 2) or serve the folder (needed only for the offline service worker)
python3 -m http.server 8080
# then visit http://localhost:8080
```

On first view sample 1 (a made-up telecom bill) is already loaded. Press one of the three sample
buttons, or paste any English bill / contract / notice and press **Make it plain**.

The three built-in samples are **synthetic**: “Brightline Mobile”, its prices, account number,
phone number and addresses are invented for this demo.

---

## What it does

| Feature | What it does |
| --- | --- |
| **Plain cards** | One card per sentence group, with a clause label (Clause 4.4, Bill line), the original sentence and a “What changed” list for every word the rules replaced. |
| **Meaning check (fact lock)** | Collects every numeric fact and negative word *before* the rewrite and proves it is still there *after*. If anything is missing or changed, the sentence is kept word for word and marked. Shows “29 of 29 facts kept”. |
| **Reading level** | Flesch–Kincaid grade, Flesch Reading Ease, words per sentence, sentences over 20 words — measured before and after (rule-based syllable estimator, so estimates). |
| **Key facts** | Dates, amounts, time limits, data amounts, percentages, phone numbers, emails — to check against the paper copy. |
| **Your next steps** | Action lines (“you must…”, “call…”, “return…”), with a type, due date or time limit, amount, and a source clause. Dated lines first, earliest first. Tick boxes are saved on this device only. |
| **Your move: a ready-to-send message** | Built only from the dates, amounts and clause numbers in the notice (e.g. “I do not agree to the price change, under clause 4.3 …”). Copy button. **ClauseCard never sends anything.** |
| **Word help** | Plain explanations of the telecom / legal terms found in the notice (VAT, minimum term, out-of-bundle, fair use policy, …). |
| **Reading options** | Text size 100 → 200% (6 steps), high contrast (black / white / yellow), extra spacing, step-by-step cards (one card at a time, arrow keys). |
| **Read aloud** | Uses the browser’s built-in speech synthesis (Web Speech API) to read the key facts and next steps. No cloud voice. |
| **Print / save as PDF** | Print stylesheet keeps the results and drops the controls. |
| **Works offline** | Opens straight from `file://`, and as an installable PWA (service worker caches the whole app on first visit). |

### Who it is for

People who find telecom paperwork hard to read: older customers, people with low literacy,
dyslexia, ADHD or cognitive disabilities, people learning English, and blind or low-vision users
who want a short structure and read-aloud. Designed to be usable by anyone in a shop, on a bus,
or on a phone with no data.

---

## How it works

```
text ─▶ parse blocks: headings / numbered clauses (Clause 4.3) / bill lines “key: value” / paragraphs
     ─▶ split sentences (abbreviation-safe: e.VAT “23%”, “3.2 GB”, “e.g.”, numbered clauses)
     ─▶ plain-talk lexicon: 169 find/replace rules (99 phrases + 70 words), every change logged
     ─▶ shorten long sentences (safe splits only: ; — “but / so / because / which → This / , and <subject>”)
     ─▶ FACT LOCK: all numbers, amounts, dates, time limits, percentages and negatives must survive
         ├─ pass  → show the plain sentence with source + changes
         └─ fail  → show the original sentence word for word, marked “Kept word-for-word”
     ─▶ readability before/after (Flesch–Kincaid, Flesch Reading Ease)
     ─▶ key facts · next-steps checklist · ready-to-send draft (messages.js) · word help
```

Safety rule baked into the splitter: a leading condition (“If you do not agree to …, you may …”) or a
leading purpose clause (“To end this contract, call 1904 …”) is **never** split from its main clause.
Those split kinds exist only as the “aggressive” ablation run in the tests.

No AI model and no cloud service are used: the engine is deterministic (same input → same output),
auditable rule by rule, and runs synchronously in a few milliseconds.

---

## Privacy

- No server, no account, no cookies, no analytics, no `fetch` / XHR / beacon in the app code.
- Nothing you type leaves the browser tab. The test suite asserts that the shipped files contain
  no http(s) URL other than the SVG namespace, and that a served session makes no request outside
  its own origin.
- Display settings and ticked checklist items are stored in `localStorage` on this device only.

---

## Measured results (shipped engine, Chromium)

9 synthetic documents (the 3 samples + 6 extra documents in `tests/corpus/`), 1,122 words:

| Metric | Before | After |
| --- | ---: | ---: |
| Mean Flesch–Kincaid grade | 7.4 | **6.1** |
| Mean Flesch Reading Ease | 70.0 | **77.6** |
| Mean words per sentence | 15.7 | **14.7** |
| Plain sentences ≤ 20 words | — | **89.6%** (69 of 77) |
| Numeric facts kept | — | **159 of 159** |
| Lines kept word-for-word because the fact lock failed | — | **0 of 71** |
| Time per document (median of 5 runs) | — | **0.63 ms** mean, 1.2 ms worst |

Ablation: an aggressive splitter (also splitting “If …” conditions and “to …” clauses) creates
**7 orphan fragments** across the same corpus, while the shipped safe splitter creates **0**.
Fault injection (dropping every € amount right before the check) was caught on **13 of 13** lines
that had an amount — they were shown word-for-word instead.

Tests: **193 of 193 checks pass** (`tests/run_tests.py`): 105 unit, 8 benchmark, 2 ablation,
61 end-to-end browser checks, 3 colour-contrast audits (31 elements each, 0 failures),
6 offline checks (file:// + service worker), **0 axe-core violations on 5 screens**
(WCAG 2.0/2.1/2.2 A/AA + best practice), 3 privacy scans.

```bash
pip install playwright && python -m playwright install chromium
python3 tests/run_tests.py
```

Reports: [`docs/TEST_REPORT.md`](docs/TEST_REPORT.md) · `tests/results/test-report.json`.

---

## Limits (read these)

- **Rule-based, not a lawyer.** The lexicon is small on purpose (169 rules). It only rewrites
  phrases it was taught; anything else stays as written and is flagged (“Hard word”).
- **The fact lock proves numbers and negatives, not every nuance.** It cannot see a sentence that
  is grammatically broken but keeps all its numbers (an “orphan fragment”). That is why those split
  kinds are disabled rather than guarded.
- **English only.** No OCR: paste or type the text (no photo/PDF import in this prototype).
- **Read-aloud voice comes from the device.** Quality and availability depend on the browser.
- **Not legal advice.** Every card shows the original sentence; check anything that matters.
- **No user testing with disabled participants yet** — that is the next step, not a claim.
- Reading grades use a rule-based syllable estimator, so they are estimates.

---

## Files

```
index.html              page shell
css/styles.css          one stylesheet (CSS variables; high contrast = variable swap)
js/readability.js       Flesch–Kincaid / Flesch Reading Ease (adapted from our earlier PictoPlain module)
js/splitter.js          abbreviation-safe sentence splitting + safe long-sentence splits
js/lexicon.js           169 rewrite rules, jargon list, word-help glossary
js/factlock.js          fact extraction + lock check (numbers, dates, %, durations, negatives)
js/messages.js          ready-to-send draft builder (price change, end contract, return router)
js/engine.js            parse → rewrite → split → fact lock → metrics → checklist → drafts
js/samples.js           three synthetic sample documents
js/app.js               UI (vanilla JS, textContent only — no innerHTML with user text)
sw.js · manifest.webmanifest · icon.svg · assets/ (fonts, icons)
tests/                  run_tests.py, tests.js, corpus/, vendor/axe.min.js, results/
docs/TEST_REPORT.md     generated by the test run
```

## Credits and licences

- Code, rules and sample documents: original, written for this project (Park Hae Yong).
- Font: **Atkinson Hyperlegible** (Braille Institute), SIL OFL 1.1 — embedded in `assets/fonts/`.
- Test-only: **axe-core 4.10.2** (Deque Systems, MPL-2.0), **Playwright** (Apache-2.0).
- Nothing paid, nothing proprietary, no third-party API.
