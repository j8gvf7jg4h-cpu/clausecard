/*
 * ClauseCard unit tests + corpus benchmark + ablation runner
 * Runs inside the browser (loaded by tests/run_tests.py through Playwright).
 */
(function (root) {
  'use strict';
  var CC = root.CC;

  function has(arr, v) { return (arr || []).indexOf(v) !== -1; }
  function contains(str, sub) { return String(str || '').indexOf(sub) !== -1; }

  function suite() {
    var unit = [];
    function ok(name, cond, detail) { unit.push({ name: name, pass: !!cond, detail: cond ? '' : String(detail === undefined ? '' : detail) }); }

    // ---------- readability ----------
    ok('syllables: appointment = 3', CC.readability.countSyllables('appointment') === 3, CC.readability.countSyllables('appointment'));
    ok('syllables: contract = 2', CC.readability.countSyllables('contract') === 2, CC.readability.countSyllables('contract'));
    ok('syllables: fee = 1', CC.readability.countSyllables('fee') === 1, CC.readability.countSyllables('fee'));
    ok('syllables: approximately = 5', CC.readability.countSyllables('approximately') === 5, CC.readability.countSyllables('approximately'));
    var ra = CC.readability.analyze('The cat sat on the mat. It was warm.');
    ok('readability counts 2 sentences', ra.sentences === 2, ra.sentences);
    ok('readability returns a FK grade >= 0', ra.fleschKincaidGrade >= 0, ra.fleschKincaidGrade);

    // ---------- splitter ----------
    ok('splitSentences: dates and amounts', CC.splitter.splitSentences('Bill date: 2 February 2027. Your total is €32.99.').length === 2);
    ok('splitSentences: decimal 3.2 is not a boundary', CC.splitter.splitSentences('It rose by 3.2 GB. Next sentence.').length === 2);
    ok('splitSentences: e.g. is not a boundary', CC.splitter.splitSentences('Write to e.g. our shop. It is open.').length === 2);
    ok('splitSentences: semicolon splits', CC.splitter.splitSentences('Data is 100 GB; speed slows after that. It is fair.').length === 3, CC.splitter.splitSentences('Data is 100 GB; speed slows after that. It is fair.').length);

    var cond = 'If you do not agree to a change under clause 4.3, you may end this contract without an early exit fee before the change takes effect.';
    var safeCond = CC.splitter.shortenSentence(cond, 20, false);
    ok('safe splitter keeps a leading "If" condition with its main clause', safeCond.parts.length === 1, JSON.stringify(safeCond.parts));
    var aggrCond = CC.splitter.shortenSentence(cond, 20, true);
    ok('aggressive splitter breaks the same sentence (ablation only)', aggrCond.parts.length > 1, JSON.stringify(aggrCond.parts));
    ok('orphan-fragment detector finds the broken conditional', CC.splitter.countOrphanFragments(aggrCond.parts) >= 1, JSON.stringify(aggrCond.parts));
    ok('safe splitter leaves the "To end this contract, call ..." clause whole',
      CC.splitter.shortenSentence('To end this contract, call 1904 or write to Brightline Mobile, PO Box 44, Dublin 1.', 8, false).parts.length === 1);
    var which = CC.splitter.shortenSentence('We may change the monthly charge by giving you at least 30 days\' written notice, which means your price can go up.', 12, false);
    ok('safe splitter turns ", which means" into "This means"', which.parts.length === 2 && /^This means/.test(which.parts[1]), JSON.stringify(which.parts));
    var butSplit = CC.splitter.shortenSentence('The fee is capped at €120 but you must pay the monthly charges left in the term.', 10, false);
    ok('safe splitter splits on "but"', butSplit.parts.length === 2 && /^But /.test(butSplit.parts[1]), JSON.stringify(butSplit.parts));

    // ---------- lexicon ----------
    ok('lexicon: prior to -> before', CC.lexicon.apply('Prior to the change').text === 'before the change', CC.lexicon.apply('Prior to the change').text);
    ok('lexicon: early termination fee -> early exit fee', CC.lexicon.apply('The early termination fee is €120.').text === 'The early exit fee is €120.', CC.lexicon.apply('The early termination fee is €120.').text);
    ok('lexicon: We shall provide -> we will give you', CC.lexicon.apply('We shall provide a bag.').text === 'we will give you a bag.', CC.lexicon.apply('We shall provide a bag.').text);
    var nl = CC.lexicon.apply('Payment is due no later than 20 February 2027.');
    ok('lexicon: no later than -> by (negation-safe, counted)', nl.text === 'Payment is due by 20 February 2027.' && nl.negConsumed === 1, nl.text + ' / ' + nl.negConsumed);
    ok('lexicon: In accordance with clause 9.1, -> Under clause 9.1,', CC.lexicon.apply('In accordance with clause 9.1, a complaint must be submitted.').text === 'Under clause 9.1, a complaint must be sent.', CC.lexicon.apply('In accordance with clause 9.1, a complaint must be submitted.').text);
    ok('lexicon: clause 4.3 reference becomes "(clause 4.3)"', CC.lexicon.apply('You may end this contract, in accordance with clause 4.3 of your contract.').text === 'You may end this contract (clause 4.3).', CC.lexicon.apply('You may end this contract, in accordance with clause 4.3 of your contract.').text);
    ok('lexicon: jargon count > 0 for legalese', CC.lexicon.countJargon('Notwithstanding the foregoing, herein shall apply.') >= 2, CC.lexicon.countJargon('Notwithstanding the foregoing, herein shall apply.'));
    var gl = CC.lexicon.findGlossary('Your VAT receipt for the tariff sheet').map(function (g) { return g.term; });
    ok('glossary finds VAT and tariff sheet', has(gl, 'VAT') && has(gl, 'tariff sheet'), JSON.stringify(gl));
    ok('lexicon has at least 150 rules', CC.lexicon.ruleCount >= 150, CC.lexicon.ruleCount);
    ok('every lexicon rule has a find pattern and a replacement', CC.lexicon.rules.every(function (r) { return r.re instanceof RegExp && typeof r.to === 'string'; }));

    // ---------- fact lock ----------
    var fx = CC.facts.extract('Pay €2.49 by 1 March 2027, within 30 days. VAT 23%. Call 1904.');
    ok('facts: money found', has(fx.money, '€2.49'), JSON.stringify(fx.money));
    ok('facts: date found', has(fx.dates, '1 March 2027'), JSON.stringify(fx.dates));
    ok('facts: duration found', has(fx.durations, '30 days'), JSON.stringify(fx.durations));
    ok('facts: percent found', has(fx.percent, '23%'), JSON.stringify(fx.percent));
    var c1 = CC.facts.check('Pay €2.49 now.', 'Pay €2.50 now.');
    ok('fact lock catches a changed amount', !c1.ok && has(c1.missing, '€2.49') && has(c1.extra, '€2.50'), JSON.stringify(c1));
    var c2 = CC.facts.check('You must not share the code.', 'You must share the code.');
    ok('fact lock catches a dropped negation', !c2.ok && !c2.okNeg, JSON.stringify(c2));
    ok('fact lock accepts a negation-safe rule (negConsumed = 1)', CC.facts.check('Pay no later than 5 May.', 'Pay by 5 May.', 1).ok === true);
    ok('fact lock rejects the same change when not declared negation-safe', CC.facts.check('Pay no later than 5 May.', 'Pay by 5 May.', 0).ok === false);
    ok('fact lock passes when the sentence is unchanged', CC.facts.check('Pay €2.49 by 1 March 2027.', 'Pay €2.49 by 1 March 2027.').ok === true);

    // ---------- engine on the three built-in samples ----------
    var byId = {};
    CC.samples.forEach(function (s) { byId[s.id] = CC.engine.analyze(s.text); });
    var bill = byId.bill, contract = byId.contract, manual = byId.manual;

    [['bill', bill], ['contract', contract], ['manual', manual]].forEach(function (p) {
      var id = p[0], r = p[1];
      ok(id + ': all facts kept (missing 0, extra 0)', r.factsSummary.missing.length === 0 && r.factsSummary.extra.length === 0 && r.factsSummary.kept === r.factsSummary.total, JSON.stringify(r.factsSummary));
      ok(id + ': every negation kept', r.factsSummary.negOk === true, JSON.stringify(r.factsSummary));
      ok(id + ': no sentence fell back to verbatim', r.factsSummary.verbatimCount === 0, r.factsSummary.verbatimCount);
      ok(id + ': reading grade went down', r.metrics.after.fleschKincaidGrade < r.metrics.before.fleschKincaidGrade, r.metrics.before.fleschKincaidGrade + ' -> ' + r.metrics.after.fleschKincaidGrade);
      ok(id + ': reading ease went up', r.metrics.after.fleschReadingEase > r.metrics.before.fleschReadingEase, r.metrics.before.fleschReadingEase + ' -> ' + r.metrics.after.fleschReadingEase);
      ok(id + ': no more long sentences than before', r.metrics.longAfter <= r.metrics.longBefore, r.metrics.longBefore + ' -> ' + r.metrics.longAfter);
      ok(id + ': plain sentences are capped and punctuated', r.plainSentenceList.every(function (s) { return /[.!?][”’'")\]]*$/.test(s) && /^[A-Z0-9"“(]/.test(s); }), JSON.stringify(r.plainSentenceList.filter(function (s) { return !(/[.!?][”’'")\]]*$/.test(s) && /^[A-Z0-9"“(]/.test(s)); })));
      ok(id + ': no double spaces in plain text', r.plainSentenceList.every(function (s) { return s.indexOf('  ') === -1; }));
      ok(id + ': deterministic (same input, same output twice)', JSON.stringify(CC.engine.analyze(CC.samples.filter(function (s) { return s.id === id; })[0].text).blocks.map(function (b) { return b.plain; })) === JSON.stringify(r.blocks.map(function (b) { return b.plain; })));
      ok(id + ': has word help', r.glossary.length > 0, r.glossary.length);
    });

    ok('bill: doc type is bill', bill.docType === 'bill', bill.docType);
    ok('bill: price-change sentence', has(bill.plainSentenceList, 'From 1 March 2027, the monthly Administrative and network fee will go up from €2.49 to €4.99.'), JSON.stringify(bill.plainSentenceList));
    ok('bill: "you must tell us before 1 March 2027"', has(bill.plainSentenceList, 'If you do not agree to this change, you must tell us before 1 March 2027.'), JSON.stringify(bill.plainSentenceList));
    ok('bill: "Payment is due by 20 February 2027."', has(bill.plainSentenceList, 'Payment is due by 20 February 2027.'), JSON.stringify(bill.plainSentenceList));
    ok('bill: late fee sentence', has(bill.plainSentenceList, 'A late payment fee of €5.00 will apply if you do not pay within 14 days of the due date.'), JSON.stringify(bill.plainSentenceList));
    ok('bill: end-contract sentence keeps clause 4.3', bill.plainSentenceList.some(function (s) { return contains(s, 'without an early exit fee before the change takes effect (clause 4.3)'); }), JSON.stringify(bill.plainSentenceList));
    ok('bill: checklist has 4 steps', bill.checklist.length === 4, bill.checklist.length);
    ok('bill: first step is the payment due 20 February 2027', bill.checklist[0].kind === 'pay' && bill.checklist[0].when === 'by 20 February 2027' && has(bill.checklist[0].amounts, '€32.99'), JSON.stringify(bill.checklist[0]));
    ok('bill: second step is the 1 March 2027 deadline', bill.checklist[1].when === 'before 1 March 2027', JSON.stringify(bill.checklist[1]));
    ok('bill: draft rejects the price change', bill.messages.drafts.length === 1 && bill.messages.drafts[0].id === 'reject-price-change');
    var bd = bill.messages.drafts[0];
    ok('bill: draft cites the amounts, date and clause', contains(bd.body, '€2.49') && contains(bd.body, '€4.99') && contains(bd.body, '1 March 2027') && contains(bd.body, 'clause 4.3'), bd.body);
    ok('bill: draft leaves the name to the customer', contains(bd.body, '[Your name]') && !/Park|Hae/.test(bd.body));
    ok('bill: draft is labelled "never sent automatically"', contains(bd.note, 'send it yourself') || contains(bd.note, 'send it yourself'));
    ok('bill: key facts include dates and amounts', has(bill.keyFacts.dates, '1 March 2027') && has(bill.keyFacts.money, '€32.99'), JSON.stringify(bill.keyFacts));

    ok('contract: doc type is contract', contract.docType === 'contract', contract.docType);
    ok('contract: 2.1 plain sentence', has(contract.plainSentenceList, 'This contract starts on the activation date and lasts at least 12 months.'), JSON.stringify(contract.plainSentenceList));
    ok('contract: 4.4 stays ONE sentence (condition not split off)', contract.plainSentenceList.some(function (s) { return s === 'If you do not agree to a change under clause 4.3, you may end this contract without an early exit fee before the change takes effect.'; }), JSON.stringify(contract.plainSentenceList));
    ok('contract: 8.4 plain sentence', has(contract.plainSentenceList, 'Your contract ends 30 days after we receive your request.'), JSON.stringify(contract.plainSentenceList));
    ok('contract: 9.1 plain sentence', has(contract.plainSentenceList, 'You must send a complaint within 6 months of the charge you disagree with.'), JSON.stringify(contract.plainSentenceList));
    ok('contract: 9.2 split into two sentences', contract.plainSentenceList.some(function (s) { return contains(s, 'your speed will slow down under the fair use policy'); }) && has(contract.plainSentenceList, 'The Unlimited 5G Plus plan includes 100 GB of data each billing cycle.'), JSON.stringify(contract.plainSentenceList));
    ok('contract: checklist cites clauses 4.4, 6.1, 8.3', ['Clause 4.4', 'Clause 6.1', 'Clause 8.3'].every(function (l) { return contract.checklist.some(function (c) { return c.label === l; }); }), JSON.stringify(contract.checklist.map(function (c) { return c.label; })));
    ok('contract: draft is a notice to end the contract', contract.messages.drafts.length === 1 && contract.messages.drafts[0].id === 'end-contract' && contains(contract.messages.drafts[0].body, '30 days'), JSON.stringify(contract.messages.drafts.map(function (d) { return d.id; })));

    ok('manual: doc type is manual', manual.docType === 'manual', manual.docType);
    ok('manual: "wet place" sentence', has(manual.plainSentenceList, 'Do not use the device near water or in a wet place.'), JSON.stringify(manual.plainSentenceList));
    ok('manual: late return sentence', has(manual.plainSentenceList, 'A late return fee of €39.00 will apply if you do not return the router within 14 days.'), JSON.stringify(manual.plainSentenceList));
    ok('manual: "we will give you a prepaid return bag"', manual.plainSentenceList.some(function (s) { return contains(s, 'We will give you a prepaid return bag'); }), JSON.stringify(manual.plainSentenceList));
    ok('manual: checklist has a "Do not" warning', manual.checklist.some(function (c) { return c.kind === 'warning'; }));
    ok('manual: checklist has the return step with 14 days', manual.checklist.some(function (c) { return c.kind === 'return' && c.when === 'within 14 days'; }), JSON.stringify(manual.checklist));
    ok('manual: draft is the router return message', manual.messages.drafts.length === 1 && manual.messages.drafts[0].id === 'return-router' && contains(manual.messages.drafts[0].body, '€39.00') && contains(manual.messages.drafts[0].body, '14 days'));

    // ---------- fact lock in the engine (fault injection) ----------
    var f1 = CC.engine.analyze(CC.samples[0].text, { injectFault: 'drop-money' });
    var f1money = f1.blocks.filter(function (b) { return b.kind !== 'heading' && b.kind !== 'meta' && /[€£$]/.test(b.text); });
    ok('injected fault (money removed): every line that had an amount falls back', f1money.length >= 3 && f1money.every(function (b) { return b.verbatim && b.fallback === 'fact'; }), JSON.stringify(f1money.map(function (b) { return [b.verbatim, b.fallback]; })));
    ok('injected fault (money removed): what is shown is the untouched original', f1.blocks.filter(function (b) { return b.verbatim; }).every(function (b) { return b.plain === b.text; }));
    ok('injected fault (money removed): lines without an amount still go through', f1.factsSummary.verbatimCount < f1.factsSummary.blockCount, f1.factsSummary.verbatimCount + '/' + f1.factsSummary.blockCount);
    var f2 = CC.engine.analyze(CC.samples[0].text, { injectFault: 'drop-negation' });
    ok('injected fault (negations removed): lines with a negation fall back', f2.factsSummary.verbatimCount >= 3, f2.factsSummary.verbatimCount);

    // ---------- edge cases ----------
    var empty = CC.engine.analyze('');
    ok('empty input does not throw and returns no blocks', empty.blocks.length === 0);
    var xss = CC.engine.analyze('<script>window.__xss=1</script> Pay €5 by 1 May 2027.');
    ok('script tags are just text to the engine', xss.blocks.length >= 1 && contains(xss.blocks[0].text, '<script>'));
    var custom = CC.engine.analyze('Call 4420 to cancel your contract by 9 April 2027.');
    ok('custom text: contact action with a due date', custom.checklist.length === 1 && (custom.checklist[0].kind === 'end' || custom.checklist[0].kind === 'contact') && custom.checklist[0].when === 'by 9 April 2027', JSON.stringify(custom.checklist));
    var multi = CC.engine.analyze('This is a note about your bill. You must pay €7.00 by 3 May 2027. Call 4420 to cancel your contract prior to 3 May 2027. Please read the rest.');
    ok('multi-sentence paragraph: each action sentence becomes its own step', multi.checklist.length === 2 && multi.checklist[0].kind === 'pay' && multi.checklist[1].kind === 'end' && contains(multi.checklist[1].text, 'before 3 May 2027'), JSON.stringify(multi.checklist));
    var hard = CC.engine.analyze('We shall indemnify you against all liability hereunder.');
    ok('hard word left in an output sentence is flagged', hard.blocks.some(function (b) { return b.hardAfter > 0; }), JSON.stringify(hard.blocks.map(function (b) { return [b.plain, b.hardAfter]; })));
    ok('hard word: the sentence is not falsely claimed as plain ("indemnify" stays)', contains(hard.blocks[0].plain, 'indemnify'));
    var big = [];
    for (var i = 0; i < 40; i++) big.push(CC.samples[i % 3].text);
    var t0 = performance.now();
    var bigRes = CC.engine.analyze(big.join('\n'));
    var bigMs = performance.now() - t0;
    ok('a 40-document paste (' + bigRes.blocks.length + ' blocks) finishes in under 2 seconds', bigMs < 2000, bigMs.toFixed(1) + ' ms');

    return { unit: unit, byId: byId, bigMs: bigMs };
  }

  // ---------- benchmark ----------
  function median(a) { var b = a.slice().sort(function (x, y) { return x - y; }); return b[Math.floor(b.length / 2)]; }

  function hashStr(s) {
    var h = 2166136261;
    for (var i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
    return (h >>> 0).toString(16);
  }

  function measureOne(text) {
    CC.engine.analyze(text); // warm
    var times = [];
    var r;
    for (var i = 0; i < 5; i++) {
      var t0 = performance.now();
      r = CC.engine.analyze(text);
      times.push(performance.now() - t0);
    }
    var sentences = r.plainSentenceList.length;
    var shortOnes = r.plainSentenceList.filter(function (s) { return CC.splitter.wordCount(s) <= 20; }).length;
    return {
      result: r,
      ms: median(times),
      words: r.metrics.before.words,
      fkBefore: r.metrics.before.fleschKincaidGrade, fkAfter: r.metrics.after.fleschKincaidGrade,
      easeBefore: r.metrics.before.fleschReadingEase, easeAfter: r.metrics.after.fleschReadingEase,
      wpsBefore: r.metrics.before.avgSentenceLength, wpsAfter: r.metrics.after.avgSentenceLength,
      sentencesBefore: r.metrics.before.sentences, sentencesAfter: sentences,
      longBefore: r.metrics.longBefore, longAfter: r.metrics.longAfter,
      shareShort: sentences ? shortOnes / sentences : 1,
      factsTotal: r.factsSummary.total, factsKept: r.factsSummary.kept,
      missing: r.factsSummary.missing.length, extra: r.factsSummary.extra.length,
      verbatim: r.factsSummary.verbatimCount, blocks: r.factsSummary.blockCount,
      changes: r.metrics.changeCount, splits: r.metrics.splits,
      jargonBefore: r.metrics.jargonBefore, jargonAfter: r.metrics.jargonAfter,
      hardWords: Object.keys(r.metrics.hardAfterWords || {})
    };
  }

  function mean(arr) { return arr.length ? arr.reduce(function (a, b) { return a + b; }, 0) / arr.length : 0; }
  function round(n, d) { var f = Math.pow(10, d === undefined ? 1 : d); return Math.round(n * f) / f; }

  function runBenchmark(texts) {
    var docs = [], hashParts = [];
    texts.forEach(function (t) {
      var m = measureOne(t.text);
      hashParts.push(m.result.plainSentenceList.join(' '));
      docs.push({
        name: t.name,
        words: m.words, ms: round(m.ms, 1),
        fkBefore: m.fkBefore, fkAfter: m.fkAfter, easeBefore: m.easeBefore, easeAfter: m.easeAfter,
        wpsBefore: m.wpsBefore, wpsAfter: m.wpsAfter,
        sentencesBefore: m.sentencesBefore, sentencesAfter: m.sentencesAfter,
        longBefore: m.longBefore, longAfter: m.longAfter,
        shareShort: round(m.shareShort * 100, 1),
        factsTotal: m.factsTotal, factsKept: m.factsKept, missing: m.missing, extra: m.extra,
        verbatim: m.verbatim, blocks: m.blocks, changes: m.changes, splits: m.splits,
        jargonBefore: m.jargonBefore, jargonAfter: m.jargonAfter, hardWords: m.hardWords,
        orphans: CC.splitter.countOrphanFragments(m.result.plainSentenceList)
      });
    });
    var s = {
      docs: docs.length,
      words: docs.reduce(function (a, d) { return a + d.words; }, 0),
      fkBefore: round(mean(docs.map(function (d) { return d.fkBefore; })), 1),
      fkAfter: round(mean(docs.map(function (d) { return d.fkAfter; })), 1),
      easeBefore: round(mean(docs.map(function (d) { return d.easeBefore; })), 1),
      easeAfter: round(mean(docs.map(function (d) { return d.easeAfter; })), 1),
      wpsBefore: round(mean(docs.map(function (d) { return d.wpsBefore; })), 1),
      wpsAfter: round(mean(docs.map(function (d) { return d.wpsAfter; })), 1),
      factsTotal: docs.reduce(function (a, d) { return a + d.factsTotal; }, 0),
      factsKept: docs.reduce(function (a, d) { return a + d.factsKept; }, 0),
      missing: docs.reduce(function (a, d) { return a + d.missing; }, 0),
      extra: docs.reduce(function (a, d) { return a + d.extra; }, 0),
      verbatim: docs.reduce(function (a, d) { return a + d.verbatim; }, 0),
      blocks: docs.reduce(function (a, d) { return a + d.blocks; }, 0),
      changes: docs.reduce(function (a, d) { return a + d.changes; }, 0),
      splits: docs.reduce(function (a, d) { return a + d.splits; }, 0),
      sentencesAfter: docs.reduce(function (a, d) { return a + d.sentencesAfter; }, 0),
      longAfter: docs.reduce(function (a, d) { return a + d.longAfter; }, 0),
      orphans: docs.reduce(function (a, d) { return a + d.orphans; }, 0),
      meanMs: round(mean(docs.map(function (d) { return d.ms; })), 2),
      maxMs: round(Math.max.apply(null, docs.map(function (d) { return d.ms; })), 2)
    };
    s.shareShort = round(100 * (s.sentencesAfter - s.longAfter) / s.sentencesAfter, 1);
    s.hash = hashStr(hashParts.join('\n'));
    return { docs: docs, summary: s };
  }

  // ---------- ablation ----------
  function runAblation(texts) {
    var stages = { original: [], lexicon: [], shipped: [], aggressive: [] };
    var guardOff = { failingBlocks: 0, orphanFragments: 0, blocks: 0, docs: 0 };
    var injected = { blocks: 0, eligible: 0, caught: 0 };
    texts.forEach(function (t) {
      var r0 = CC.engine.analyze(t.text);
      var lex = CC.engine.analyze(t.text, { maxWords: 999 });
      var aggr = CC.engine.analyze(t.text, { aggressive: true, guard: false });
      stages.original.push(r0.metrics.before);
      stages.lexicon.push(lex.metrics.after);
      stages.shipped.push(r0.metrics.after);
      stages.aggressive.push(aggr.metrics.after);

      guardOff.docs++;
      aggr.blocks.forEach(function (b) {
        if (b.kind === 'heading' || b.kind === 'meta') return;
        guardOff.blocks++;
        if (b.guardFailed) guardOff.failingBlocks++;
      });
      guardOff.orphanFragments += CC.splitter.countOrphanFragments(aggr.plainSentenceList) - CC.splitter.countOrphanFragments(r0.plainSentenceList);

      var inj = CC.engine.analyze(t.text, { injectFault: 'drop-money' });
      inj.blocks.forEach(function (b) {
        if (b.kind === 'heading' || b.kind === 'meta') return;
        injected.blocks++;
        if (/[€£$]/.test(b.text)) {
          injected.eligible++;
          if (b.verbatim) injected.caught++;
        }
      });
    });
    function summ(ms) {
      return {
        fk: round(mean(ms.map(function (m) { return m.fleschKincaidGrade; })), 1),
        ease: round(mean(ms.map(function (m) { return m.fleschReadingEase; })), 1),
        wps: round(mean(ms.map(function (m) { return m.avgSentenceLength; })), 1)
      };
    }
    return {
      stages: {
        original: summ(stages.original),
        lexicon: summ(stages.lexicon),
        shipped: summ(stages.shipped),
        aggressive: summ(stages.aggressive)
      },
      guardOff: guardOff,
      injected: injected,
      shippedFailingBlocks: texts.reduce(function (a, t) { return a + CC.engine.analyze(t.text).blocks.filter(function (b) { return b.guardFailed; }).length; }, 0)
    };
  }

  root.CC_TESTS = {
    run: function (opts) {
      var s = suite();
      var texts = opts.texts;
      return {
        unit: s.unit,
        benchmark: runBenchmark(texts),
        ablation: runAblation(texts)
      };
    }
  };
})(typeof window !== 'undefined' ? window : globalThis);
