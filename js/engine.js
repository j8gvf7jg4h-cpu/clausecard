/*
 * ClauseCard engine
 * ------------------------------------------------------------
 *   text -> blocks (headings, clauses, bill lines, paragraphs)
 *        -> split sentences (abbreviation-safe)
 *        -> plain-talk lexicon (find/replace rules, change log)
 *        -> shorten long sentences (safe splits only)
 *        -> FACT LOCK: every number, amount, date, time limit, percentage
 *           and negation must survive; if not, show the original word for word
 *        -> readability before / after (Flesch-Kincaid, Flesch Reading Ease)
 *        -> key facts, action checklist, ready-to-send draft (messages.js)
 *
 * Runs synchronously in the browser. No network calls of any kind.
 */
(function (root) {
  'use strict';
  var CC = root.CC = root.CC || {};

  var DATE_SRC = '(?:\\d{1,2}\\s+(?:January|February|March|April|May|June|July|August|September|October|November|December)(?:\\s+\\d{4})?|(?:January|February|March|April|May|June|July|August|September|October|November|December)\\s+\\d{1,2},?\\s+\\d{4})';
  var DATE_RE = new RegExp('\\b' + DATE_SRC + '\\b', 'g');
  var DUR_RE = /\b\d+(?:[.,]\d+)?\s?(?:seconds?|minutes?|hours?|days?|weeks?|months?|years?)\b/gi;

  var MONTHS = { january: 0, february: 1, march: 2, april: 3, may: 4, june: 5, july: 6, august: 7, september: 8, october: 9, november: 10, december: 11 };

  function escapeHtml(s) {
    return String(s).replace(/[&<>"']/g, function (c) {
      return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c];
    });
  }

  /** hash for localStorage keys (djb2) */
  function hashText(text) {
    var h = 5381;
    for (var i = 0; i < text.length; i++) h = ((h << 5) + h + text.charCodeAt(i)) | 0;
    return (h >>> 0).toString(36);
  }

  function smartCase(s) {
    var t = String(s || '').trim();
    var letters = t.replace(/[^A-Za-z]/g, '');
    if (letters.length >= 3 && letters === letters.toUpperCase()) {
      var SMALL = /^(and|or|of|the|a|an|to|in|on|for|with|at|by|from|as)$/i;
      t = t.split(' ').map(function (w, i) {
        if (/\d/.test(w)) return w; // keep product codes like BR-220 or 5G
        var low = w.toLowerCase();
        if (i > 0 && SMALL.test(low.replace(/[^a-z]/g, ''))) return low;
        return low.replace(/(^|[-—–:(/])([a-z])/g, function (m, a, b) { return a + b.toUpperCase(); });
      }).join(' ');
    }
    return t;
  }

  function isHeading(line) {
    if (line.length > 95) return false;
    var letters = line.replace(/[^A-Za-z]/g, '');
    if (letters.length >= 3 && letters === letters.toUpperCase()) return true;
    if (/:$/.test(line) && line.split(/\s+/).length <= 5) return true;
    return false;
  }

  function firstColon(line) {
    var i = line.indexOf(':');
    if (i <= 0 || i > 75) return -1;
    var head = line.slice(0, i);
    if (/[!?]|\.\s|\.$/.test(head)) return -1;
    if (line.length - i - 1 > 70) return -1;
    return i;
  }

  function parseDoc(text) {
    var lines = String(text || '').replace(/\r/g, '').split('\n').map(function (l) { return l.replace(/\s+$/, '').replace(/^\s+/, ''); }).filter(function (l) { return l.length > 0; });
    var blocks = [];
    lines.forEach(function (line) {
      var b = { kind: 'para', label: '', text: line };
      var mClause = line.match(/^(\d+(?:\.\d+)+)\.?\s+(.*)$/);
      if (isHeading(line)) {
        b.kind = 'heading';
        b.text = line.replace(/:\s*$/, '');
        b.title = smartCase(b.text);
        blocks.push(b);
        return;
      }
      if (mClause && mClause[2].length > 15) {
        b.kind = 'clause'; b.label = 'Clause ' + mClause[1]; b.text = mClause[2];
        blocks.push(b); return;
      }
      if (/^[-•*·]\s+/.test(line)) {
        b.kind = 'bullet'; b.text = line.replace(/^[-•*·]\s+/, '');
        blocks.push(b); return;
      }
      var mNum = line.match(/^(\d+)[.)]\s+(.*)$/);
      if (mNum && mNum[2].length > 10) {
        b.kind = 'bullet'; b.label = 'Step ' + mNum[1]; b.text = mNum[2];
        blocks.push(b); return;
      }
      var ci = firstColon(line);
      if (ci !== -1) {
        b.kind = 'meta';
        b.key = line.slice(0, ci).trim();
        b.value = line.slice(ci + 1).trim();
        b.text = b.key + ': ' + b.value;
        blocks.push(b); return;
      }
      blocks.push(b);
    });
    // Attach the heading each block sits under (used as a fallback citation).
    var section = '';
    blocks.forEach(function (b) {
      if (b.kind === 'heading') section = b.title;
      else b.section = section;
    });
    return blocks;
  }

  function detectType(text, blocks) {
    var t = String(text || '');
    if (/\bbill\b/i.test(t) && (/\btotal\b/i.test(t) || /\bpay\b/i.test(t) || /\bcharges?\b/i.test(t))) return 'bill';
    if (/\bclause\s+\d/i.test(t) || /\bthis (?:agreement|contract)\b/i.test(t)) return 'contract';
    if (/\brouter\b/i.test(t) || /\binsert\b/i.test(t) || /\bdevice\b/i.test(t)) return 'manual';
    return 'notice';
  }

  var TYPE_LABEL = { bill: 'Telecom bill', contract: 'Contract terms', manual: 'Equipment notice', notice: 'Notice' };

  function companyFrom(blocks) {
    for (var i = 0; i < blocks.length; i++) {
      if (blocks[i].kind === 'heading') {
        var h = blocks[i].text;
        var parts = h.split(/\s+[—–]\s+|\s+-\s+|:\s+/);
        var c = smartCase(parts[0].trim());
        if (c.length >= 2) return c;
      }
    }
    return '';
  }

  function titleFrom(blocks) {
    for (var i = 0; i < blocks.length; i++) {
      if (blocks[i].kind === 'heading') return blocks[i].title;
    }
    return '';
  }

  function parseDateISO(str) {
    var m = String(str).match(/(\d{1,2})\s+(January|February|March|April|May|June|July|August|September|October|November|December)\s+(\d{4})/i);
    if (m) return Date.UTC(Number(m[3]), MONTHS[m[2].toLowerCase()], Number(m[1]));
    var m2 = String(str).match(/(January|February|March|April|May|June|July|August|September|October|November|December)\s+(\d{1,2}),?\s+(\d{4})/i);
    if (m2) return Date.UTC(Number(m2[3]), MONTHS[m2[1].toLowerCase()], Number(m2[2]));
    return null;
  }

  var ACTION_MODAL = /\b(you (?:must|need to|should|can|could|may|have to))\b/i;
  var IMPERATIVE_START = /^(pay|call|write|send|return|keep|press|insert|disconnect|do not|don’t|contact|check|bring|visit|go|use|take|tell|ask|give|put|plug|switch|stay|make)\b/i;
  var CONTACT_ACTION = /\b(call|write to|contact)\s+(?:\d|[\w.+-]+@)/i;
  var DUE_RE = /\b(?:is due|are due|due by|pay by|payable)\b/i;
  var IF_STEP_RE = /^(if|when)\b/i;

  function isAction(t) {
    if (ACTION_MODAL.test(t)) return true;
    if (IMPERATIVE_START.test(t)) return true;
    if (CONTACT_ACTION.test(t)) return true;
    if (DUE_RE.test(t)) return true;
    if (IF_STEP_RE.test(t) && /\b(press|insert|disconnect|return|keep|call|write|pay|do not)\b/i.test(t)) return true;
    return false;
  }

  function classifyAction(t) {
    if (/^do not\b|^don’t\b|^never\b/i.test(t)) return 'warning';
    if (/\breturn\b/i.test(t)) return 'return';
    if (/\b(end|cancel)\b/i.test(t)) return 'end';
    if (/\b(call|write to|contact)\b/i.test(t) && /(\d|@)/.test(t)) return 'contact';
    if (/\b(pay|paying|payment)\b/i.test(t) || DUE_RE.test(t)) return 'pay';
    if (IMPERATIVE_START.test(t) || IF_STEP_RE.test(t)) return 'do';
    return 'check';
  }

  var ACTION_LABEL = { pay: 'Pay', return: 'Return', end: 'End or cancel', contact: 'Contact', do: 'Do this', warning: 'Do not', check: 'Check' };

  function deadlineOf(t) {
    var m = t.match(DATE_RE);
    var val = null, iso = null;
    if (m) { val = m[0]; iso = parseDateISO(val); }
    if (val) {
      var idx = t.indexOf(val);
      var before = t.slice(Math.max(0, idx - 14), idx);
      var pm = before.match(/\b(by|before|until|from|after|after the|on)\s*$/i);
      return { when: (pm ? pm[1].toLowerCase() + ' ' : '') + val, value: val, iso: iso };
    }
    var dm = t.match(DUR_RE);
    if (dm) {
      var d = dm[0];
      var idx2 = t.indexOf(d);
      var before2 = t.slice(Math.max(0, idx2 - 14), idx2);
      var pm2 = before2.match(/\b(within|after|for|of|every)\s*$/i);
      return { when: (pm2 ? pm2[1].toLowerCase() + ' ' : '') + d, value: d, iso: null };
    }
    return { when: '', value: '', iso: null };
  }

  /** Find the plain-talk sentences that ask something of the reader. */
  function buildChecklist(blocks, total) {
    var items = [];
    var order = 0;
    blocks.forEach(function (b, bi) {
      if (b.kind === 'heading' || b.kind === 'meta') return;
      if (!b.plainSentences || !b.plainSentences.length) return;
      b.plainSentences.forEach(function (t) {
        if (!t || !isAction(t)) return;
        var dl = deadlineOf(t);
        var money = (t.match(/[€£$]\s?\d+(?:[.,]\d+)*/g) || []);
        var kind = classifyAction(t);
        if (kind === 'pay' && !money.length && total) money = [total];
        items.push({
          blockIndex: bi,
          label: b.label || '',
          section: b.section || '',
          text: t,
          kind: kind,
          kindLabel: ACTION_LABEL[kind] || 'Check',
          when: dl.when,
          whenISO: dl.iso,
          amounts: money,
          order: order++,
          required: /must|need to|do not|don’t|have to|is due|due by|required/i.test(t)
        });
      });
    });
    // Items with a real calendar date come first (earliest first); the rest keep document order.
    var dated = items.filter(function (i) { return i.whenISO !== null; }).sort(function (a, b) { return a.whenISO - b.whenISO || a.order - b.order; });
    var undated = items.filter(function (i) { return i.whenISO === null; });
    return dated.concat(undated);
  }

  function collectKeyFacts(text) {
    var f = CC.facts.extract(text);
    var phones = (text.match(/\b1\d{3}\b|\b0\d{1,3}[\s-]?\d{3,4}[\s-]?\d{3,4}\b/g) || []);
    var emails = (text.match(/[\w.+-]+@[\w.-]+\.\w+/g) || []);
    var refs = (text.match(/\b(?:account|reference|invoice|bill)\b[^\n]{0,20}?\b(?:\d{3,}|[A-Z]{2}-[\d-]+)\b/gi) || []);
    var tm = text.match(/\btotal[^:\n]{0,30}:\s*([€£$]\s?\d+(?:[.,]\d+)*)/i);
    return {
      dates: f.dates,
      money: f.money,
      durations: f.durations,
      data: f.data,
      percent: f.percent,
      numbers: f.tokens.filter(function (t) { return t.type === 'number'; }).map(function (t) { return t.raw; }).filter(function (v, i, a) { return a.indexOf(v) === i; }),
      phones: phones.filter(function (v, i, a) { return a.indexOf(v) === i; }),
      emails: emails.filter(function (v, i, a) { return a.indexOf(v) === i; }),
      refs: refs.filter(function (v, i, a) { return a.indexOf(v) === i; }),
      total: tm ? tm[1].replace(/\s+/g, ' ') : ''
    };
  }

  function spokenSummary(result) {
    var parts = [];
    if (result.title) parts.push(result.title + '.');
    var kf = result.keyFacts;
    if (kf.dates.length) parts.push('Important dates: ' + kf.dates.join(', ') + '.');
    if (kf.money.length) parts.push('Amounts: ' + kf.money.join(', ') + '.');
    if (result.checklist.length) {
      parts.push('Your next steps.');
      result.checklist.forEach(function (it, i) { parts.push((i + 1) + '. ' + it.text); });
    }
    return parts.join(' ');
  }

  /**
   * analyze(text, opts)
   *   opts.maxWords   (default 20)  longest plain sentence we aim for
   *   opts.aggressive (default false) unsafe splits for the ablation only
   *   opts.injectFault ('drop-money' | 'drop-negation') test hook: breaks the
   *        rewrite on purpose to prove the fact lock catches it
   *   opts.guard  (default true) set false only for the ablation run: show the
   *        rewritten sentence even when the fact lock fails
   */
  function analyze(text, opts) {
    opts = opts || {};
    var maxWords = opts.maxWords || 20;
    var aggressive = !!opts.aggressive;
    var injectFault = opts.injectFault || null;
    var guard = opts.guard !== false;

    var blocks = parseDoc(text);
    var docType = detectType(text, blocks);
    var company = companyFrom(blocks);
    var title = titleFrom(blocks);

    var result = {
      text: String(text),
      docId: hashText(String(text)),
      docType: docType,
      docTypeLabel: TYPE_LABEL[docType],
      company: company,
      title: title || (company ? company + ' notice' : 'Pasted notice'),
      blocks: blocks,
      ruleCount: CC.lexicon.ruleCount
    };

    var sourceSentences = [], plainSentencesAll = [];
    var totTokens = 0, totMissing = [], totExtra = [], negBefore = 0, negAfter = 0, negBad = 0;
    var verbatimCount = 0, contentCount = 0, splits = 0, changeCount = 0;
    var longBefore = 0, longAfter = 0, jargonBefore = 0, jargonAfter = 0;
    var hardAfterWords = {};

    blocks.forEach(function (b) {
      if (b.kind === 'heading') {
        b.plain = b.text;
        b.plainSentences = [b.text];
        b.changes = [];
        b.verbatim = false;
        return;
      }
      if (b.kind === 'meta') {
        b.plain = b.text;
        b.plainSentences = [b.text];
        b.changes = [];
        b.verbatim = false;
        b.hardBefore = CC.lexicon.countJargon(b.text);
        b.hardAfter = b.hardBefore;
        jargonBefore += b.hardBefore; jargonAfter += b.hardAfter;
        return;
      }
      contentCount++;
      var sentences = CC.splitter.splitSentences(b.text);
      var out = [];
      var changes = [];
      var negConsumed = 0;
      sentences.forEach(function (s) {
        var r = CC.lexicon.apply(s);
        negConsumed += r.negConsumed;
        changes = changes.concat(r.changes);
        if (CC.splitter.wordCount(s) > maxWords) longBefore++;
        var sh = CC.splitter.shortenSentence(r.text, maxWords, aggressive);
        splits += sh.splits;
        sh.parts.forEach(function (p) { out.push(CC.splitter.capitalizeFirst(p)); });
      });
      var plain = out.join(' ');

      if (injectFault === 'drop-money') {
        plain = plain.replace(/[€£$]\s?\d+(?:[.,]\d+)*/g, '');
      } else if (injectFault === 'drop-negation') {
        plain = plain.replace(/\b(not|no|never|without|unless|cannot)\b/gi, '');
      }

      var chk = CC.facts.check(b.text, plain, injectFault ? 0 : negConsumed);

      b.verbatim = false;
      b.fallback = null;
      b.guardFailed = !chk.ok;
      if (!chk.ok && guard) {
        // FACT LOCK: never show an unverified rewrite. Keep the original.
        b.verbatim = true;
        b.fallback = (chk.missing.length || chk.extra.length) ? 'fact' : 'negation';
        plain = b.text;
        out = sentences;
        changes = [];
        verbatimCount++;
      }

      b.plain = plain;
      b.plainSentences = out;
      b.changes = changes;
      b.negConsumed = chk.ok ? negConsumed : 0;
      b.facts = { tokens: chk.tokens, missing: chk.missing, extra: chk.extra, types: (chk.facts ? chk.facts.counts : null), negBefore: chk.negBefore, negAfter: chk.negAfter, ok: chk.ok };
      b.hardBefore = CC.lexicon.countJargon(b.text);
      b.hardAfter = CC.lexicon.countJargon(plain);

      totTokens += chk.tokens;
      totMissing = totMissing.concat(chk.missing);
      totExtra = totExtra.concat(chk.extra);
      negBefore += chk.negBefore;
      negAfter += chk.negAfter;
      if (!chk.okNeg) negBad++;
      jargonBefore += b.hardBefore;
      jargonAfter += b.hardAfter;
      changeCount += changes.length;

      out.forEach(function (p) {
        plainSentencesAll.push(p);
        if (CC.splitter.wordCount(p) > maxWords) longAfter++;
        var jm = p.match(new RegExp('\\b(' + CC.lexicon.jargon.join('|') + ')\\b', 'gi'));
        if (jm) jm.forEach(function (w) { hardAfterWords[w.toLowerCase()] = (hardAfterWords[w.toLowerCase()] || 0) + 1; });
      });
      sourceSentences = sourceSentences.concat(sentences);
    });

    // Readability before / after on the running text of content blocks only.
    var srcRunning = [], outRunning = [];
    blocks.forEach(function (b) {
      if (b.kind === 'heading' || b.kind === 'meta') return;
      srcRunning.push(b.text);
      outRunning.push(b.plain);
    });
    var metricBefore = CC.readability.analyze(srcRunning.join(' '));
    var metricAfter = CC.readability.analyze(outRunning.join(' '));

    result.contentBlocks = blocks.filter(function (b) { return b.kind !== 'heading' && b.kind !== 'meta'; }).length;
    result.plainSentenceList = plainSentencesAll;
    result.metrics = {
      before: metricBefore,
      after: metricAfter,
      longBefore: longBefore,
      longAfter: longAfter,
      splits: splits,
      changeCount: changeCount,
      jargonBefore: jargonBefore,
      jargonAfter: jargonAfter,
      hardAfterWords: hardAfterWords
    };
    var docFactCount = CC.facts.extract(text).tokens.length;
    result.factsSummary = {
      total: docFactCount,
      rewritten: totTokens,
      missing: totMissing,
      extra: totExtra,
      kept: docFactCount - totMissing.length,
      negBefore: negBefore,
      negAfter: negAfter,
      negBad: negBad,
      negOk: totMissing.length === 0 && totExtra.length === 0 && negBad === 0,
      verbatimCount: verbatimCount,
      blockCount: contentCount
    };
    result.keyFacts = collectKeyFacts(text);
    result.glossary = CC.lexicon.findGlossary(text);
    result.checklist = buildChecklist(blocks, result.keyFacts.total);
    result.spoken = spokenSummary(result);
    result.messages = (CC.messages && CC.messages.build) ? CC.messages.build(result) : { drafts: [] };
    return result;
  }

  CC.engine = {
    parseDoc: parseDoc,
    analyze: analyze,
    detectType: detectType,
    parseDateISO: parseDateISO,
    escapeHtml: escapeHtml,
    hashText: hashText,
    deadlineOf: deadlineOf,
    isAction: isAction,
    spokenSummary: spokenSummary
  };
})(typeof window !== 'undefined' ? window : globalThis);
