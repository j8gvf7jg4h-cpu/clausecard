/*
 * ClauseCard plain-talk lexicon
 * ------------------------------------------------------------
 * Hand-written, auditable rewrite rules for the language of telecom bills,
 * tariffs, contracts and equipment notices. Every rule is a simple find /
 * replace pair with an optional flag.
 *
 *   neg: true  -> this rule intentionally removes a negative word
 *                 ("no later than" -> "by"). The fact check counts it as
 *                 negation-safe instead of as a lost negation.
 *
 * The lexicon is deliberately small and boring. A rule that cannot be
 * written as a safe find / replace is NOT here; the word is shown in
 * "Word help" or the sentence is left exactly as it was.
 */
(function (root) {
  'use strict';

  // --- multi-word legal / telecom phrases (applied first) -----------------
  var PHRASES = [
    { re: /^in accordance with clause (\d+(?:\.\d+)+),?\s*/i, to: 'Under clause $1, ' },
    { re: /\s*,\s*in accordance with clause (\d+(?:\.\d+)+) of (?:your|this|the) contract\b/gi, to: ' (clause $1)' },
    { re: /\s*,\s*under clause (\d+(?:\.\d+)+) of (?:your|this|the) contract\b/gi, to: ' (clause $1)' },
    { re: /\s*,\s*in accordance with clause (\d+(?:\.\d+)+)\b/gi, to: ' (clause $1)' },
    { re: /\bis calculated as\b/gi, to: 'equals' },
    { re: /\bif payment is not received\b/gi, to: 'if you do not pay' },
    { re: /\bshall be charged\b/gi, to: 'will be charged' },
    { re: /\bamended\b/gi, to: 'changed' },
    { re: /\bin the event that\b/gi, to: 'if' },
    { re: /\bin the event of\b/gi, to: 'if there is' },
    { re: /\bnotwithstanding\b/gi, to: 'despite' },
    { re: /\bsubject to a maximum of\b/gi, to: 'capped at' },
    { re: /\bsubject to a minimum of\b/gi, to: 'at least' },
    { re: /\bsubject to clause\b/gi, to: 'under clause' },
    { re: /\bsubject to\b/gi, to: 'under' },
    { re: /\bpursuant to\b/gi, to: 'under' },
    { re: /\bin accordance with\b/gi, to: 'under' },
    { re: /\bin respect of\b/gi, to: 'about' },
    { re: /\bwith respect to\b/gi, to: 'about' },
    { re: /\bin relation to\b/gi, to: 'about' },
    { re: /\bprior to\b/gi, to: 'before' },
    { re: /\bsubsequent to\b/gi, to: 'after' },
    { re: /\bas soon as reasonably practicable\b/gi, to: 'as soon as possible' },
    { re: /\bfrom time to time\b/gi, to: 'sometimes' },
    { re: /\bin order to\b/gi, to: 'to' },
    { re: /\bfor the purpose of\b/gi, to: 'to' },
    { re: /\bon the basis that\b/gi, to: 'because' },
    { re: /\bin the absence of\b/gi, to: 'without' },
    { re: /\bshall be entitled to\b/gi, to: 'can' },
    { re: /\bis entitled to\b/gi, to: 'can' },
    { re: /\bshall have the right to\b/gi, to: 'can' },
    { re: /\bwe reserve the right to\b/gi, to: 'we may' },
    { re: /\byou are required to\b/gi, to: 'you must' },
    { re: /\bis required to\b/gi, to: 'must' },
    { re: /\bare required to\b/gi, to: 'must' },
    { re: /\bit is necessary to\b/gi, to: 'you need to' },
    { re: /\bin the case of\b/gi, to: 'for' },
    { re: /\bno later than\b/gi, to: 'by', neg: true },
    { re: /\bnot later than\b/gi, to: 'by', neg: true },
    { re: /\bnot less than\b/gi, to: 'at least', neg: true },
    { re: /\bnot more than\b/gi, to: 'at most', neg: true },
    { re: /\bin excess of\b/gi, to: 'more than' },
    { re: /\ba total of\s+/gi, to: '' },
    { re: /\bthe sum of\s+/gi, to: '' },
    { re: /\bwith effect from\b/gi, to: 'from' },
    { re: /\bwith effect as of\b/gi, to: 'from' },
    { re: /\bon a monthly basis\b/gi, to: 'every month' },
    { re: /\bon an annual basis\b/gi, to: 'every year' },
    { re: /\bon a daily basis\b/gi, to: 'every day' },
    { re: /\bper annum\b/gi, to: 'a year' },
    { re: /\bper month\b/gi, to: 'a month' },
    { re: /\bper year\b/gi, to: 'a year' },
    { re: /\bper day\b/gi, to: 'a day' },
    { re: /\bper GB\b/gi, to: 'a GB' },
    { re: /\bper billing cycle\b/gi, to: 'each billing cycle' },
    { re: /\bas set out in\b/gi, to: 'listed in' },
    { re: /\bas a result,?\s*/gi, to: 'so ' },
    { re: /\bis issued\b/gi, to: 'is sent' },
    { re: /\bexceed a maximum of\b/gi, to: 'be more than' },
    { re: /\binclusive of\b/gi, to: 'including' },
    { re: /\bexclusive of\b/gi, to: 'not including' },
    { re: /\bfree of charge\b/gi, to: 'for free' },
    { re: /\bwithout charge\b/gi, to: 'for free', neg: true },
    { re: /\bat no additional cost\b/gi, to: 'for free', neg: true },
    { re: /\bprovided that\b/gi, to: 'if' },
    { re: /\bproviding that\b/gi, to: 'if' },
    { re: /\bwhether or not\b/gi, to: 'even if' },
    { re: /\bfor the avoidance of doubt\b/gi, to: 'to be clear' },
    { re: /\band\/or\b/gi, to: 'or' },
    { re: /\bi\.e\.\s*/gi, to: 'that is ' },
    { re: /\be\.g\.\s*/gi, to: 'for example ' },
    { re: /\bthe date of this agreement\b/gi, to: 'the date of this contract' },
    { re: /\bthis agreement\b/gi, to: 'this contract' },
    { re: /\bthe agreement\b/gi, to: 'the contract' },
    { re: /\bterms and conditions\b/gi, to: 'terms' },
    { re: /\bearly termination fee\b/gi, to: 'early exit fee' },
    { re: /\bearly termination charge\b/gi, to: 'early exit fee' },
    { re: /\btermination takes effect\b/gi, to: 'your contract ends' },
    { re: /\bfollowing the expiry of\b/gi, to: 'after' },
    { re: /\bremains in force for a minimum term of\b/gi, to: 'lasts at least' },
    { re: /\bremain in force for a minimum term of\b/gi, to: 'last at least' },
    { re: /\beither party\b/gi, to: 'either side' },
    { re: /\bboth parties\b/gi, to: 'both sides' },
    { re: /\bthe parties\b/gi, to: 'both sides' },
    { re: /\bwe shall provide\b/gi, to: 'we will give you' },
    { re: /\bwe will provide\b/gi, to: 'we will give you' },
    { re: /\bshall provide\b/gi, to: 'will give' },
    { re: /\bshall automatically renew\b/gi, to: 'will automatically renew' },
    { re: /\bshall apply\b/gi, to: 'will apply' },
    { re: /\bshall be reduced\b/gi, to: 'will slow down' },
    { re: /\bwill be reduced\b/gi, to: 'will slow down' },
    { re: /\byou will be charged\b/gi, to: 'you will pay' },
    { re: /\b(fee|charge|penalty)([^\n]{0,40}?)\bwill be charged\b/gi, to: '$1$2will apply' },
    { re: /\bwill be applied\b/gi, to: 'will apply' },
    { re: /\bif the (router|device|equipment) is not returned\b/gi, to: 'if you do not return the $1' },
    { re: /\ba late payment fee of\b/gi, to: 'a late payment fee of' },
    { re: /\bthe disputed charge\b/gi, to: 'the charge you disagree with' },
    { re: /\bthe remaining monthly charges of the minimum term\b/gi, to: 'the monthly charges left in the minimum term' },
    { re: /\ban increase of\b/gi, to: 'an increase of' }
  ];

  // --- single words -------------------------------------------------------
  var WORDS = [
    { re: /\bshall\b/gi, to: 'must' },
    { re: /\bcommences\b/gi, to: 'starts' },
    { re: /\bcommence\b/gi, to: 'start' },
    { re: /\bcommencement date\b/gi, to: 'start date' },
    { re: /\bcommencement\b/gi, to: 'start' },
    { re: /\bexpiry\b/gi, to: 'end' },
    { re: /\bexpires\b/gi, to: 'ends' },
    { re: /\bexpire\b/gi, to: 'end' },
    { re: /\bterminate\b/gi, to: 'end' },
    { re: /\bterminates\b/gi, to: 'ends' },
    { re: /\bterminated\b/gi, to: 'ended' },
    { re: /\btermination\b/gi, to: 'ending' },
    { re: /\bpurchase\b/gi, to: 'buy' },
    { re: /\bobtain\b/gi, to: 'get' },
    { re: /\bobtained\b/gi, to: 'got' },
    { re: /\butili[sz]e\b/gi, to: 'use' },
    { re: /\butili[sz]ed\b/gi, to: 'used' },
    { re: /\bapproximately\b/gi, to: 'about' },
    { re: /\bassistance\b/gi, to: 'help' },
    { re: /\bassist\b/gi, to: 'help' },
    { re: /\bensure\b/gi, to: 'make sure' },
    { re: /\bensures\b/gi, to: 'makes sure' },
    { re: /\bnotify\b/gi, to: 'tell' },
    { re: /\bnotification\b/gi, to: 'notice' },
    { re: /\binform\b/gi, to: 'tell' },
    { re: /\bindicate\b/gi, to: 'show' },
    { re: /\bindicates\b/gi, to: 'shows' },
    { re: /\binitiate\b/gi, to: 'start' },
    { re: /\bmodify\b/gi, to: 'change' },
    { re: /\bmodification\b/gi, to: 'change' },
    { re: /\bamendment\b/gi, to: 'change' },
    { re: /\bsufficient\b/gi, to: 'enough' },
    { re: /\badequate\b/gi, to: 'enough' },
    { re: /\badditional\b/gi, to: 'extra' },
    { re: /\badditionally\b/gi, to: 'also' },
    { re: /\bfurthermore\b/gi, to: 'also' },
    { re: /\bnevertheless\b/gi, to: 'but' },
    { re: /\btherefore\b/gi, to: 'so' },
    { re: /\bhowever\b/gi, to: 'but' },
    { re: /\bregarding\b/gi, to: 'about' },
    { re: /\bconcerning\b/gi, to: 'about' },
    { re: /\bliability\b/gi, to: 'responsibility' },
    { re: /\bliabilities\b/gi, to: 'responsibilities' },
    { re: /\bliable\b/gi, to: 'responsible' },
    { re: /\bwaive\b/gi, to: 'give up' },
    { re: /\bherein\b/gi, to: 'in this contract' },
    { re: /\bhereof\b/gi, to: 'of this contract' },
    { re: /\bhereunder\b/gi, to: 'under this contract' },
    { re: /\bthereof\b/gi, to: 'of it' },
    { re: /\btherein\b/gi, to: 'in it' },
    { re: /\bwhatsoever\b/gi, to: 'at all' },
    { re: /\bin aggregate\b/gi, to: 'in total' },
    { re: /\bupon\b/gi, to: 'on' },
    { re: /\bsubmit\b/gi, to: 'send' },
    { re: /\bsubmitted\b/gi, to: 'sent' },
    { re: /\bexceeding\b/gi, to: 'over' },
    { re: /\bexceed\b/gi, to: 'be more than' },
    { re: /\breverts to\b/gi, to: 'goes back to' },
    { re: /\bit was supplied with\b/gi, to: 'it came with' },
    { re: /\bis supplied with\b/gi, to: 'comes with' },
    { re: /\bdamp\b/gi, to: 'wet' },
    { re: /\blocation\b/gi, to: 'place' },
    { re: /\binvoice\b/gi, to: 'bill' },
    { re: /\bremittance\b/gi, to: 'payment' },
    { re: /\bremit\b/gi, to: 'pay' },
    { re: /\bwill increase\b/gi, to: 'will go up' },
    { re: /\bshall increase\b/gi, to: 'will go up' },
    { re: /\bwill decrease\b/gi, to: 'will go down' },
    { re: /\bwill fall\b/gi, to: 'will go down' },
    { re: /\bdecrease\b/gi, to: 'go down' }
  ];

  var RULES = PHRASES.concat(WORDS);

  // Words that still mark legal / telecom jargon. Counted before and after.
  var JARGON = ('hereby herein hereof hereunder hereto thereto thereof therein whereas whereby notwithstanding pursuant aforesaid ' +
    'forthwith indemnify indemnity hereinabove hereinafter aforementioned covenant warranty waiver waive remittance ' +
    'termination commencement expiry utilisation utilization aggregate liability liabilities').split(' ');
  var JARGON_RE = new RegExp('\\b(' + JARGON.join('|') + ')\\b', 'gi');

  // Plain-English word help shown under the cards (only for terms found in the doc).
  var GLOSSARY = [
    { term: 'tariff', plain: 'a price list for plans and services' },
    { term: 'tariff sheet', plain: 'the list of prices for your plan' },
    { term: 'VAT', plain: 'tax added to the price' },
    { term: 'minimum term', plain: 'the first period you agreed to stay' },
    { term: 'out-of-bundle', plain: 'data or calls outside your monthly allowance' },
    { term: 'fair use policy', plain: 'rules that can slow your internet if you use a very large amount of data' },
    { term: 'roaming', plain: 'using your phone abroad' },
    { term: 'data bundle', plain: 'the amount of mobile data in your plan each month' },
    { term: 'prorated', plain: 'charged only for the days you used' },
    { term: 'direct debit', plain: 'an automatic payment from your bank account' },
    { term: 'early exit fee', plain: 'the money you pay to end your contract early' },
    { term: 'auto-renewal', plain: 'your contract starts again by itself' },
    { term: 'notice period', plain: 'how long in advance you must tell the operator' },
    { term: 'administrative and network fee', plain: 'a fixed monthly charge on top of your plan price' },
    { term: 'optical indicator', plain: 'the light on the router that shows the fibre signal' },
    { term: 'proof of postage', plain: 'the receipt you get when you send a parcel' },
    { term: 'activation date', plain: 'the day your service starts' },
    { term: 'clause', plain: 'a numbered part of your contract' },
    { term: 'billing cycle', plain: 'the period your bill covers, usually one month' },
    { term: 'add-on', plain: 'an extra service you pay for' },
    { term: 'bill period', plain: 'the dates your bill covers' },
    { term: 'late payment fee', plain: 'an extra charge if you pay after the due date' },
    { term: 'prepaid return bag', plain: 'a return envelope that is already paid for' }
  ];

  function escapeRe(s) { return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); }

  /**
   * Apply all rules to one sentence.
   * Returns { text, changes: [{from,to}], negConsumed }
   */
  function apply(text) {
    var out = String(text || '');
    var changes = [];
    var negConsumed = 0;
    for (var i = 0; i < RULES.length; i++) {
      var rule = RULES[i];
      var re = new RegExp(rule.re.source, rule.re.flags);
      var hit = false;
      out = out.replace(re, function (match) {
        var repl = rule.to;
        if (repl.indexOf('$') !== -1) {
          var args = Array.prototype.slice.call(arguments);
          var groups = args.slice(1, -2);
          repl = repl.replace(/\$(\d)/g, function (m, d) { return groups[Number(d) - 1] || ''; });
        }
        if (match.trim().toLowerCase() !== repl.trim().toLowerCase()) {
          hit = true;
          changes.push({ from: match.trim(), to: repl.trim() });
        }
        return repl;
      });
      if (hit && rule.neg) negConsumed++;
    }
    out = out.replace(/\s{2,}/g, ' ').replace(/\s+([.,;:!?])/g, '$1').trim();
    // tidy: empty captures like "a total of €5" -> "€5"
    out = out.replace(/^\s+/, '');
    return { text: out, changes: changes, negConsumed: negConsumed };
  }

  function countJargon(text) {
    var m = String(text || '').match(JARGON_RE);
    return m ? m.length : 0;
  }

  function findGlossary(text) {
    var low = ' ' + String(text || '').toLowerCase() + ' ';
    var found = [];
    for (var i = 0; i < GLOSSARY.length; i++) {
      var t = GLOSSARY[i].term.toLowerCase();
      var re = new RegExp('(^|[^a-z])' + escapeRe(t) + '([^a-z]|$)');
      if (re.test(low)) found.push(GLOSSARY[i]);
    }
    return found;
  }

  root.CC = root.CC || {};
  root.CC.lexicon = {
    rules: RULES,
    phraseCount: PHRASES.length,
    wordCount: WORDS.length,
    ruleCount: RULES.length,
    jargon: JARGON,
    glossary: GLOSSARY,
    apply: apply,
    countJargon: countJargon,
    findGlossary: findGlossary
  };
})(typeof window !== 'undefined' ? window : globalThis);
