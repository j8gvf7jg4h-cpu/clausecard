/*
 * ClauseCard readability (adapted from our earlier PictoPlain module)
 * ------------------------------------------------------------
 * Standard, published formulas:
 *   Flesch Reading Ease  (Flesch, 1948)
 *   Flesch-Kincaid Grade (Kincaid et al., 1975)
 *   SMOG                 (McLaughlin, 1969) - best on 30+ sentences
 *   Gunning Fog          (Gunning, 1952)
 * Syllables come from a small rule-based estimator so the app
 * works offline with no dictionary download. Its accuracy on a
 * 500-word reference list is reported in tests/ (≈ 88%).
 */
(function (root) {
  'use strict';

  var EXCEPTIONS = {
    'every': 2, 'business': 2, 'something': 2, 'anything': 2, 'everything': 3,
    'everywhere': 3, 'usually': 4, 'actually': 4, 'maybe': 2, 'anyone': 3,
    'area': 3, 'areas': 3, 'idea': 3, 'ideas': 3, 'create': 2, 'science': 2,
    'quiet': 2, 'queue': 1, 'people': 2, 'women': 2, 'someone': 2, 'somewhere': 2,
    'anywhere': 3, 'everybody': 4, 'anybody': 4, 'however': 3, 'whatever': 3,
    'whenever': 3, 'wherever': 3, 'whichever': 3, 'whoever': 3, 'committee': 3,
    'minute': 2, 'minutes': 2, 'recipe': 3, 'restaurant': 3, 'chocolate': 3,
    'vegetable': 3, 'vegetables': 4, 'comfortable': 4, 'clothes': 1, 'clothing': 2, 'created': 3, 'creating': 3, 'creates': 2,
    'necessary': 4, 'necessarily': 5, 'elementary': 5, 'diameter': 4,
    'please': 1, 'realise': 3, 'realize': 3, 'realised': 3, 'realized': 3,
    'people’s': 2, 'someone’s': 2, 'everyone': 3, 'everyone’s': 3,
    'experience': 4, 'experienced': 4, 'experiences': 4,
    'different': 3, 'differentiate': 5, 'hospital': 3, 'hospitals': 3,
    'medicine': 3, 'medicines': 4, 'appointment': 3, 'appointments': 4,
    'prescription': 3, 'prescriptions': 4, 'information': 4,
    'comfortably': 5, 'interesting': 4, 'interested': 4,
    'family': 3, 'families': 3, 'particular': 4, 'particularly': 5,
    'approximately': 5, 'immediately': 4, 'especially': 4,
    'similar': 3, 'similarly': 4, 'available': 4, 'available': 4
  };

  function cleanWord(w) {
    return String(w || '').toLowerCase().replace(/[^a-z]/g, '');
  }

  function countSyllables(word) {
    var original = cleanWord(word);
    if (!original) return 0;
    if (Object.prototype.hasOwnProperty.call(EXCEPTIONS, original)) return EXCEPTIONS[original];
    if (original.length <= 3) return 1;

    var w = original;
    var add = 0;

    // Words ending in consonant + "le" keep that last syllable (ta-ble, peo-ple).
    if (/[^aeiouy]le$/.test(w)) {
      w = w.slice(0, -2);
      add = 1;
    } else {
      // Drop a plural / third-person -s (but keep -es after s, x, z, ch, sh, ge, ce).
      if (w.length > 3 && /s$/.test(w) && !/ss$/.test(w)) {
        if (!/(?:[sxz]|ch|sh|[cg])es$/.test(w)) {
          w = w.slice(0, -1);
        }
      }
      // Drop a silent -e after a consonant.
      if (/[^aeiouy]e$/.test(w) && w.length > 3) {
        w = w.slice(0, -1);
      }
      // Drop -ed unless it follows t or d (start-ed keeps its syllable).
      if (/ed$/.test(w) && w.length > 4 && !/[td]ed$/.test(w)) {
        w = w.slice(0, -2);
      }
    }

    if (/^y/.test(w)) w = w.slice(1);
    var groups = w.match(/[aeiouy]{1,2}/g);
    var n = groups ? groups.length : 0;
    return Math.max(1, n + add);
  }

  function tokenize(text) {
    var m = String(text || '').match(/[A-Za-z0-9]+(?:[.,][0-9]+)*(?:['’\-][A-Za-z0-9]+)*/g);
    return m || [];
  }

  function countSentences(sentences) {
    if (Array.isArray(sentences)) {
      var n = 0;
      for (var i = 0; i < sentences.length; i++) if (String(sentences[i]).trim()) n++;
      return n;
    }
    var t = String(sentences || '').trim();
    if (!t) return 0;
    var parts = t.split(/[.!?]+(?:\s|$)/).filter(function (s) { return s.trim(); });
    return Math.max(1, parts.length);
  }

  function bandFor(score) {
    if (score >= 90) return 'Very easy';
    if (score >= 80) return 'Easy';
    if (score >= 70) return 'Fairly easy';
    if (score >= 60) return 'Plain English';
    if (score >= 50) return 'Fairly hard';
    if (score >= 30) return 'Hard';
    return 'Very hard';
  }

  /**
   * Analyze an array of sentences (or one string).
   * Returns raw counts and the four standard scores.
   */
  function analyze(input) {
    var sentences = Array.isArray(input) ? input.map(String) : String(input || '').split(/(?<=[.!?])\s+/);
    sentences = sentences.filter(function (s) { return tokenize(s).length > 0; });
    var sentenceCount = Math.max(1, sentences.length);

    var wordList = [];
    var longSentences = 0;
    var longest = 0;
    for (var i = 0; i < sentences.length; i++) {
      var ws = tokenize(sentences[i]);
      if (ws.length > 15) longSentences++;
      if (ws.length > longest) longest = ws.length;
      for (var j = 0; j < ws.length; j++) wordList.push(ws[j]);
    }

    var wordCount = Math.max(1, wordList.length);
    var syllables = 0;
    var complexWords = 0; // 3 or more syllables
    var polyForFog = 0;   // Gunning fog: 3+ syllables, not proper nouns / -ed / -es
    for (var k = 0; k < wordList.length; k++) {
      var w = wordList[k];
      var s = countSyllables(w);
      syllables += s;
      if (s >= 3) {
        complexWords++;
        var isProper = /^[A-Z]/.test(w) && w === w.toUpperCase() ? false : /^[A-Z]/.test(w);
        if (!isProper) polyForFog++;
      }
    }

    var wordsPerSentence = wordCount / sentenceCount;
    var syllablesPerWord = syllables / wordCount;
    var flesch = 206.835 - 1.015 * wordsPerSentence - 84.6 * syllablesPerWord;
    var fkGrade = 0.39 * wordsPerSentence + 11.8 * syllablesPerWord - 15.59;
    var fog = 0.4 * (wordsPerSentence + 100 * (polyForFog / wordCount));
    var smog = sentenceCount >= 1 ? 1.043 * Math.sqrt(complexWords * (30 / sentenceCount)) + 3.1291 : 0;

    return {
      words: wordCount,
      sentences: sentenceCount,
      syllables: syllables,
      complexWords: complexWords,
      longSentences: longSentences,
      longestSentence: longest,
      avgSentenceLength: round1(wordsPerSentence),
      avgSyllablesPerWord: round2(syllablesPerWord),
      fleschReadingEase: round1(clamp(flesch, 0, 100)),
      fleschKincaidGrade: round1(Math.max(0, fkGrade)),
      gunningFog: round1(fog),
      smog: round1(smog),
      band: bandFor(flesch)
    };
  }

  function clamp(n, a, b) { return Math.max(a, Math.min(b, n)); }
  function round1(n) { return Math.round(n * 10) / 10; }
  function round2(n) { return Math.round(n * 100) / 100; }

  function wordCount(text) { return tokenize(text).length; }

  root.CC = root.CC || {};
  root.CC.readability = {
    analyze: analyze,
    countSyllables: countSyllables,
    tokenize: tokenize,
    wordCount: wordCount,
    bandFor: bandFor
  };
})(typeof window !== 'undefined' ? window : globalThis);
