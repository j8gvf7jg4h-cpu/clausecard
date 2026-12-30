/*
 * ClauseCard sentence tools
 * ------------------------------------------------------------
 * 1. splitSentences(): splits a paragraph into sentences while respecting
 *    common abbreviations, decimals, initials and numbered clauses.
 * 2. shortenSentence(): breaks a long sentence into shorter sentences.
 *
 * Safety rule: a split is only allowed when the two pieces still carry the
 * same link (e.g. "but", "so", "because", "This ..."). A leading condition
 * ("If you do not agree to ..., you can ...") or a leading time/purpose
 * clause ("To end this contract, call 1904") is NEVER split from its main
 * clause in the shipped engine. Those split kinds exist only for the
 * "aggressive" ablation run in tests (see PROJECT_BRIEF_AND_BENCHMARK.md).
 */
(function (root) {
  'use strict';

  var ABBREV = {};
  ('mr mrs ms dr prof st mt ft jr sr inc ltd co corp dept est approx tel ext vs etc eg ie no nos fig figs vol pp ed eds ave blvd rd apt ste ' +
   'jan feb mar apr jun jul aug sep sept oct nov dec mon tue tues wed thu thur thurs fri sat sun ' +
   'u.s u.k u.n e.u am pm').split(/\s+/).forEach(function (a) { ABBREV[a] = true; });

  // Words that can start an independent clause after ", and".
  var SUBJECT_START = /^(no|i|i’m|i'm|you|you’re|you're|he|she|it|it’s|it's|we|we’re|we're|they|they’re|they're|this|that|these|those|there|here|your|our|my|his|her|their|its|the|a|an|please|contact|call|telephone|email|visit|send|keep|check|pay|tell|ask|use|take|give|write|do|don’t|don't|let|remember|note|see|find|read|sign|return|complete|follow|allow|ensure|book|cancel)\b/i;

  // A sentence that begins with one of these is a dependent clause; it must
  // stay attached to what follows (unless the split adds a linking phrase).
  var SUBORDINATE_START = /^(if|when|whenever|unless|although|though|while|whereas|because|since|once|after|before|until|till|as|to|in order to|for|with|without|under|according to|on|at|by|during|following|depending on|where|whether|given that|provided that)\b/i;

  var MODAL = /^(will|can|could|must|should|would|may|might)\b/i;

  var WHICH_VERBS = /^(?:means|represents|is|are|was|were|includes|include|will|can|could|may|might|would|should|has|have|allows|allow|requires|require|makes|make|covers|cover|applies|apply|costs|cost|takes|take|comes|come|gives|give|provides|provide|helps|help|lets|let|starts|starts|ends|ends)\b/i;

  function wordCount(s) {
    var m = String(s || '').match(/[A-Za-z0-9]+(?:[.,][0-9]+)*(?:['’\-][A-Za-z0-9]+)*/g);
    return m ? m.length : 0;
  }

  function capitalizeFirst(s) {
    var t = String(s || '').replace(/^\s+/, '');
    if (!t) return t;
    return t.replace(/^(\s*["“'‘([\]]*)([a-z])/, function (m, pre, ch) {
      return pre + ch.toUpperCase();
    });
  }

  function endWithStop(s) {
    var t = String(s || '').trim();
    if (!t) return t;
    t = t.replace(/[,;:\-–—\s]+$/, '');
    if (!/[.!?][”’'")\]]*$/.test(t)) t += '.';
    return t;
  }

  function splitSentences(text) {
    text = String(text == null ? '' : text).replace(/\s+/g, ' ').trim();
    if (!text) return [];
    var out = [];
    var start = 0;
    for (var i = 0; i < text.length; i++) {
      var ch = text[i];
      if (ch !== '.' && ch !== '!' && ch !== '?') continue;
      var j = i;
      while (j + 1 < text.length && /[.!?…]/.test(text[j + 1])) j++;
      var end = j + 1;
      while (end < text.length && /["”’')\]]/.test(text[end])) end++;
      var after = text[end];
      var isBoundary = end >= text.length || /\s/.test(after || '');
      if (!isBoundary) {
        if (ch === '.') continue; // 3.5 or example.com
      }
      if (ch === '.') {
        var before = text.slice(start, end).trim();
        var m = before.match(/([A-Za-z0-9.]+)["”’')\]]*$/);
        var tok = m ? m[1] : '';
        var lower = tok.toLowerCase().replace(/\.+$/g, '').replace(/^\.+/g, '');
        if (ABBREV[lower]) continue;
        if (/^[A-Za-z]\.(?:[A-Za-z]\.)+$/.test(tok)) continue; // U.S.
        if (/^[A-Za-z]$/.test(lower) && end < text.length) continue; // initial: J. Smith
        if (/^\d+$/.test(tok) && /\d$/.test(tok)) continue; // numbered list "1."
      }
      var sent = text.slice(start, end).trim();
      if (sent) out.push(sent);
      start = end;
      while (start < text.length && /\s/.test(text[start])) start++;
      i = start - 1;
    }
    var rest = text.slice(start).trim();
    if (rest) out.push(rest);

    // Semicolons are a safe, unambiguous sentence boundary.
    var finalOut = [];
    out.forEach(function (s) {
      var parts = s.split(/\s*;\s*/).filter(function (p) { return p.trim(); });
      parts.forEach(function (p, idx) {
        p = p.trim();
        if (idx < parts.length - 1) p = endWithStop(p);
        finalOut.push(p);
      });
    });
    return finalOut;
  }

  function subjectFor(left) {
    if (/^you\b/i.test(left)) return 'You';
    if (/^we\b/i.test(left)) return 'We';
    if (/^(your|their|his|her|our|the|this|that|these|those|a|an|any|some|all|every|my)\b/i.test(left)) return 'They';
    if (/^(i|he|she|it)\b/i.test(left)) return left.match(/^\S+/)[0];
    return 'It';
  }

  function addCandidates(text, list, aggressive) {
    var m, left, right, lw, rw, cand;

    // Dashes (strong boundary)
    var dashRe = /\s+[—–]\s+/g;
    while ((m = dashRe.exec(text))) {
      left = text.slice(0, m.index).trim();
      right = text.slice(m.index + m[0].length).trim();
      if (wordCount(left) >= 2 && wordCount(right) >= 2) {
        list.push({ left: left, right: capitalizeFirst(right), prio: 1, kind: 'dash' });
      }
    }

    // ", which <verb>" -> "This <verb>"
    var whichRe = /,\s+which\s+/gi;
    while ((m = whichRe.exec(text))) {
      left = text.slice(0, m.index).trim();
      right = text.slice(m.index + m[0].length).trim();
      if (WHICH_VERBS.test(right) && wordCount(left) >= 3 && wordCount(right) >= 2 && right.indexOf(',') === -1) {
        list.push({ left: left, right: 'This ' + right, prio: 1, kind: 'which' });
      }
    }

    // ", including ..." -> "This includes ..."
    var inclRe = /,\s+including\s+/gi;
    while ((m = inclRe.exec(text))) {
      left = text.slice(0, m.index).trim();
      right = text.slice(m.index + m[0].length).trim();
      if (wordCount(left) >= 4 && wordCount(right) >= 3 && !/,\s*(?:in|with|at|on|for|to|from|by|under|after|before|during|without)\b/i.test(right)) {
        list.push({ left: left, right: 'This includes ' + right, prio: 3, kind: 'including' });
      }
    }

    // "but", "so", "however", "because", "unless"
    var conjRe = /\s+(but|so|yet|however|because|unless)\s+/gi;
    while ((m = conjRe.exec(text))) {
      var conn = m[1].toLowerCase();
      left = text.slice(0, m.index).trim();
      right = text.slice(m.index + m[0].length).trim();
      lw = wordCount(left); rw = wordCount(right);
      if (lw < 3 || rw < 3) continue;
      if (conn === 'because' && /^of\b/i.test(right)) continue;
      if (conn === 'so' && (/^(that|as)\b/i.test(right) || /\b(if|or|even|and)$/i.test(left))) continue;
      if (conn === 'however') {
        right = right.replace(/^,\s*/, '');
        list.push({ left: left, right: 'But ' + right, prio: 1, kind: 'however' });
      } else if (conn === 'unless') {
        list.push({ left: left, right: 'But not if ' + right, prio: 2, kind: 'unless' });
      } else if (conn === 'because') {
        list.push({ left: left, right: 'This is because ' + right, prio: 1, kind: 'because' });
      } else if (conn === 'but' || conn === 'so' || conn === 'yet') {
        list.push({ left: left, right: capitalizeFirst(conn) + ' ' + right, prio: 1, kind: conn });
      }
    }

    // ", and ..." : only when the right side can stand alone
    var andRe = /,\s+and\s+/gi;
    while ((m = andRe.exec(text))) {
      left = text.slice(0, m.index).trim();
      right = text.slice(m.index + m[0].length).trim();
      lw = wordCount(left); rw = wordCount(right);
      if (lw < 3 || rw < 3) continue;
      if (/^(?:between|both|either|neither|not only|as well)\b[^,]{0,40}$/i.test(left)) continue;
      if (SUBJECT_START.test(right)) {
        list.push({ left: left, right: capitalizeFirst(right), prio: 1, kind: 'and' });
      } else if (MODAL.test(right) && subjectFor(left) !== 'It') {
        list.push({ left: left, right: subjectFor(left) + ' ' + right, prio: 2, kind: 'and-modal' });
      }
    }

    // Comma boundary: only when the left part is a full clause (not a leading
    // condition / time / purpose phrase) and the right side starts a clause.
    var commaRe = /,\s+/g;
    while ((m = commaRe.exec(text))) {
      left = text.slice(0, m.index).trim();
      right = text.slice(m.index + m[0].length).trim();
      lw = wordCount(left); rw = wordCount(right);
      if (lw < 4 || rw < 3) continue;
      if (/^(and|but|so|or|yet|which|who|that|where|whose|whom|including)\b/i.test(right)) continue;
      var leftIsDependent = SUBORDINATE_START.test(left);
      if (leftIsDependent && !aggressive) continue;
      if (leftIsDependent && aggressive) {
        // The aggressive ablation deliberately produces orphan fragments here.
        list.push({ left: left, right: capitalizeFirst(right), prio: 4, kind: 'orphan-comma' });
        continue;
      }
      if (SUBJECT_START.test(right)) {
        list.push({ left: left, right: capitalizeFirst(right), prio: 3, kind: 'comma' });
      }
    }

    if (aggressive) {
      // " if ..." split (unsafe: detaches a condition from its result)
      var ifRe = /\s+(if|when|whenever|after|before|until|since|while|although|though|whereas)\s+/gi;
      while ((m = ifRe.exec(text))) {
        left = text.slice(0, m.index).trim();
        right = text.slice(m.index + m[0].length).trim();
        lw = wordCount(left); rw = wordCount(right);
        if (lw < 4 || rw < 3) continue;
        list.push({ left: left, right: capitalizeFirst(m[1].toLowerCase()) + ' ' + right, prio: 6, kind: 'orphan-sub' });
      }
      // purpose " to <verb>" (unsafe: produces a fragment)
      var toRe = /\s+to\s+(?=(?:end|start|cancel|pay|get|see|make|keep|avoid|return|send|call|write|contact|request|change|check|use|find|help|give|take|book|order|carry)\b)/gi;
      while ((m = toRe.exec(text))) {
        left = text.slice(0, m.index).trim();
        right = text.slice(m.index + m[0].length).trim();
        lw = wordCount(left); rw = wordCount(right);
        if (lw < 5 || rw < 3) continue;
        list.push({ left: left, right: 'To ' + right, prio: 7, kind: 'orphan-to' });
      }
    }
  }

  function bestSplit(text, aggressive) {
    var list = [];
    addCandidates(text, list, aggressive);
    if (!list.length) return null;
    var total = wordCount(text);
    var best = null, bestScore = Infinity;
    for (var i = 0; i < list.length; i++) {
      var c = list[i];
      var lw = wordCount(c.left), rw = wordCount(c.right);
      if (lw < 2 || rw < 2) continue;
      if (lw >= total || rw >= total) continue;
      var score = c.prio * 1000 + Math.abs(lw - rw);
      if (score < bestScore) { bestScore = score; best = c; }
    }
    if (!best) return null;
    return [endWithStop(capitalizeFirst(best.left)), endWithStop(best.right)];
  }

  /**
   * shortenSentence(sentence, maxWords, aggressive)
   * Returns { parts: [...], splits: n }.
   */
  function shortenSentence(sentence, maxWords, aggressive) {
    maxWords = maxWords || 20;
    var out = [];
    var splits = 0;

    function recurse(text, depth) {
      text = String(text || '').trim();
      if (!text) return;
      if (wordCount(text) <= maxWords || depth > 10) { out.push(text); return; }
      var pair = bestSplit(text, aggressive);
      if (!pair) { out.push(text); return; }
      splits++;
      recurse(pair[0], depth + 1);
      recurse(pair[1], depth + 1);
    }

    recurse(sentence, 0);
    return { parts: out, splits: splits };
  }

  /** Counts fragments left behind by an unsafe split: a "sentence" that starts
   *  with a subordinator and has no main-clause comma. Used by the ablation. */
  function countOrphanFragments(sentences) {
    var n = 0;
    (sentences || []).forEach(function (s) {
      var t = String(s || '').trim();
      if (SUBORDINATE_START.test(t) && t.indexOf(',') === -1 && t.indexOf(' ') > 0) n++;
    });
    return n;
  }

  root.CC = root.CC || {};
  root.CC.splitter = {
    splitSentences: splitSentences,
    shortenSentence: shortenSentence,
    wordCount: wordCount,
    capitalizeFirst: capitalizeFirst,
    endWithStop: endWithStop,
    countOrphanFragments: countOrphanFragments
  };
})(typeof window !== 'undefined' ? window : globalThis);
