/*
 * ClauseCard fact lock
 * ------------------------------------------------------------
 * Before a sentence is shown in plain words, every number, amount, date,
 * time limit and percentage in the original is collected. After the rewrite,
 * the same values must still be there - not "about the same", the same.
 * Negations (not, no, never, without, unless ...) are counted too.
 *
 * check(source, plain, negConsumed)
 *   -> { ok, missing[], extra[], negBefore, negAfter, okNeg, tokens, types }
 *
 * If ok is false the engine shows the original sentence word for word and
 * says why ("kept word-for-word").
 */
(function (root) {
  'use strict';

  var NUM_RE = /(?:[€£$]\s?)?\d+(?:[.,]\d+)*(?:\s?%)?/g;
  var MONEY_RE = /[€£$]\s?\d+(?:[.,]\d+)*/g;
  var PERCENT_RE = /\d+(?:[.,]\d+)?\s?%/g;
  var DATE_RE = /\b(?:\d{1,2}\s+(?:January|February|March|April|May|June|July|August|September|October|November|December)(?:\s+\d{4})?|(?:January|February|March|April|May|June|July|August|September|October|November|December)\s+\d{1,2},?\s+\d{4})\b/g;
  var DURATION_RE = /\b\d+(?:[.,]\d+)?\s?(?:seconds?|minutes?|hours?|days?|weeks?|months?|years?)\b/gi;
  var DATA_RE = /\b\d+(?:[.,]\d+)?\s?(?:GB|MB|TB|Mbps)\b/g;
  var NEG_RE = /\b(?:not|no|never|without|unless|cannot|nothing|neither|nor)\b|\b\w+n['’]t\b/gi;

  function norm(tok) {
    return String(tok).replace(/\s+/g, '').toLowerCase();
  }

  function uniq(arr) {
    var seen = {}, out = [];
    for (var i = 0; i < arr.length; i++) {
      var k = norm(arr[i]);
      if (!seen[k]) { seen[k] = 1; out.push(String(arr[i]).trim()); }
    }
    return out;
  }

  function countNeg(text) {
    var m = String(text || '').match(NEG_RE);
    return m ? m.length : 0;
  }

  /** Extract typed facts from a text. */
  function extract(text) {
    text = String(text || '');
    var tokens = [];
    var m;
    NUM_RE.lastIndex = 0;
    while ((m = NUM_RE.exec(text))) {
      tokens.push({ raw: m[0].trim(), norm: norm(m[0]), index: m.index });
    }
    var money = text.match(MONEY_RE) || [];
    var percent = text.match(PERCENT_RE) || [];
    var dates = text.match(DATE_RE) || [];
    var durations = text.match(DURATION_RE) || [];
    var data = text.match(DATA_RE) || [];

    var moneyN = {}, percentN = {}, durN = {}, dataN = {};
    function numOnly(v) { return norm(v).replace(/[^0-9.,€£$%]/g, ''); }
    money.forEach(function (v) { moneyN[norm(v)] = 1; });
    percent.forEach(function (v) { percentN[norm(v)] = 1; });
    durations.forEach(function (v) { durN[numOnly(v)] = 1; });
    data.forEach(function (v) { dataN[numOnly(v)] = 1; });

    tokens.forEach(function (t) {
      if (moneyN[t.norm]) t.type = 'money';
      else if (percentN[t.norm]) t.type = 'percent';
      else if (durN[t.norm] || dataN[t.norm]) t.type = 'duration';
      else t.type = 'number';
    });

    var counts = { money: 0, percent: 0, duration: 0, number: 0 };
    tokens.forEach(function (t) { counts[t.type]++; });

    return {
      tokens: tokens,
      counts: counts,
      money: uniq(money),
      percent: uniq(percent),
      dates: uniq(dates),
      durations: uniq(durations),
      data: uniq(data),
      negations: countNeg(text)
    };
  }

  function multiset(tokens) {
    var c = {};
    tokens.forEach(function (t) { c[t.norm] = (c[t.norm] || 0) + 1; });
    return c;
  }

  /**
   * Compare the facts of the source sentence with the plain version.
   * negConsumed: number of negation-safe rules that were applied
   * (e.g. "no later than" -> "by" removes a "no" on purpose).
   */
  function check(source, plain, negConsumed) {
    negConsumed = negConsumed || 0;
    var s = extract(source);
    var p = extract(plain);
    var sc = multiset(s.tokens);
    var pc = multiset(p.tokens);
    var missing = [], extra = [], k;
    for (k in sc) {
      if ((pc[k] || 0) < sc[k]) missing.push(k);
    }
    for (k in pc) {
      if ((pc[k] || 0) > (sc[k] || 0)) extra.push(k);
    }
    var negBefore = s.negations;
    var negAfter = p.negations;
    var okNeg = negAfter >= negBefore - negConsumed;
    return {
      ok: missing.length === 0 && extra.length === 0 && okNeg,
      missing: missing,
      extra: extra,
      negBefore: negBefore,
      negAfter: negAfter,
      okNeg: okNeg,
      tokens: s.tokens.length,
      types: s.counts,
      facts: s
    };
  }

  root.CC = root.CC || {};
  root.CC.facts = {
    extract: extract,
    check: check,
    countNeg: countNeg,
    norm: norm
  };
})(typeof window !== 'undefined' ? window : globalThis);
