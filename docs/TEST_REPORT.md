# ClauseCard — Test Report

Generated: 2026-12-30 13:54 UTC by `tests/run_tests.py`

## Summary

- **193 of 193 checks passed** — 0 failed
- Environment: Chromium (Playwright, headless), desktop 1440×900, mobile 320×640, axe-core 4.10.2
- The app is served from a local static server; the driver makes no external network requests.
- Rule set at run time: 169 rules (99 multi-word phrases + 70 words), see `js/lexicon.js`

| Group | Passed | Failed |
| --- | ---: | ---: |
| unit | 105 | 0 |
| benchmark | 8 | 0 |
| ablation | 2 | 0 |
| e2e | 61 | 0 |
| colour contrast | 3 | 0 |
| offline | 6 | 0 |
| accessibility (axe-core) | 5 | 0 |
| privacy | 3 | 0 |

## Corpus benchmark — 9 synthetic documents

3 built-in samples + 6 extra synthetic telecom documents in `tests/corpus/` (tariff sheet, roaming notice, service-change letter, installation notice, complaint response, TV set-top guide). Nothing was edited by hand. All numbers are measured by the shipped engine `js/engine.js` in Chromium.

| Metric | Before | After | Change |
| --- | ---: | ---: | ---: |
| Mean Flesch–Kincaid grade | 7.4 | 6.1 | -1.3 |
| Mean Flesch Reading Ease | 70 | 77.6 | +7.6 |
| Mean words per sentence | 15.7 | 14.7 | -1.0 |

- Documents: 9 · words: 1122 · source sentences: 72 → plain sentences: 77
- **159 of 159 numeric facts kept** (0 missing, 0 added by a rewrite)
- Lines kept word-for-word because the fact lock failed: **0 of 71**
- Plain sentences of 20 words or fewer: **89.6%** (69 of 77); long sentences 11 → 8
- Plain-word rule changes: 106 · long sentences split: 1 · orphan fragments in the output: 0
- Time per document in the browser (median of 5 runs): mean **0.59 ms**, worst 1 ms
- Output hash (for reproducibility): `e90f4693`

### Per document

| Document | Words | FK before | FK after | Ease before | Ease after | WPS before | WPS after | ≤20 words | Facts | Kept verbatim | Changes | Splits | ms |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| sample_bill | 113 | 6.1 | 3.8 | 80.4 | 93.4 | 16.1 | 14.3 | 100% | 29/29 | 0/7 | 15 | 0 | 0.6 |
| sample_contract | 213 | 8.5 | 5.7 | 63.1 | 79.9 | 16.4 | 14.4 | 92.9% | 33/33 | 0/11 | 31 | 0 | 1 |
| sample_manual | 138 | 6.9 | 6.5 | 70.2 | 73.4 | 13.8 | 13.9 | 100% | 9/9 | 0/10 | 8 | 0 | 0.7 |
| 01_tariff_sheet | 105 | 8.8 | 6.8 | 63.4 | 73.4 | 17.5 | 15.2 | 71.4% | 19/19 | 0/5 | 17 | 0 | 0.5 |
| 02_roaming_notice | 124 | 6.1 | 4.2 | 83.1 | 91.5 | 17.7 | 14.8 | 88.9% | 18/18 | 0/8 | 14 | 1 | 0.6 |
| 03_bundle_upgrade_offer | 127 | 6.7 | 5.6 | 79.2 | 87.2 | 18.1 | 18 | 71.4% | 16/16 | 0/7 | 10 | 0 | 0.6 |
| 04_broadband_installation | 111 | 7.6 | 6.9 | 65.5 | 69.6 | 13.9 | 13.6 | 87.5% | 18/18 | 0/8 | 5 | 0 | 0.5 |
| 05_complaint_response | 94 | 9.2 | 8.6 | 56.8 | 62.2 | 15.7 | 16.2 | 85.7% | 9/9 | 0/7 | 6 | 0 | 0.4 |
| 06_settop_guide | 97 | 6.8 | 6.8 | 68.1 | 68.1 | 12.1 | 12.1 | 100% | 8/8 | 0/8 | 0 | 0 | 0.4 |

## Ablation (whole 9-document corpus)

| Stage | Mean FK grade | Mean Reading Ease | Mean words/sentence |
| --- | ---: | ---: | ---: |
| Original documents | 7.4 | 70 | 15.7 |
| Lexicon only (no sentence splitting) | 6.2 | 77.4 | 15 |
| Shipped: lexicon + safe splitter + fact lock | 6.1 | 77.6 | 14.7 |
| Ablation: aggressive splitter, fact lock OFF | 5.5 | 79.2 | 13.1 |

- Aggressive splitter (unsafe kinds allowed, fact lock off): **7 orphan fragments** across 71 lines in 9 documents (0 fact-lock failures). The fact lock cannot see an orphan fragment (every number and negative word is still somewhere in the line), which is why those split kinds are switched off instead of relying on the lock.
- Shipped engine (safe splitter): **0** lines fail the fact lock across the corpus; the benchmark output has **0** orphan fragments.
- Fault injection (drop every € amount right before the check): **13 of 13** lines that had an amount were caught and shown word-for-word.

## Automated accessibility checks (axe-core 4.10.2)

Rules: WCAG 2.0 A/AA, WCAG 2.1 A/AA, WCAG 2.2 AA and axe best practice.

| Screen | Violations |
| --- | ---: |
| sample 1 (bill) — default | 0 |
| sample 2 (contract) | 0 |
| sample 3 (router notice) | 0 |
| step-by-step + high contrast + 200% text | 0 |
| mobile 360 px — default | 0 |

## Colour contrast audit

Computed from the live page styles (foreground vs effective background) against WCAG thresholds: 4.5:1 normal text, 3:1 large text (≥24 px, or ≥18.66 px bold).

### high contrast mode — 31 elements checked, 0 failures

| Element | Foreground | Background | Ratio | Required | Result |
| --- | --- | --- | ---: | ---: | --- |
| `.brand-name` | rgb(255, 255, 255) | rgb(0,0,0) | 21 | 3 | pass |
| `.brand-tag` | rgb(245, 245, 245) | rgb(0,0,0) | 19.26 | 4.5 | pass |
| `.pill` | rgb(255, 225, 77) | rgb(0,0,0) | 16.13 | 4.5 | pass |
| `.panel-title` | rgb(255, 255, 255) | rgb(0,0,0) | 21 | 4.5 | pass |
| `.panel-note` | rgb(245, 245, 245) | rgb(0,0,0) | 19.26 | 4.5 | pass |
| `.hint` | rgb(245, 245, 245) | rgb(0,0,0) | 19.26 | 4.5 | pass |
| `.field-label` | rgb(255, 255, 255) | rgb(0,0,0) | 21 | 4.5 | pass |
| `.sample-kicker` | rgb(245, 245, 245) | rgb(0,0,0) | 19.26 | 4.5 | pass |
| `.sample-title` | rgb(255, 225, 77) | rgb(0,0,0) | 16.13 | 4.5 | pass |
| `.sample-btn[aria-pressed="true"]` | rgb(255, 225, 77) | rgb(0,0,0) | 16.13 | 4.5 | pass |
| `.btn.primary` | rgb(0, 0, 0) | rgb(255,225,77) | 16.13 | 4.5 | pass |
| `.eyebrow` | rgb(255, 225, 77) | rgb(0,0,0) | 16.13 | 4.5 | pass |
| `.result-title` | rgb(255, 255, 255) | rgb(0,0,0) | 21 | 3 | pass |
| `.lede` | rgb(245, 245, 245) | rgb(0,0,0) | 19.26 | 4.5 | pass |
| `.meaning-big` | rgb(255, 225, 77) | rgb(0,0,0) | 16.13 | 3 | pass |
| `.meaning-sub` | rgb(255, 255, 255) | rgb(0,0,0) | 21 | 4.5 | pass |
| `.clean-list li` | rgb(255, 255, 255) | rgb(0,0,0) | 21 | 4.5 | pass |
| `.metrics th` | rgb(245, 245, 245) | rgb(0,0,0) | 19.26 | 4.5 | pass |
| `.metrics td` | rgb(255, 255, 255) | rgb(0,0,0) | 21 | 4.5 | pass |
| `.chip` | rgb(255, 225, 77) | rgb(0,0,0) | 16.13 | 4.5 | pass |
| `.cc-label` | rgb(245, 245, 245) | rgb(0,0,0) | 19.26 | 4.5 | pass |
| `.cc-plain` | rgb(255, 255, 255) | rgb(0,0,0) | 21 | 4.5 | pass |
| `details summary` | rgb(255, 225, 77) | rgb(0,0,0) | 16.13 | 4.5 | pass |
| `.act-text` | rgb(255, 255, 255) | rgb(0,0,0) | 21 | 4.5 | pass |
| `.draft-note` | rgb(245, 245, 245) | rgb(0,0,0) | 19.26 | 4.5 | pass |
| `.cites` | rgb(245, 245, 245) | rgb(0,0,0) | 19.26 | 4.5 | pass |
| `.never-send` | rgb(255, 225, 77) | rgb(0,0,0) | 16.13 | 4.5 | pass |
| `.draft-body` | rgb(255, 255, 255) | rgb(0,0,0) | 21 | 4.5 | pass |
| `.site-footer` | rgb(245, 245, 245) | rgb(0,0,0) | 19.26 | 4.5 | pass |
| `.status` | rgb(255, 225, 77) | rgb(0,0,0) | 16.13 | 4.5 | pass |
| `.step-pos` | rgb(255, 255, 255) | rgb(0,0,0) | 21 | 4.5 | pass |

### default light mode — 31 elements checked, 0 failures

| Element | Foreground | Background | Ratio | Required | Result |
| --- | --- | --- | ---: | ---: | --- |
| `.brand-name` | rgb(27, 36, 48) | rgb(244,241,232) | 13.86 | 3 | pass |
| `.brand-tag` | rgb(74, 85, 104) | rgb(244,241,232) | 6.66 | 4.5 | pass |
| `.pill` | rgb(11, 61, 51) | rgb(226,240,234) | 10.34 | 4.5 | pass |
| `.panel-title` | rgb(27, 36, 48) | rgb(255,255,255) | 15.65 | 4.5 | pass |
| `.panel-note` | rgb(74, 85, 104) | rgb(255,255,255) | 7.53 | 4.5 | pass |
| `.hint` | rgb(74, 85, 104) | rgb(255,255,255) | 7.53 | 4.5 | pass |
| `.field-label` | rgb(27, 36, 48) | rgb(255,255,255) | 15.65 | 4.5 | pass |
| `.sample-kicker` | rgb(74, 85, 104) | rgb(226,240,234) | 6.41 | 4.5 | pass |
| `.sample-title` | rgb(11, 61, 51) | rgb(226,240,234) | 10.34 | 4.5 | pass |
| `.sample-btn[aria-pressed="true"]` | rgb(11, 61, 51) | rgb(226,240,234) | 10.34 | 4.5 | pass |
| `.btn.primary` | rgb(255, 255, 255) | rgb(11,93,78) | 7.81 | 4.5 | pass |
| `.eyebrow` | rgb(11, 61, 51) | rgb(226,240,234) | 10.34 | 4.5 | pass |
| `.result-title` | rgb(27, 36, 48) | rgb(244,241,232) | 13.86 | 3 | pass |
| `.lede` | rgb(74, 85, 104) | rgb(244,241,232) | 6.66 | 4.5 | pass |
| `.meaning-big` | rgb(11, 61, 51) | rgb(255,255,255) | 12.14 | 3 | pass |
| `.meaning-sub` | rgb(27, 36, 48) | rgb(255,255,255) | 15.65 | 4.5 | pass |
| `.clean-list li` | rgb(27, 36, 48) | rgb(255,255,255) | 15.65 | 4.5 | pass |
| `.metrics th` | rgb(74, 85, 104) | rgb(255,255,255) | 7.53 | 4.5 | pass |
| `.metrics td` | rgb(27, 36, 48) | rgb(255,255,255) | 15.65 | 4.5 | pass |
| `.chip` | rgb(11, 61, 51) | rgb(226,240,234) | 10.34 | 4.5 | pass |
| `.cc-label` | rgb(74, 85, 104) | rgb(255,255,255) | 7.53 | 4.5 | pass |
| `.cc-plain` | rgb(27, 36, 48) | rgb(255,255,255) | 15.65 | 4.5 | pass |
| `details summary` | rgb(11, 74, 111) | rgb(255,255,255) | 9.45 | 4.5 | pass |
| `.act-text` | rgb(27, 36, 48) | rgb(255,255,255) | 15.65 | 4.5 | pass |
| `.draft-note` | rgb(74, 85, 104) | rgb(255,255,255) | 7.53 | 4.5 | pass |
| `.cites` | rgb(74, 85, 104) | rgb(255,255,255) | 7.53 | 4.5 | pass |
| `.never-send` | rgb(11, 61, 51) | rgb(226,240,234) | 10.34 | 4.5 | pass |
| `.draft-body` | rgb(27, 36, 48) | rgb(244,241,232) | 13.86 | 4.5 | pass |
| `.site-footer` | rgb(74, 85, 104) | rgb(244,241,232) | 6.66 | 4.5 | pass |
| `.status` | rgb(11, 61, 51) | rgb(244,241,232) | 10.75 | 4.5 | pass |
| `.step-pos` | rgb(27, 36, 48) | rgb(244,241,232) | 13.86 | 4.5 | pass |

### high contrast + 200% text — 31 elements checked, 0 failures

| Element | Foreground | Background | Ratio | Required | Result |
| --- | --- | --- | ---: | ---: | --- |
| `.brand-name` | rgb(255, 255, 255) | rgb(0,0,0) | 21 | 3 | pass |
| `.brand-tag` | rgb(245, 245, 245) | rgb(0,0,0) | 19.26 | 3 | pass |
| `.pill` | rgb(255, 225, 77) | rgb(0,0,0) | 16.13 | 3 | pass |
| `.panel-title` | rgb(255, 255, 255) | rgb(0,0,0) | 21 | 3 | pass |
| `.panel-note` | rgb(245, 245, 245) | rgb(0,0,0) | 19.26 | 3 | pass |
| `.hint` | rgb(245, 245, 245) | rgb(0,0,0) | 19.26 | 3 | pass |
| `.field-label` | rgb(255, 255, 255) | rgb(0,0,0) | 21 | 3 | pass |
| `.sample-kicker` | rgb(245, 245, 245) | rgb(0,0,0) | 19.26 | 3 | pass |
| `.sample-title` | rgb(255, 255, 255) | rgb(0,0,0) | 21 | 3 | pass |
| `.sample-btn[aria-pressed="true"]` | rgb(255, 225, 77) | rgb(0,0,0) | 16.13 | 3 | pass |
| `.btn.primary` | rgb(0, 0, 0) | rgb(255,225,77) | 16.13 | 3 | pass |
| `.eyebrow` | rgb(255, 225, 77) | rgb(0,0,0) | 16.13 | 3 | pass |
| `.result-title` | rgb(255, 255, 255) | rgb(0,0,0) | 21 | 3 | pass |
| `.lede` | rgb(245, 245, 245) | rgb(0,0,0) | 19.26 | 3 | pass |
| `.meaning-big` | rgb(255, 225, 77) | rgb(0,0,0) | 16.13 | 3 | pass |
| `.meaning-sub` | rgb(255, 255, 255) | rgb(0,0,0) | 21 | 3 | pass |
| `.clean-list li` | rgb(255, 255, 255) | rgb(0,0,0) | 21 | 3 | pass |
| `.metrics th` | rgb(245, 245, 245) | rgb(0,0,0) | 19.26 | 3 | pass |
| `.metrics td` | rgb(255, 255, 255) | rgb(0,0,0) | 21 | 3 | pass |
| `.chip` | rgb(255, 225, 77) | rgb(0,0,0) | 16.13 | 3 | pass |
| `.cc-label` | rgb(245, 245, 245) | rgb(0,0,0) | 19.26 | 3 | pass |
| `.cc-plain` | rgb(255, 255, 255) | rgb(0,0,0) | 21 | 3 | pass |
| `details summary` | rgb(255, 225, 77) | rgb(0,0,0) | 16.13 | 3 | pass |
| `.act-text` | rgb(255, 255, 255) | rgb(0,0,0) | 21 | 3 | pass |
| `.draft-note` | rgb(245, 245, 245) | rgb(0,0,0) | 19.26 | 3 | pass |
| `.cites` | rgb(245, 245, 245) | rgb(0,0,0) | 19.26 | 3 | pass |
| `.never-send` | rgb(255, 225, 77) | rgb(0,0,0) | 16.13 | 3 | pass |
| `.draft-body` | rgb(255, 255, 255) | rgb(0,0,0) | 21 | 3 | pass |
| `.site-footer` | rgb(245, 245, 245) | rgb(0,0,0) | 19.26 | 3 | pass |
| `.status` | rgb(255, 225, 77) | rgb(0,0,0) | 16.13 | 3 | pass |
| `.step-pos` | rgb(255, 255, 255) | rgb(0,0,0) | 21 | 3 | pass |

## All checks

### unit — 105 passed, 0 failed

- [PASS] syllables: appointment = 3
- [PASS] syllables: contract = 2
- [PASS] syllables: fee = 1
- [PASS] syllables: approximately = 5
- [PASS] readability counts 2 sentences
- [PASS] readability returns a FK grade >= 0
- [PASS] splitSentences: dates and amounts
- [PASS] splitSentences: decimal 3.2 is not a boundary
- [PASS] splitSentences: e.g. is not a boundary
- [PASS] splitSentences: semicolon splits
- [PASS] safe splitter keeps a leading "If" condition with its main clause
- [PASS] aggressive splitter breaks the same sentence (ablation only)
- [PASS] orphan-fragment detector finds the broken conditional
- [PASS] safe splitter leaves the "To end this contract, call ..." clause whole
- [PASS] safe splitter turns ", which means" into "This means"
- [PASS] safe splitter splits on "but"
- [PASS] lexicon: prior to -> before
- [PASS] lexicon: early termination fee -> early exit fee
- [PASS] lexicon: We shall provide -> we will give you
- [PASS] lexicon: no later than -> by (negation-safe, counted)
- [PASS] lexicon: In accordance with clause 9.1, -> Under clause 9.1,
- [PASS] lexicon: clause 4.3 reference becomes "(clause 4.3)"
- [PASS] lexicon: jargon count > 0 for legalese
- [PASS] glossary finds VAT and tariff sheet
- [PASS] lexicon has at least 150 rules
- [PASS] every lexicon rule has a find pattern and a replacement
- [PASS] facts: money found
- [PASS] facts: date found
- [PASS] facts: duration found
- [PASS] facts: percent found
- [PASS] fact lock catches a changed amount
- [PASS] fact lock catches a dropped negation
- [PASS] fact lock accepts a negation-safe rule (negConsumed = 1)
- [PASS] fact lock rejects the same change when not declared negation-safe
- [PASS] fact lock passes when the sentence is unchanged
- [PASS] bill: all facts kept (missing 0, extra 0)
- [PASS] bill: every negation kept
- [PASS] bill: no sentence fell back to verbatim
- [PASS] bill: reading grade went down
- [PASS] bill: reading ease went up
- [PASS] bill: no more long sentences than before
- [PASS] bill: plain sentences are capped and punctuated
- [PASS] bill: no double spaces in plain text
- [PASS] bill: deterministic (same input, same output twice)
- [PASS] bill: has word help
- [PASS] contract: all facts kept (missing 0, extra 0)
- [PASS] contract: every negation kept
- [PASS] contract: no sentence fell back to verbatim
- [PASS] contract: reading grade went down
- [PASS] contract: reading ease went up
- [PASS] contract: no more long sentences than before
- [PASS] contract: plain sentences are capped and punctuated
- [PASS] contract: no double spaces in plain text
- [PASS] contract: deterministic (same input, same output twice)
- [PASS] contract: has word help
- [PASS] manual: all facts kept (missing 0, extra 0)
- [PASS] manual: every negation kept
- [PASS] manual: no sentence fell back to verbatim
- [PASS] manual: reading grade went down
- [PASS] manual: reading ease went up
- [PASS] manual: no more long sentences than before
- [PASS] manual: plain sentences are capped and punctuated
- [PASS] manual: no double spaces in plain text
- [PASS] manual: deterministic (same input, same output twice)
- [PASS] manual: has word help
- [PASS] bill: doc type is bill
- [PASS] bill: price-change sentence
- [PASS] bill: "you must tell us before 1 March 2027"
- [PASS] bill: "Payment is due by 20 February 2027."
- [PASS] bill: late fee sentence
- [PASS] bill: end-contract sentence keeps clause 4.3
- [PASS] bill: checklist has 4 steps
- [PASS] bill: first step is the payment due 20 February 2027
- [PASS] bill: second step is the 1 March 2027 deadline
- [PASS] bill: draft rejects the price change
- [PASS] bill: draft cites the amounts, date and clause
- [PASS] bill: draft leaves the name to the customer
- [PASS] bill: draft is labelled "never sent automatically"
- [PASS] bill: key facts include dates and amounts
- [PASS] contract: doc type is contract
- [PASS] contract: 2.1 plain sentence
- [PASS] contract: 4.4 stays ONE sentence (condition not split off)
- [PASS] contract: 8.4 plain sentence
- [PASS] contract: 9.1 plain sentence
- [PASS] contract: 9.2 split into two sentences
- [PASS] contract: checklist cites clauses 4.4, 6.1, 8.3
- [PASS] contract: draft is a notice to end the contract
- [PASS] manual: doc type is manual
- [PASS] manual: "wet place" sentence
- [PASS] manual: late return sentence
- [PASS] manual: "we will give you a prepaid return bag"
- [PASS] manual: checklist has a "Do not" warning
- [PASS] manual: checklist has the return step with 14 days
- [PASS] manual: draft is the router return message
- [PASS] injected fault (money removed): every line that had an amount falls back
- [PASS] injected fault (money removed): what is shown is the untouched original
- [PASS] injected fault (money removed): lines without an amount still go through
- [PASS] injected fault (negations removed): lines with a negation fall back
- [PASS] empty input does not throw and returns no blocks
- [PASS] script tags are just text to the engine
- [PASS] custom text: contact action with a due date
- [PASS] multi-sentence paragraph: each action sentence becomes its own step
- [PASS] hard word left in an output sentence is flagged
- [PASS] hard word: the sentence is not falsely claimed as plain ("indemnify" stays)
- [PASS] a 40-document paste (707 blocks) finishes in under 2 seconds

### benchmark — 8 passed, 0 failed

- [PASS] corpus: 0 facts lost or added at shipped settings
- [PASS] corpus: 0 sentence fell back to verbatim at shipped settings
- [PASS] corpus: 0 orphan fragments at shipped settings
- [PASS] corpus: mean FK grade dropped
- [PASS] corpus: mean reading ease rose
- [PASS] corpus: mean words per sentence fell
- [PASS] corpus: at least 80% of plain sentences are 20 words or fewer
- [PASS] ablation: shipped engine has 0 guard failures across corpus

### ablation — 2 passed, 0 failed

- [PASS] ablation: aggressive splitter creates orphan fragments that the shipped output does not have
- [PASS] fact lock catches 100% of injected money-drop faults on lines that had an amount

### e2e — 61 passed, 0 failed

- [PASS] page title mentions ClauseCard
- [PASS] exactly one h1
- [PASS] sample 1 loads on first view
- [PASS] sample 1 renders plain cards
- [PASS] sample 1 shows the meaning check number
- [PASS] sample 1 shows 4 next steps
- [PASS] sample 1 shows a ready-to-send draft
- [PASS] draft text contains the amount and the clause
- [PASS] draft is editable (not readonly)
- [PASS] glossary details present
- [PASS] all buttons have an accessible name
- [PASS] heading levels never jump by more than one
- [PASS] clicking sample 2 shows contract title
- [PASS] sample 2 button is pressed
- [PASS] status announces the result
- [PASS] sample 2 card Clause 4.4 exists
- [PASS] sample 2 checklist has 4 steps
- [PASS] sample 2 draft is the end-contract letter
- [PASS] clicking sample 3 shows router notice
- [PASS] sample 3 checklist has 6 steps
- [PASS] sample 3 draft is the router return letter
- [PASS] pasted text becomes a result
- [PASS] pasted text is rewritten
- [PASS] pasted text checklist has 2 steps
- [PASS] empty input shows a polite message and keeps the last result
- [PASS] pasted HTML is shown as text, never executed
- [PASS] no <script> element was injected
- [PASS] text size button enlarges text
- [PASS] text size output shows the percentage
- [PASS] text size reaches 200% (at least double)
- [PASS] larger button is disabled at the maximum
- [PASS] text size returns to 100%
- [PASS] high contrast mode switches to black background
- [PASS] high contrast toggle reports pressed
- [PASS] high contrast can be switched off
- [PASS] extra spacing changes letter spacing
- [PASS] step mode shows the controls
- [PASS] step mode shows exactly one card at a time
- [PASS] step mode says Card 1 of N
- [PASS] Previous is disabled on the first card
- [PASS] Next moves to card 2
- [PASS] ArrowRight moves on in step mode
- [PASS] ArrowLeft moves back
- [PASS] step mode stops at the last card
- [PASS] turning step mode off shows all cards again
- [PASS] ticked step is remembered after reload (this device only)
- [PASS] unticking is remembered too
- [PASS] Copy message confirms in its status line
- [PASS] clipboard holds the message text
- [PASS] Read aloud sends the key facts to the speech engine
- [PASS] Read aloud button reports pressed while reading
- [PASS] Read aloud can be stopped
- [PASS] print view hides the sidebar and buttons
- [PASS] first Tab stop is the skip link
- [PASS] keyboard Enter activates a sample button
- [PASS] keyboard Enter activates the text size button
- [PASS] 320 px wide: no sideways scrolling
- [PASS] 320 px wide at 200% text + high contrast: still no sideways scrolling
- [PASS] served app made no request outside its own origin
- [PASS] no uncaught page errors during the whole run
- [PASS] no console errors during the whole run

### colour contrast — 3 passed, 0 failed

- [PASS] 0 failures — high contrast mode (31 elements) — nothing measured
- [PASS] 0 failures — default light mode (31 elements) — nothing measured
- [PASS] 0 failures — high contrast + 200% text (31 elements) — nothing measured

### offline — 6 passed, 0 failed

- [PASS] file:// open works with no server
- [PASS] file:// sample switch works and requests stay on file://
- [PASS] file:// page has no script errors
- [PASS] service worker becomes active
- [PASS] reload with the network offline still works (service worker cache)
- [PASS] offline: switching sample still works

### accessibility (axe-core) — 5 passed, 0 failed

- [PASS] 0 violations — sample 1 (bill) — default
- [PASS] 0 violations — sample 2 (contract)
- [PASS] 0 violations — sample 3 (router notice)
- [PASS] 0 violations — step-by-step + high contrast + 200% text
- [PASS] 0 violations — mobile 360 px — default

### privacy — 3 passed, 0 failed

- [PASS] no http(s) URLs in the shipped app files (only the SVG namespace)
- [PASS] no fetch / XHR / beacons / analytics in app code
- [PASS] no cookie or account code

## Notes and limits

- These are automated checks in headless Chromium. No test with disabled participants or screen-reader users was run for this prototype; that is listed as the next step in the brief.
- Flesch–Kincaid grade and Flesch Reading Ease use a rule-based syllable estimator, so the scores are estimates (same estimator family as our earlier PictoPlain project).
- The fact lock checks numbers, amounts, dates, time limits, percentages and negative words. It does not prove that every nuance survived; that is why every card shows its original sentence and why the lexicon refuses to rewrite what it does not know.

