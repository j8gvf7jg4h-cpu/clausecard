/*
 * ClauseCard app (browser UI)
 * ------------------------------------------------------------
 * No framework, no build step, no network calls.
 * Every piece of user text is written with textContent, never innerHTML.
 */
(function () {
  'use strict';
  var CC = window.CC;
  var MAX_WORDS = 20;
  var SIZES = [100, 115, 130, 150, 175, 200];
  var PREFS_KEY = 'cc:prefs';
  var CHK_KEY = 'cc:chk:';

  var state = {
    sampleId: 'bill',
    result: null,
    stepMode: false,
    stepIndex: 0,
    checks: [],
    prefs: { sizeIdx: 0, contrast: false, spacing: false, step: false }
  };

  // ---------- tiny DOM helper ----------
  function $(id) { return document.getElementById(id); }

  function h(tag, props) {
    var node = document.createElement(tag);
    if (props) {
      Object.keys(props).forEach(function (k) {
        var v = props[k];
        if (v === null || v === undefined || v === false) return;
        if (k === 'class') node.className = v;
        else if (k === 'text') node.textContent = v;
        else if (k.slice(0, 2) === 'on' && typeof v === 'function') node.addEventListener(k.slice(2).toLowerCase(), v);
        else if (k === 'hidden') node.hidden = !!v;
        else if (k === 'checked') node.checked = !!v;
        else if (k === 'disabled') node.disabled = !!v;
        else node.setAttribute(k, v === true ? '' : String(v));
      });
    }
    for (var i = 2; i < arguments.length; i++) append(node, arguments[i]);
    return node;
  }

  function append(node, child) {
    if (child === null || child === undefined || child === false) return;
    if (Array.isArray(child)) { child.forEach(function (c) { append(node, c); }); return; }
    if (typeof child === 'string' || typeof child === 'number') { node.appendChild(document.createTextNode(String(child))); return; }
    node.appendChild(child);
  }

  function clear(node) { while (node.firstChild) node.removeChild(node.firstChild); }

  function fmt(n) { return (Math.round(n * 10) / 10).toFixed(1); }

  // ---------- storage (all on this device only) ----------
  function readJSON(key, fallback) {
    try {
      var raw = window.localStorage.getItem(key);
      return raw ? JSON.parse(raw) : fallback;
    } catch (e) { return fallback; }
  }
  function writeJSON(key, value) {
    try { window.localStorage.setItem(key, JSON.stringify(value)); } catch (e) { /* storage may be off */ }
  }
  function loadPrefs() {
    var p = readJSON(PREFS_KEY, null);
    if (p && typeof p === 'object') {
      state.prefs.sizeIdx = Math.max(0, Math.min(SIZES.length - 1, Number(p.sizeIdx) || 0));
      state.prefs.contrast = !!p.contrast;
      state.prefs.spacing = !!p.spacing;
      state.prefs.step = !!p.step;
    }
  }
  function savePrefs() { writeJSON(PREFS_KEY, state.prefs); }
  function loadChecks(docId) { return readJSON(CHK_KEY + docId, []); }
  function saveChecks() { if (state.result) writeJSON(CHK_KEY + state.result.docId, state.checks); }

  function setStatus(msg) { $('status').textContent = msg || ''; }

  // ---------- preferences -> html ----------
  function applyPrefs() {
    var root = document.documentElement;
    root.setAttribute('data-size', String(state.prefs.sizeIdx));
    root.classList.toggle('hc', state.prefs.contrast);
    root.classList.toggle('spacing', state.prefs.spacing);
    $('text-size-out').textContent = SIZES[state.prefs.sizeIdx] + '%';
    $('toggle-contrast').setAttribute('aria-pressed', String(state.prefs.contrast));
    $('toggle-spacing').setAttribute('aria-pressed', String(state.prefs.spacing));
    $('toggle-step').setAttribute('aria-pressed', String(state.stepMode));
    $('text-smaller').disabled = state.prefs.sizeIdx === 0;
    $('text-larger').disabled = state.prefs.sizeIdx === SIZES.length - 1;
  }

  // ---------- render: result ----------
  function render(result) {
    var out = $('results');
    clear(out);

    out.appendChild(h('header', { class: 'result-head' },
      h('p', { class: 'eyebrow', text: result.docTypeLabel + ' · ' + (result.sampleId ? 'synthetic sample' : 'your text') }),
      h('h2', { class: 'result-title', id: 'result-title', text: result.title }),
      h('p', { class: 'lede', text: 'In plain words, with every fact checked against the original. Reading grade ' + fmt(result.metrics.before.fleschKincaidGrade) + ' → ' + fmt(result.metrics.after.fleschKincaidGrade) + ' · rewritten on this device in ' + (result.elapsedMs ? fmt(result.elapsedMs) : '0') + ' ms.' })
    ));

    var grid = h('div', { class: 'summary-grid' });
    grid.appendChild(renderMeaningCard(result));
    grid.appendChild(renderReadingCard(result));
    grid.appendChild(renderKeyFactsCard(result));
    out.appendChild(grid);

    out.appendChild(renderCardsSection(result));
    out.appendChild(renderChecklistSection(result));
    renderDrafts(out, result);
    var gl = renderGlossary(result);
    if (gl) out.appendChild(gl);

    out.appendChild(h('footer', { class: 'site-footer no-print' },
      h('p', null, h('strong', { text: 'What ClauseCard is not. ' }), 'It is not legal advice and it does not replace your bill or contract. It rewrites only the words it was taught to rewrite, checks every number and negative word, and shows the original one tap away.')
    ));

    applyStep();
  }

  function renderMeaningCard(r) {
    var fs = r.factsSummary;
    var li = [];
    li.push(h('li', null, h('span', { class: 'tick', 'aria-hidden': 'true', text: fs.missing.length ? '!' : '✓' }),
      h('span', null, h('span', { class: 'ok-text', text: fs.kept + ' of ' + fs.total + ' ' }), 'numbers, amounts, dates, time limits and percentages kept as they are')));
    li.push(h('li', null, h('span', { class: 'tick', 'aria-hidden': 'true', text: fs.negOk ? '✓' : '!' }),
      h('span', null, h('span', { class: 'ok-text', text: fs.negOk ? 'All ' : 'Some ' }), 'negative words kept — or replaced only by a rule that means the same (e.g. “no later than” → “by”)')));
    li.push(h('li', null, h('span', { class: 'tick', 'aria-hidden': 'true', text: '✓' }),
      h('span', null, h('span', { class: 'ok-text', text: (fs.blockCount - fs.verbatimCount) + ' of ' + fs.blockCount + ' ' }), fs.verbatimCount ? 'lines rewritten; ' + fs.verbatimCount + ' kept word for word' : 'lines rewritten cleanly (none needed to fall back to the original)')));
    li.push(h('li', null, h('span', { class: 'tick', 'aria-hidden': 'true', text: '✓' }),
      h('span', null, h('span', { class: 'ok-text', text: r.blocks.filter(function (b) { return b.kind !== 'heading' && b.kind !== 'meta'; }).length + ' cards: ' }), 'every card has an “Original wording” line to compare')));

    var card = h('section', { class: 'card', 'aria-labelledby': 'meaning-h' },
      h('h3', { id: 'meaning-h' }, h('span', { 'aria-hidden': 'true', text: '✓' }), ' Meaning check (fact lock)'),
      h('p', { class: 'meaning-big', text: fs.kept + ' of ' + fs.total + ' facts kept' }),
      h('p', { class: 'meaning-sub', text: 'Before a sentence appears in plain words, every number, date, amount, time limit, percentage and negative word is collected. It must all still be there afterwards. If anything is missing or changed, the sentence is shown exactly as written.' }),
      h('ul', { class: 'clean-list' }, li)
    );
    if (fs.missing.length || fs.extra.length) {
      card.appendChild(h('p', { class: 'note', text: 'Check: ' + (fs.missing.length ? 'missing ' + fs.missing.join(', ') + '. ' : '') + (fs.extra.length ? 'new value ' + fs.extra.join(', ') + '. ' : '') }));
    }
    if (fs.verbatimCount > 0) {
      card.appendChild(h('p', { class: 'note', text: fs.verbatimCount + ' of ' + fs.blockCount + ' lines were kept word-for-word because the rewrite would have changed a fact or dropped a negative word. They are marked “Kept word-for-word”.' }));
    }
    return card;
  }

  function renderReadingCard(r) {
    var b = r.metrics.before, a = r.metrics.after;
    function row(label, before, after, strong) {
      return h('tr', null,
        h('th', { scope: 'row', text: label }),
        h('td', { class: 'num', text: before }),
        h('td', { class: 'num' + (strong ? ' after-strong' : ''), text: after })
      );
    }
    var table = h('table', { class: 'metrics' },
      h('caption', { text: 'Measured on the running text of the notice (not the headline or bill labels). Lower grade = easier; higher ease = easier.' }),
      h('thead', null, h('tr', null, h('th', { scope: 'col', text: 'Measure' }), h('th', { scope: 'col', class: 'num', text: 'Original' }), h('th', { scope: 'col', class: 'num', text: 'Plain' }))),
      h('tbody', null,
        row('Flesch–Kincaid grade', fmt(b.fleschKincaidGrade), fmt(a.fleschKincaidGrade), true),
        row('Flesch Reading Ease /100', fmt(b.fleschReadingEase), fmt(a.fleschReadingEase), true),
        row('Words per sentence', fmt(b.avgSentenceLength), fmt(a.avgSentenceLength), false),
        row('Sentences over ' + MAX_WORDS + ' words', String(r.metrics.longBefore), String(r.metrics.longAfter), true)
      )
    );
    return h('section', { class: 'card', 'aria-labelledby': 'reading-h' },
      h('h3', { id: 'reading-h' }, h('span', { 'aria-hidden': 'true', text: '≡' }), ' Reading level'),
      h('div', { class: 'table-wrap', tabindex: '0', role: 'region', 'aria-label': 'Reading level before and after' }, table),
      h('p', { class: 'hint', text: r.metrics.changeCount + ' plain-word changes · ' + r.metrics.splits + ' long sentences split · ' + r.metrics.jargonBefore + ' → ' + r.metrics.jargonAfter + ' hard legal words · ' + r.ruleCount + ' rules in the lexicon' })
    );
  }

  function chipGroup(name, items) {
    if (!items || !items.length) return null;
    return h('div', { class: 'chip-group' },
      h('p', { class: 'chip-group-name', text: name }),
      h('ul', { class: 'chips' }, items.map(function (v) { return h('li', { class: 'chip', text: v }); }))
    );
  }

  function renderKeyFactsCard(r) {
    var kf = r.keyFacts;
    var groups = h('div', { class: 'chip-groups' });
    var any = false;
    [
      ['Dates', kf.dates], ['Amounts', kf.money], ['Time limits', kf.durations], ['Data amounts', kf.data], ['Percentages', kf.percent],
      ['Phone numbers', kf.phones], ['Email addresses', kf.emails], ['Other numbers', kf.numbers.slice(0, 12)]
    ].forEach(function (pair) {
      var g = chipGroup(pair[0], pair[1]);
      if (g) { groups.appendChild(g); any = true; }
    });
    var card = h('section', { class: 'card span-2', 'aria-labelledby': 'kf-h' },
      h('h3', { id: 'kf-h' }, h('span', { 'aria-hidden': 'true', text: '#' }), ' Key facts to check against your paper copy'),
      any ? groups : h('p', { text: 'No dates, amounts or numbers were found in this text.' })
    );
    return card;
  }

  // ---------- plain cards ----------
  function renderCardsSection(r) {
    var list = h('ol', { class: 'cards-list', id: 'cards-list' });
    var contentIdx = 0;
    r.blocks.forEach(function (b) {
      if (b.kind === 'heading') {
        list.appendChild(h('li', { class: 'cc-heading' }, h('h4', { text: b.title })));
        return;
      }
      if (b.kind === 'meta') {
        list.appendChild(h('li', { class: 'cc-meta-row' },
          h('span', { class: 'cc-key', text: b.key }),
          h('span', { class: 'cc-val', text: b.value })
        ));
        return;
      }
      var badges = [];
      if (b.verbatim) badges.push(h('span', { class: 'cc-badge verbatim', text: 'Kept word-for-word' }));
      var longCount = (b.plainSentences || []).filter(function (s) { return CC.splitter.wordCount(s) > MAX_WORDS; }).length;
      if (longCount) badges.push(h('span', { class: 'cc-badge long', text: 'Still long' }));
      if (b.hardAfter) badges.push(h('span', { class: 'cc-badge hard', text: 'Hard word' }));

      var li = h('li', { class: 'cc-card' + (b.verbatim ? ' verbatim' : ''), 'data-card': String(contentIdx), 'data-label': b.label || '' },
        h('div', { class: 'cc-top' },
          h('span', { class: 'cc-label', text: b.label || (b.section ? b.section : 'Text') }),
          badges
        ),
        h('p', { class: 'cc-plain', text: b.plain })
      );

      var orig = h('details', { class: 'cc-orig' },
        h('summary', { text: 'Original wording' }),
        h('blockquote', { text: b.text })
      );
      li.appendChild(orig);

      if (b.changes && b.changes.length) {
        var ch = h('details', { class: 'cc-changes' },
          h('summary', { text: 'What changed (' + b.changes.length + ')' }),
          h('ul', { class: 'change-list' }, b.changes.map(function (c) {
            return h('li', null, h('span', { class: 'chg-from', text: c.from }), ' → ', h('span', { class: 'chg-to', text: c.to }));
          }))
        );
        li.appendChild(ch);
      }

      var flags = [];
      if (b.verbatim) {
        flags.push(b.fallback === 'negation'
          ? 'Kept word-for-word: the rewrite would have dropped a negative word.'
          : 'Kept word-for-word: the rewrite would have lost or changed a fact.');
      }
      if (longCount) flags.push(longCount + ' sentence' + (longCount > 1 ? 's are' : ' is') + ' still longer than ' + MAX_WORDS + ' words. Read it with care.');
      if (b.hardAfter) flags.push('A hard word is still in this sentence — see “Word help” below.');
      if (flags.length) li.appendChild(h('p', { class: 'cc-flag', text: flags.join(' ') }));

      list.appendChild(li);
      contentIdx++;
    });

    var pos = h('span', { class: 'step-pos', id: 'step-pos', 'aria-live': 'polite' });
    var prev = h('button', { type: 'button', class: 'btn', id: 'step-prev', text: 'Previous card' });
    var next = h('button', { type: 'button', class: 'btn', id: 'step-next', text: 'Next card' });
    prev.addEventListener('click', function () { goStep(-1); });
    next.addEventListener('click', function () { goStep(1); });

    var sec = h('section', { class: 'section-block', id: 'plain-section', 'aria-labelledby': 'cards-h' },
      h('div', { class: 'section-head' },
        h('h3', { id: 'cards-h', text: 'In plain words, clause by clause' }),
        h('div', { class: 'step-controls no-print', id: 'step-controls', hidden: true }, prev, pos, next)
      ),
      h('p', { class: 'section-intro', text: 'One card per sentence group. The label (Clause 4.4, Bill line) links every card back to your document. Open “Original wording” to compare; open “What changed” to see every word the rules replaced.' }),
      list
    );

    sec.addEventListener('keydown', function (ev) {
      if (!state.stepMode) return;
      if (ev.key === 'ArrowRight') { ev.preventDefault(); goStep(1); }
      if (ev.key === 'ArrowLeft') { ev.preventDefault(); goStep(-1); }
    });
    return sec;
  }

  function contentCards() {
    return Array.prototype.slice.call(document.querySelectorAll('#cards-list .cc-card[data-card]'));
  }

  function goStep(delta) {
    if (!state.result) return;
    var cards = contentCards();
    if (!cards.length) return;
    state.stepIndex = Math.max(0, Math.min(cards.length - 1, state.stepIndex + delta));
    applyStep();
  }

  function applyStep() {
    var list = $('cards-list');
    var ctrl = $('step-controls');
    if (!list || !ctrl) return;
    var cards = contentCards();
    list.classList.toggle('step-on', !!state.stepMode);
    cards.forEach(function (c, i) { c.classList.toggle('is-current', !!state.stepMode && i === state.stepIndex); });
    ctrl.hidden = !state.stepMode;
    $('toggle-step').setAttribute('aria-pressed', String(state.stepMode));
    if (state.stepMode) {
      if (state.stepIndex > cards.length - 1) state.stepIndex = cards.length - 1;
      $('step-pos').textContent = 'Card ' + (state.stepIndex + 1) + ' of ' + cards.length;
      $('step-prev').disabled = state.stepIndex === 0;
      $('step-next').disabled = state.stepIndex === cards.length - 1;
    }
  }

  // ---------- checklist ----------
  function renderChecklistSection(r) {
    var sec = h('section', { class: 'section-block', id: 'checklist-section', 'aria-labelledby': 'act-h' },
      h('div', { class: 'section-head' }, h('h3', { id: 'act-h', text: 'Your next steps (' + r.checklist.length + ')' })),
      h('p', { class: 'section-intro', text: 'Lines that ask something of you — pay, tell, end, return, call. Lines with a date come first, earliest first. Tick them off here; ticks are saved on this device only.' })
    );
    if (!r.checklist.length) {
      sec.appendChild(h('p', { class: 'loading-note', text: 'No action lines were found in this text. Read the plain cards above.' }));
      return sec;
    }
    var ol = h('ol', { class: 'actions-list', id: 'checklist' });
    r.checklist.forEach(function (it, i) {
      var checked = !!state.checks[i];
      var cb = h('input', { type: 'checkbox', id: 'act-' + i, 'data-act': String(i) });
      cb.checked = checked;
      var textId = 'act-text-' + i;
      var li = h('li', { class: 'act' + (checked ? ' checked' : '') },
        h('label', { for: 'act-' + i }, cb, h('span', { class: 'act-text', id: textId, text: it.text })),
        h('p', { class: 'act-tags' },
          h('span', { class: 'chip' }, h('span', { class: 'chip-k', text: 'Type' }), it.kindLabel),
          it.when ? h('span', { class: 'chip' }, h('span', { class: 'chip-k', text: 'Due' }), it.when) : null,
          (it.amounts && it.amounts.length) ? h('span', { class: 'chip' }, h('span', { class: 'chip-k', text: 'Amount' }), it.amounts.join(' · ')) : null,
          (it.label || it.section) ? h('span', { class: 'chip' }, h('span', { class: 'chip-k', text: 'From' }), it.label || it.section) : null
        )
      );
      cb.addEventListener('change', function () {
        state.checks[i] = cb.checked;
        saveChecks();
        li.classList.toggle('checked', cb.checked);
      });
      ol.appendChild(li);
    });
    sec.appendChild(ol);
    return sec;
  }

  // ---------- drafts ----------
  function renderDrafts(out, r) {
    var drafts = (r.messages && r.messages.drafts) || [];
    if (!drafts.length) return;
    var sec = h('section', { class: 'section-block', id: 'drafts-section', 'aria-labelledby': 'draft-h' },
      h('div', { class: 'section-head' }, h('h3', { id: 'draft-h', text: 'Your move: a message ready to send' })),
      h('p', { class: 'section-intro', text: 'Built only from facts in your notice — the dates, amounts and clause numbers above. You edit it, you check it, and you send it yourself.' })
    );
    drafts.forEach(function (d, i) {
      var ta = h('textarea', { class: 'draft-body', id: 'draft-body-' + i, rows: '16', spellcheck: 'false', 'aria-describedby': 'draft-note-' + i });
      ta.value = d.body;
      var copyStatus = h('span', { class: 'hint', id: 'copy-status-' + i, role: 'status', 'aria-live': 'polite' });
      var copyBtn = h('button', { type: 'button', class: 'btn primary', 'data-copy': String(i), text: 'Copy message' });
      copyBtn.addEventListener('click', function () {
        var text = ta.value;
        function done(ok) { copyStatus.textContent = ok ? 'Copied. Paste it into your email or message.' : 'Could not copy automatically — select the text and copy it.'; }
        if (navigator.clipboard && navigator.clipboard.writeText) {
          navigator.clipboard.writeText(text).then(function () { done(true); }, function () { fallbackCopy(); });
        } else { fallbackCopy(); }
        function fallbackCopy() {
          try { ta.focus(); ta.select(); var ok = document.execCommand('copy'); done(ok); } catch (e) { done(false); }
        }
      });
      var article = h('article', { class: 'draft', 'data-draft': d.id },
        h('h4', { class: 'draft-title', text: d.title }),
        h('p', { class: 'draft-note', id: 'draft-note-' + i, text: d.note }),
        h('dl', { class: 'draft-meta' },
          h('dt', { text: 'To' }), h('dd', { text: d.to || '—' }),
          h('dt', { text: 'Subject' }), h('dd', { text: d.subject || '—' })
        ),
        h('label', { class: 'sr-only', for: 'draft-body-' + i, text: 'Message text — you can edit it before you send it' }),
        ta,
        h('div', { class: 'draft-actions no-print' }, copyBtn, copyStatus),
        d.cites && d.cites.length ? h('p', { class: 'cites', text: 'Built from: ' + d.cites.join(' · ') }) : null,
        h('p', { class: 'never-send' }, h('strong', { text: 'ClauseCard never sends anything. ' }), 'Check every line, fill in the parts in [brackets], and send it from your own email — or read it out on the phone.')
      );
      sec.appendChild(article);
    });
    out.appendChild(sec);
  }

  // ---------- glossary ----------
  function renderGlossary(r) {
    if (!r.glossary || !r.glossary.length) return null;
    var dl = h('dl', { class: 'glossary-list' });
    r.glossary.forEach(function (g) { dl.appendChild(h('dt', { text: g.term })); dl.appendChild(h('dd', { text: g.plain })); });
    return h('details', { class: 'card glossary-card', id: 'glossary-card' },
      h('summary', { text: 'Word help — ' + r.glossary.length + ' terms in this notice explained in plain words' }),
      dl
    );
  }

  // ---------- analyze ----------
  function analyzeText(text, sampleId) {
    text = String(text || '').trim();
    if (!text) {
      setStatus('Paste a notice or choose a sample first.');
      return;
    }
    var t0 = (window.performance && performance.now) ? performance.now() : Date.now();
    var res = CC.engine.analyze(text, { maxWords: MAX_WORDS });
    var t1 = (window.performance && performance.now) ? performance.now() : Date.now();
    res.elapsedMs = Math.max(0.1, t1 - t0);
    res.sampleId = sampleId || null;
    state.result = res;
    state.stepIndex = 0;
    state.checks = loadChecks(res.docId);
    render(res);
    setStatus('Plain version ready: ' + res.title + '. ' + res.factsSummary.kept + ' of ' + res.factsSummary.total + ' facts kept.');
  }

  function selectSample(id, focus) {
    var s = null;
    CC.samples.forEach(function (x) { if (x.id === id) s = x; });
    if (!s) return;
    state.sampleId = id;
    $('doc-text').value = s.text;
    Array.prototype.forEach.call(document.querySelectorAll('.sample-btn'), function (b) {
      b.setAttribute('aria-pressed', String(b.getAttribute('data-sample') === id));
    });
    analyzeText(s.text, id);
  }

  // ---------- speech ----------
  var listening = false;
  function setListen(on) {
    listening = on;
    var btn = $('btn-listen');
    btn.setAttribute('aria-pressed', String(on));
    btn.textContent = on ? 'Stop reading' : 'Read the key facts aloud';
  }
  function toggleListen() {
    var synth = window.speechSynthesis;
    if (!synth || typeof window.SpeechSynthesisUtterance === 'undefined') {
      setStatus('This browser cannot read aloud. Try its built-in read-aloud tool.');
      return;
    }
    if (listening) { try { synth.cancel(); } catch (e) {} setListen(false); return; }
    if (!state.result) return;
    try {
      var u = new window.SpeechSynthesisUtterance(state.result.spoken);
      u.lang = 'en-GB';
      u.rate = 0.95;
      u.onend = function () { setListen(false); };
      u.onerror = function () { setListen(false); };
      synth.speak(u);
      setListen(true);
    } catch (e) {
      setListen(false);
      setStatus('Could not start read-aloud in this browser.');
    }
  }

  // ---------- wire up ----------
  function init() {
    loadPrefs();
    state.stepMode = state.prefs.step;
    applyPrefs();

    Array.prototype.forEach.call(document.querySelectorAll('.sample-btn'), function (b) {
      b.addEventListener('click', function () { selectSample(b.getAttribute('data-sample')); });
    });

    $('btn-plain').addEventListener('click', function () {
      Array.prototype.forEach.call(document.querySelectorAll('.sample-btn'), function (b) { b.setAttribute('aria-pressed', 'false'); });
      analyzeText($('doc-text').value, null);
    });

    $('text-smaller').addEventListener('click', function () {
      state.prefs.sizeIdx = Math.max(0, state.prefs.sizeIdx - 1); applyPrefs(); savePrefs();
    });
    $('text-larger').addEventListener('click', function () {
      state.prefs.sizeIdx = Math.min(SIZES.length - 1, state.prefs.sizeIdx + 1); applyPrefs(); savePrefs();
    });
    $('toggle-contrast').addEventListener('click', function () {
      state.prefs.contrast = !state.prefs.contrast; applyPrefs(); savePrefs();
    });
    $('toggle-spacing').addEventListener('click', function () {
      state.prefs.spacing = !state.prefs.spacing; applyPrefs(); savePrefs();
    });
    $('toggle-step').addEventListener('click', function () {
      state.stepMode = !state.stepMode;
      state.prefs.step = state.stepMode;
      if (state.stepMode && state.result) state.stepIndex = 0;
      applyPrefs(); savePrefs(); applyStep();
    });
    $('btn-listen').addEventListener('click', toggleListen);
    $('btn-print').addEventListener('click', function () { window.print(); });

    $('doc-text').addEventListener('keydown', function (ev) {
      if ((ev.ctrlKey || ev.metaKey) && ev.key === 'Enter') { ev.preventDefault(); $('btn-plain').click(); }
    });

    window.CCApp = { state: state, analyzeText: analyzeText, selectSample: selectSample, goStep: goStep };

    // First view: sample 1 already loaded, so the page is useful without typing.
    selectSample('bill');
    setStatus('');

    if ('serviceWorker' in navigator && /^https?:$/.test(location.protocol)) {
      navigator.serviceWorker.register('sw.js').catch(function () { /* offline still works from cache-less file open */ });
    }
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
