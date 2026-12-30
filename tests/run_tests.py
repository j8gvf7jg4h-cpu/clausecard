#!/usr/bin/env python3
"""
ClauseCard test driver
============================================================
Three layers of checks against the shipped app (no network access):
  1. Unit tests + 9-document benchmark + ablation (tests/tests.js, run in the browser)
  2. End-to-end browser checks (Playwright): samples, paste, text size, contrast,
     spacing, step mode, checklist persistence, copy, read-aloud, print,
     keyboard, 320 px reflow, file:// (offline, no network), service worker offline
  3. Accessibility: axe-core 4.10.2 (WCAG 2.0/2.1/2.2 A/AA + best practice)
     on several screens, plus a computed colour-contrast audit

Usage:
    python3 tests/run_tests.py
Writes tests/results/test-report.json and docs/TEST_REPORT.md.

If Chromium needs extra shared libraries (as in the build sandbox), run with
LD_LIBRARY_PATH pointing at them, e.g.:
    LD_LIBRARY_PATH=/workspace/tmp/pwlibs/usr/lib/x86_64-linux-gnu:/workspace/tmp/pwlibs python3 tests/run_tests.py
"""
import datetime
import http.server
import json
import os
import re
import socketserver
import threading
import time
from pathlib import Path

from playwright.sync_api import sync_playwright

APP = Path(__file__).resolve().parent.parent
TESTS = APP / 'tests'
RESULTS = TESTS / 'results'
DOCS = APP / 'docs'
RESULTS.mkdir(exist_ok=True)
DOCS.mkdir(exist_ok=True)

RUN_AT = datetime.datetime.now(datetime.timezone.utc).strftime('%Y-%m-%d %H:%M UTC')

checks = []
unit_result = None
benchmark = None
ablation = None
axe_results = {}
contrast_results = []
console_errors = []
page_errors = []
requests_seen = []


def record(group, name, passed, detail=''):
    checks.append({'group': group, 'name': str(name), 'pass': bool(passed), 'detail': str(detail)[:500]})
    return bool(passed)


def expect(group, name, cond, detail=''):
    return record(group, name, cond, '' if cond else detail)


# --------------------------------------------------------------------------
# static server
# --------------------------------------------------------------------------
class QuietHandler(http.server.SimpleHTTPRequestHandler):
    def log_message(self, fmt, *args):
        pass

    def end_headers(self):
        self.send_header('Cache-Control', 'no-store')
        super().end_headers()


def start_server():
    handler = lambda *a, **k: QuietHandler(*a, directory=str(APP), **k)
    socketserver.ThreadingTCPServer.allow_reuse_address = True
    httpd = socketserver.ThreadingTCPServer(('127.0.0.1', 0), handler)
    threading.Thread(target=httpd.serve_forever, daemon=True).start()
    return httpd, httpd.server_address[1]


def read_corpus():
    corpus = {}
    for f in sorted((TESTS / 'corpus').glob('*.txt')):
        corpus[f.stem] = f.read_text(encoding='utf-8')
    return corpus


# --------------------------------------------------------------------------
# 1. unit + benchmark + ablation (in the browser)
# --------------------------------------------------------------------------
JS_FILES = ['readability.js', 'splitter.js', 'lexicon.js', 'factlock.js', 'messages.js', 'engine.js', 'samples.js']


def run_unit(browser):
    global unit_result, benchmark, ablation
    page = browser.new_page()
    page.goto('about:blank')
    for f in JS_FILES:
        page.add_script_tag(path=str(APP / 'js' / f))
    page.add_script_tag(path=str(TESTS / 'tests.js'))
    corpus = read_corpus()
    res = page.evaluate(
        """(corpus) => {
            const texts = CC.samples.map(s => ({ name: 'sample_' + s.id, text: s.text }))
              .concat(Object.entries(corpus).map(([k, v]) => ({ name: k, text: v })));
            return window.CC_TESTS.run({ texts });
        }""",
        corpus,
    )
    counts = page.evaluate("() => ({ rules: CC.lexicon.ruleCount, phrases: CC.lexicon.phraseCount, words: CC.lexicon.wordCount })")
    page.close()
    unit_result = res
    globals()['rule_count'] = counts['rules']
    globals()['rule_phrases'] = counts['phrases']
    globals()['rule_words'] = counts['words']
    for u in res['unit']:
        record('unit', u['name'], u['pass'], u.get('detail', ''))
    benchmark = res['benchmark']
    ablation = res['ablation']
    s = benchmark['summary']
    expect('benchmark', 'corpus: 0 facts lost or added at shipped settings', s['missing'] == 0 and s['extra'] == 0,
           f"missing {s['missing']} extra {s['extra']}")
    expect('benchmark', 'corpus: 0 sentence fell back to verbatim at shipped settings', s['verbatim'] == 0, s['verbatim'])
    expect('benchmark', 'corpus: 0 orphan fragments at shipped settings', s['orphans'] == 0, s['orphans'])
    expect('benchmark', 'corpus: mean FK grade dropped', s['fkAfter'] < s['fkBefore'], f"{s['fkBefore']} -> {s['fkAfter']}")
    expect('benchmark', 'corpus: mean reading ease rose', s['easeAfter'] > s['easeBefore'], f"{s['easeBefore']} -> {s['easeAfter']}")
    expect('benchmark', 'corpus: mean words per sentence fell', s['wpsAfter'] < s['wpsBefore'], f"{s['wpsBefore']} -> {s['wpsAfter']}")
    expect('benchmark', 'corpus: at least 80% of plain sentences are 20 words or fewer', s['shareShort'] >= 80, s['shareShort'])
    expect('benchmark', 'ablation: shipped engine has 0 guard failures across corpus', ablation['shippedFailingBlocks'] == 0, ablation['shippedFailingBlocks'])
    expect('ablation', 'ablation: aggressive splitter creates orphan fragments that the shipped output does not have', ablation['guardOff']['orphanFragments'] > 0, json.dumps(ablation['guardOff']))
    expect('ablation', 'fact lock catches 100% of injected money-drop faults on lines that had an amount', ablation['injected']['caught'] == ablation['injected']['eligible'] and ablation['injected']['eligible'] > 0,
           json.dumps(ablation['injected']))


# --------------------------------------------------------------------------
# axe-core + contrast helpers
# --------------------------------------------------------------------------
AXE_TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa', 'best-practice']


def run_axe(page, label):
    page.add_script_tag(path=str(TESTS / 'vendor' / 'axe.min.js'))
    res = page.evaluate(
        """async (tags) => {
            const r = await axe.run(document, { runOnly: { type: 'tag', values: tags }, resultTypes: ['violations'] });
            return r.violations.map(v => ({ id: v.id, impact: v.impact, help: v.help, nodes: v.nodes.length,
                targets: v.nodes.slice(0, 3).map(n => n.target.join(' ')) }));
        }""",
        AXE_TAGS,
    )
    axe_results[label] = res
    record('accessibility (axe-core)', f'0 violations — {label}', len(res) == 0,
           '; '.join(f"{v['id']} ({v['impact']}, {v['nodes']} nodes) e.g. {v['targets'][:1]}" for v in res[:6]))
    return res


CONTRAST_JS = r"""
(selectors) => {
  function parse(c) {
    const m = c.match(/rgba?\(([^)]+)\)/); if (!m) return null;
    const p = m[1].split(',').map(s => parseFloat(s.trim()));
    return { r: p[0], g: p[1], b: p[2], a: p.length > 3 ? p[3] : 1 };
  }
  function lum(c) {
    const f = v => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); };
    return 0.2126 * f(c.r) + 0.7152 * f(c.g) + 0.0722 * f(c.b);
  }
  function ratio(a, b) { const l1 = lum(a), l2 = lum(b); return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05); }
  function bgOf(el) {
    let n = el;
    while (n && n !== document.documentElement) {
      const c = parse(getComputedStyle(n).backgroundColor);
      if (c && c.a > 0.9) return c;
      n = n.parentElement;
    }
    return parse(getComputedStyle(document.body).backgroundColor);
  }
  const out = [];
  for (const sel of selectors) {
    const el = document.querySelector(sel);
    if (!el) { out.push({ sel, missing: true, pass: false }); continue; }
    const cs = getComputedStyle(el);
    const fg = parse(cs.color); const bg = bgOf(el);
    const size = parseFloat(cs.fontSize); const weight = parseInt(cs.fontWeight, 10) || 400;
    const large = size >= 24 || (size >= 18.66 && weight >= 700);
    const req = large ? 3 : 4.5;
    const r = ratio(fg, bg);
    out.push({ sel, fg: cs.color, bg: 'rgb(' + [bg.r, bg.g, bg.b].join(',') + ')', size: Math.round(size * 10) / 10, ratio: Math.round(r * 100) / 100, req, pass: r >= req });
  }
  return out;
}
"""

AUDIT_SELECTORS = [
    '.brand-name', '.brand-tag', '.pill', '.panel-title', '.panel-note', '.hint', '.field-label',
    '.sample-kicker', '.sample-title', '.sample-btn[aria-pressed="true"]', '.btn.primary',
    '.eyebrow', '.result-title', '.lede', '.meaning-big', '.meaning-sub', '.clean-list li',
    '.metrics th', '.metrics td', '.chip', '.cc-label', '.cc-plain', '.cc-badge', '.cc-flag',
    'details summary', '.act-text', '.draft-note', '.cites', '.never-send', '.draft-body',
    '.site-footer', '.status', '.step-pos',
]


def contrast_audit(page, label, selectors=AUDIT_SELECTORS):
    rows = page.evaluate(CONTRAST_JS, selectors)
    found = [r for r in rows if not r.get('missing')]
    for r in found:
        r['screen'] = label
        contrast_results.append(r)
    bad = [r for r in found if not r.get('pass')]
    record('colour contrast', f'0 failures — {label} ({len(found)} elements)', len(bad) == 0 and len(found) > 0,
           '; '.join(f"{r['sel']} {r.get('ratio')} < {r.get('req')}" for r in bad[:6]) or 'nothing measured')
    return rows


# --------------------------------------------------------------------------
# 2. end-to-end
# --------------------------------------------------------------------------
def fresh(page, url):
    page.goto(url)
    page.evaluate("() => { try { localStorage.clear(); } catch (e) {} }")
    page.reload()
    page.wait_for_selector('#result-title')


def count_visible(page, selector):
    return page.evaluate(
        "(sel) => Array.from(document.querySelectorAll(sel)).filter(e => e.offsetParent !== null).length", selector
    )


def run_e2e(browser, url, context):
    page = context.new_page()
    page.on('pageerror', lambda e: page_errors.append(str(e)))
    page.on('console', lambda m: console_errors.append(m.text) if m.type == 'error' else None)
    page.on('request', lambda r: requests_seen.append(r.url))
    context.grant_permissions(['clipboard-read', 'clipboard-write'])

    fresh(page, url)

    # ---- default state
    expect('e2e', 'page title mentions ClauseCard', 'ClauseCard' in page.title(), page.title())
    expect('e2e', 'exactly one h1', page.locator('h1').count() == 1, page.locator('h1').count())
    expect('e2e', 'sample 1 loads on first view', 'Monthly Bill and Price-Change Notice' in page.locator('#result-title').inner_text(), page.locator('#result-title').inner_text())
    labels = page.evaluate("() => Array.from(document.querySelectorAll('#cards-list .cc-card[data-card]')).map(e => e.getAttribute('data-label'))")
    expect('e2e', 'sample 1 renders plain cards', len(labels) >= 7, len(labels))
    expect('e2e', 'sample 1 shows the meaning check number', '29 of 29 facts kept' in page.locator('#meaning-h + .meaning-big').inner_text(), page.locator('#meaning-h + .meaning-big').inner_text())
    expect('e2e', 'sample 1 shows 4 next steps', page.locator('#checklist .act').count() == 4, page.locator('#checklist .act').count())
    expect('e2e', 'sample 1 shows a ready-to-send draft', page.locator('#drafts-section .draft').count() == 1)
    draft_val = page.locator('#draft-body-0').input_value()
    expect('e2e', 'draft text contains the amount and the clause', '€2.49' in draft_val and 'clause 4.3' in draft_val)
    expect('e2e', 'draft is editable (not readonly)', page.locator('#draft-body-0').get_attribute('readonly') is None)
    expect('e2e', 'glossary details present', page.locator('#glossary-card').count() == 1)
    expect('e2e', 'all buttons have an accessible name', page.evaluate(
        "() => Array.from(document.querySelectorAll('button')).every(b => (b.getAttribute('aria-label') || b.textContent).trim().length > 0)"))
    expect('e2e', 'heading levels never jump by more than one', page.evaluate("""() => {
        const hs = Array.from(document.querySelectorAll('h1,h2,h3,h4,h5,h6')).filter(h => h.offsetParent !== null).map(h => Number(h.tagName[1]));
        if (!hs.length || hs[0] !== 1) return false;
        for (let i = 1; i < hs.length; i++) if (hs[i] - hs[i-1] > 1) return false;
        return true;
    }"""))

    # ---- sample switching
    page.click('[data-sample="contract"]')
    expect('e2e', 'clicking sample 2 shows contract title', 'Fixed-Term Contract' in page.locator('#result-title').inner_text(), page.locator('#result-title').inner_text())
    expect('e2e', 'sample 2 button is pressed', page.get_attribute('[data-sample="contract"]', 'aria-pressed') == 'true')
    expect('e2e', 'status announces the result', 'Plain version ready' in page.locator('#status').inner_text(), page.locator('#status').inner_text())
    expect('e2e', 'sample 2 card Clause 4.4 exists', page.locator('#cards-list .cc-card[data-label="Clause 4.4"]').count() == 1)
    expect('e2e', 'sample 2 checklist has 4 steps', page.locator('#checklist .act').count() == 4, page.locator('#checklist .act').count())
    expect('e2e', 'sample 2 draft is the end-contract letter', 'Notice to end my contract' in page.locator('#drafts-section .draft').first.inner_text())

    page.click('[data-sample="manual"]')
    expect('e2e', 'clicking sample 3 shows router notice', 'Home Router' in page.locator('#result-title').inner_text(), page.locator('#result-title').inner_text())
    expect('e2e', 'sample 3 checklist has 6 steps', page.locator('#checklist .act').count() == 6, page.locator('#checklist .act').count())
    expect('e2e', 'sample 3 draft is the router return letter', 'Return the router' in page.locator('#drafts-section .draft').first.inner_text())

    # ---- custom text
    custom = 'You must pay €7.00 by 3 May 2027. Call 4420 to cancel your contract prior to 3 May 2027.'
    page.fill('#doc-text', custom)
    page.click('#btn-plain')
    expect('e2e', 'pasted text becomes a result', 'your text' in page.locator('.eyebrow').inner_text().lower(), page.locator('.eyebrow').inner_text())
    expect('e2e', 'pasted text is rewritten', 'You must pay €7.00 by 3 May 2027.' in page.locator('#cards-list').inner_text(), page.locator('#cards-list').inner_text()[:200])
    expect('e2e', 'pasted text checklist has 2 steps', page.locator('#checklist .act').count() == 2, page.locator('#checklist .act').count())
    page.fill('#doc-text', '   ')
    page.click('#btn-plain')
    expect('e2e', 'empty input shows a polite message and keeps the last result', 'Paste a notice' in page.locator('#status').inner_text(), page.locator('#status').inner_text())

    # XSS: script tag typed as text must never run
    page.fill('#doc-text', '<img src=x onerror="window.__xss=1"> Pay €7.00 by 3 May 2027.')
    page.click('#btn-plain')
    expect('e2e', 'pasted HTML is shown as text, never executed', page.evaluate("() => window.__xss === undefined") and page.locator('#cards-list img').count() == 0)
    expect('e2e', 'no <script> element was injected', page.evaluate("() => document.querySelectorAll('#results script').length === 0"))

    # ---- text size
    fresh(page, url)
    fs0 = page.evaluate("() => parseFloat(getComputedStyle(document.body).fontSize)")
    page.click('#text-larger')
    fs1 = page.evaluate("() => parseFloat(getComputedStyle(document.body).fontSize)")
    expect('e2e', 'text size button enlarges text', fs1 > fs0, f'{fs0} -> {fs1}')
    expect('e2e', 'text size output shows the percentage', page.locator('#text-size-out').inner_text() == '115%', page.locator('#text-size-out').inner_text())
    for _ in range(4):
        page.click('#text-larger')
    fs5 = page.evaluate("() => parseFloat(getComputedStyle(document.body).fontSize)")
    expect('e2e', 'text size reaches 200% (at least double)', fs5 / fs0 >= 1.95 and page.locator('#text-size-out').inner_text() == '200%', f'{fs0} -> {fs5}')
    expect('e2e', 'larger button is disabled at the maximum', page.is_disabled('#text-larger'))
    for _ in range(5):
        page.click('#text-smaller')
    expect('e2e', 'text size returns to 100%', page.locator('#text-size-out').inner_text() == '100%' and page.is_disabled('#text-smaller'))

    # ---- contrast & spacing
    page.click('#toggle-contrast')
    hc = page.evaluate("() => ({cls: document.documentElement.classList.contains('hc'), bg: getComputedStyle(document.body).backgroundColor, fg: getComputedStyle(document.body).color})")
    expect('e2e', 'high contrast mode switches to black background', hc['cls'] and hc['bg'] == 'rgb(0, 0, 0)' and hc['fg'] == 'rgb(255, 255, 255)', hc)
    expect('e2e', 'high contrast toggle reports pressed', page.get_attribute('#toggle-contrast', 'aria-pressed') == 'true')
    contrast_audit(page, 'high contrast mode')
    page.click('#toggle-contrast')
    expect('e2e', 'high contrast can be switched off', not page.evaluate("() => document.documentElement.classList.contains('hc')"))

    ls0 = page.evaluate("() => getComputedStyle(document.body).letterSpacing")
    page.click('#toggle-spacing')
    ls1 = page.evaluate("() => getComputedStyle(document.body).letterSpacing")
    expect('e2e', 'extra spacing changes letter spacing', ls0 != ls1, f'{ls0} -> {ls1}')
    page.click('#toggle-spacing')

    # ---- step mode
    page.click('#toggle-step')
    expect('e2e', 'step mode shows the controls', page.is_visible('#step-controls'))
    expect('e2e', 'step mode shows exactly one card at a time', count_visible(page, '#cards-list .cc-card') == 1, count_visible(page, '#cards-list .cc-card'))
    expect('e2e', 'step mode says Card 1 of N', page.locator('#step-pos').inner_text().startswith('Card 1 of '), page.locator('#step-pos').inner_text())
    expect('e2e', 'Previous is disabled on the first card', page.is_disabled('#step-prev'))
    page.click('#step-next')
    expect('e2e', 'Next moves to card 2', page.locator('#step-pos').inner_text().startswith('Card 2 of '), page.locator('#step-pos').inner_text())
    page.locator('#plain-section').focus()
    page.keyboard.press('ArrowRight')
    expect('e2e', 'ArrowRight moves on in step mode', page.locator('#step-pos').inner_text().startswith('Card 3 of '), page.locator('#step-pos').inner_text())
    page.keyboard.press('ArrowLeft')
    expect('e2e', 'ArrowLeft moves back', page.locator('#step-pos').inner_text().startswith('Card 2 of '), page.locator('#step-pos').inner_text())
    n_cards = page.evaluate("() => document.querySelectorAll('#cards-list .cc-card[data-card]').length")
    for _ in range(n_cards + 2):
        if not page.is_disabled('#step-next'):
            page.click('#step-next')
    expect('e2e', 'step mode stops at the last card', page.locator('#step-pos').inner_text() == f'Card {n_cards} of {n_cards}' and page.is_disabled('#step-next'), page.locator('#step-pos').inner_text())
    page.click('#toggle-step')
    expect('e2e', 'turning step mode off shows all cards again', count_visible(page, '#cards-list .cc-card') == n_cards and not page.is_visible('#step-controls'))

    # ---- checklist persistence
    page.check('#act-0')
    page.evaluate("() => window.scrollTo(0, 0)")
    page.reload()
    page.wait_for_selector('#result-title')
    expect('e2e', 'ticked step is remembered after reload (this device only)', page.is_checked('#act-0'))
    page.uncheck('#act-0')
    page.reload()
    page.wait_for_selector('#result-title')
    expect('e2e', 'unticking is remembered too', not page.is_checked('#act-0'))

    # ---- copy message
    page.click('[data-copy="0"]')
    page.wait_for_timeout(300)
    expect('e2e', 'Copy message confirms in its status line', 'Copied' in page.locator('#copy-status-0').inner_text(), page.locator('#copy-status-0').inner_text())
    try:
        clip = page.evaluate("() => navigator.clipboard.readText()")
    except Exception as e:  # pragma: no cover
        clip = ''
    expect('e2e', 'clipboard holds the message text', '€2.49' in clip and 'Hello Brightline Mobile' in clip, clip[:80])

    # ---- read aloud (stubbed speech engine so no audio device is needed)
    page.evaluate("""() => {
        window.__spoke = null;
        const fake = { speak(u) { window.__spoke = u.text; }, cancel() { window.__cancelled = true; } };
        try { Object.defineProperty(window, 'speechSynthesis', { value: fake, configurable: true }); } catch (e) { window.speechSynthesis.speak = fake.speak; window.speechSynthesis.cancel = fake.cancel; }
    }""")
    page.click('#btn-listen')
    spoke = page.evaluate("() => window.__spoke")
    expect('e2e', 'Read aloud sends the key facts to the speech engine', spoke is not None and 'Monthly Bill and Price-Change Notice' in spoke and 'Important dates' in spoke, (spoke or '')[:120])
    expect('e2e', 'Read aloud button reports pressed while reading', page.get_attribute('#btn-listen', 'aria-pressed') == 'true')
    page.click('#btn-listen')
    expect('e2e', 'Read aloud can be stopped', page.get_attribute('#btn-listen', 'aria-pressed') == 'false' and page.evaluate("() => window.__cancelled === true"))

    # ---- print stylesheet
    page.emulate_media(media='print')
    hidden_sidebar = page.evaluate("() => getComputedStyle(document.querySelector('.sidebar')).display")
    expect('e2e', 'print view hides the sidebar and buttons', hidden_sidebar == 'none', hidden_sidebar)
    page.emulate_media(media='screen')

    # ---- keyboard and skip link
    fresh(page, url)
    page.keyboard.press('Tab')
    first_focus = page.evaluate("() => document.activeElement && document.activeElement.className")
    expect('e2e', 'first Tab stop is the skip link', first_focus == 'skip-link', first_focus)
    page.focus('[data-sample="contract"]')
    page.keyboard.press('Enter')
    expect('e2e', 'keyboard Enter activates a sample button', 'Fixed-Term Contract' in page.locator('#result-title').inner_text(), page.locator('#result-title').inner_text())
    page.focus('#text-larger')
    page.keyboard.press('Enter')
    expect('e2e', 'keyboard Enter activates the text size button', page.locator('#text-size-out').inner_text() == '115%', page.locator('#text-size-out').inner_text())

    # ---- 320 px reflow (at 100% and at 200% text)
    page.set_viewport_size({'width': 320, 'height': 640})
    fresh(page, url)
    ov1 = page.evaluate("() => document.documentElement.scrollWidth - window.innerWidth")
    expect('e2e', '320 px wide: no sideways scrolling', ov1 <= 1, ov1)
    for _ in range(5):
        page.click('#text-larger')
    page.click('#toggle-contrast')
    ov2 = page.evaluate("() => document.documentElement.scrollWidth - window.innerWidth")
    expect('e2e', '320 px wide at 200% text + high contrast: still no sideways scrolling', ov2 <= 1, ov2)
    page.click('#toggle-contrast')
    page.set_viewport_size({'width': 1440, 'height': 900})

    # ---- network: served app makes zero requests outside its own origin
    external = [u for u in requests_seen if not (u.startswith(url.rsplit('/index', 1)[0]) or u.startswith('about:') or u.startswith('data:') or u.startswith('file:'))]
    expect('e2e', 'served app made no request outside its own origin', len(external) == 0, external[:5])

    page.close()
    return page


def run_offline_checks(browser, url, context):
    # 1) opened straight from disk (file://) - proves the app needs no network at all
    fpage = browser.new_page(viewport={'width': 1280, 'height': 800})
    ferrs = []
    fpage.on('pageerror', lambda e: ferrs.append(str(e)))
    file_url = APP.joinpath('index.html').as_uri()
    fpage.goto(file_url)
    fpage.wait_for_selector('#result-title')
    expect('offline', 'file:// open works with no server', 'Monthly Bill and Price-Change Notice' in fpage.locator('#result-title').inner_text(), fpage.locator('#result-title').inner_text())
    reqs = []
    fpage.on('request', lambda r: reqs.append(r.url))
    fpage.click('[data-sample="contract"]')
    fpage.wait_for_timeout(200)
    expect('offline', 'file:// sample switch works and requests stay on file://', all(r.startswith('file://') for r in reqs), [r for r in reqs if not r.startswith('file://')][:3])
    expect('offline', 'file:// page has no script errors', len(ferrs) == 0, ferrs[:2])
    fpage.close()

    # 2) service worker: after one visit, reload with the network switched off
    sw_page = browser.new_page()
    sw_page.goto(url)
    sw_page.wait_for_selector('#result-title')
    ready = sw_page.evaluate("() => navigator.serviceWorker.ready.then(r => !!r.active).catch(() => false)")
    expect('offline', 'service worker becomes active', bool(ready))
    if ready:
        try:
            context.set_offline(True)
            sw_page.reload(wait_until='domcontentloaded', timeout=15000)
            sw_page.wait_for_selector('#result-title', timeout=8000)
            txt = sw_page.locator('#result-title').inner_text()
            expect('offline', 'reload with the network offline still works (service worker cache)', 'Monthly Bill' in txt, txt)
            sw_page.click('[data-sample="manual"]')
            sw_page.wait_for_timeout(200)
            expect('offline', 'offline: switching sample still works', 'Home Router' in sw_page.locator('#result-title').inner_text())
        except Exception as e:
            expect('offline', 'reload with the network offline still works (service worker cache)', False, str(e)[:200])
        finally:
            context.set_offline(False)
    sw_page.close()


def static_source_scan():
    """No URLs, no analytics, no fetch/XHR in the shipped files."""
    bad = []
    for p in list((APP / 'js').glob('*.js')) + [APP / 'index.html', APP / 'css' / 'styles.css', APP / 'sw.js', APP / 'manifest.webmanifest']:
        txt = p.read_text(encoding='utf-8')
        for m in re.finditer(r'https?://[^\s"\'<>)]+', txt):
            if m.group(0).startswith('http://www.w3.org/2000/svg'):
                continue
            bad.append(f'{p.name}: {m.group(0)}')
    expect('privacy', 'no http(s) URLs in the shipped app files (only the SVG namespace)', len(bad) == 0, bad[:5])
    net = []
    for p in (APP / 'js').glob('*.js'):
        txt = p.read_text(encoding='utf-8')
        for token in ['fetch(', 'XMLHttpRequest', 'sendBeacon', 'WebSocket', 'navigator.send', 'gtag', 'analytics']:
            if token in txt:
                net.append(f'{p.name}: {token}')
    expect('privacy', 'no fetch / XHR / beacons / analytics in app code', len(net) == 0, net)
    expect('privacy', 'no cookie or account code', not any(k in (APP / 'js' / 'app.js').read_text() for k in ['document.cookie', 'password', 'login']))


# --------------------------------------------------------------------------
# report
# --------------------------------------------------------------------------
def md_escape(s):
    return str(s).replace('|', '\\|').replace('\n', ' ')


def write_report():
    groups = {}
    for c in checks:
        groups.setdefault(c['group'], {'pass': 0, 'fail': 0})
        groups[c['group']]['pass' if c['pass'] else 'fail'] += 1
    total = len(checks)
    passed = sum(1 for c in checks if c['pass'])
    failed = total - passed

    out = {
        'run_at': RUN_AT,
        'total': total, 'passed': passed, 'failed': failed,
        'groups': groups,
        'checks': checks,
        'benchmark': benchmark,
        'ablation': ablation,
        'axe': axe_results,
        'contrast': contrast_results,
        'console_errors': console_errors,
        'page_errors': page_errors,
    }
    (RESULTS / 'test-report.json').write_text(json.dumps(out, ensure_ascii=False, indent=1), encoding='utf-8')

    lines = []
    lines.append('# ClauseCard — Test Report')
    lines.append('')
    lines.append(f'Generated: {RUN_AT} by `tests/run_tests.py`')
    lines.append('')
    lines.append('## Summary')
    lines.append('')
    lines.append(f'- **{passed} of {total} checks passed** — {failed} failed')
    lines.append('- Environment: Chromium (Playwright, headless), desktop 1440×900, mobile 320×640, axe-core 4.10.2')
    lines.append('- The app is served from a local static server; the driver makes no external network requests.')
    lines.append(f'- Rule set at run time: {rule_count} rules ({rule_phrases} multi-word phrases + {rule_words} words), see `js/lexicon.js`')
    lines.append('')
    lines.append('| Group | Passed | Failed |')
    lines.append('| --- | ---: | ---: |')
    for g, v in groups.items():
        lines.append(f"| {g} | {v['pass']} | {v['fail']} |")
    lines.append('')

    if benchmark:
        s = benchmark['summary']
        lines.append('## Corpus benchmark — 9 synthetic documents')
        lines.append('')
        lines.append('3 built-in samples + 6 extra synthetic telecom documents in `tests/corpus/` (tariff sheet, roaming notice, service-change letter, installation notice, complaint response, TV set-top guide). Nothing was edited by hand. All numbers are measured by the shipped engine `js/engine.js` in Chromium.')
        lines.append('')
        lines.append('| Metric | Before | After | Change |')
        lines.append('| --- | ---: | ---: | ---: |')
        lines.append(f"| Mean Flesch–Kincaid grade | {s['fkBefore']} | {s['fkAfter']} | {round(s['fkAfter']-s['fkBefore'],1)} |")
        lines.append(f"| Mean Flesch Reading Ease | {s['easeBefore']} | {s['easeAfter']} | +{round(s['easeAfter']-s['easeBefore'],1)} |")
        lines.append(f"| Mean words per sentence | {s['wpsBefore']} | {s['wpsAfter']} | {round(s['wpsAfter']-s['wpsBefore'],1)} |")
        lines.append('')
        lines.append(f"- Documents: {s['docs']} · words: {s['words']} · source sentences: {sum(d['sentencesBefore'] for d in benchmark['docs'])} → plain sentences: {s['sentencesAfter']}")
        lines.append(f"- **{s['factsKept']} of {s['factsTotal']} numeric facts kept** ({s['missing']} missing, {s['extra']} added by a rewrite)")
        lines.append(f"- Lines kept word-for-word because the fact lock failed: **{s['verbatim']} of {s['blocks']}**")
        lines.append(f"- Plain sentences of 20 words or fewer: **{s['shareShort']}%** ({s['sentencesAfter'] - s['longAfter']} of {s['sentencesAfter']}); long sentences {sum(d['longBefore'] for d in benchmark['docs'])} → {s['longAfter']}")
        lines.append(f"- Plain-word rule changes: {s['changes']} · long sentences split: {s['splits']} · orphan fragments in the output: {s['orphans']}")
        lines.append(f"- Time per document in the browser (median of 5 runs): mean **{s['meanMs']} ms**, worst {s['maxMs']} ms")
        lines.append(f"- Output hash (for reproducibility): `{s['hash']}`")
        lines.append('')
        lines.append('### Per document')
        lines.append('')
        lines.append('| Document | Words | FK before | FK after | Ease before | Ease after | WPS before | WPS after | ≤20 words | Facts | Kept verbatim | Changes | Splits | ms |')
        lines.append('| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |')
        for d in benchmark['docs']:
            lines.append(f"| {d['name']} | {d['words']} | {d['fkBefore']} | {d['fkAfter']} | {d['easeBefore']} | {d['easeAfter']} | {d['wpsBefore']} | {d['wpsAfter']} | {d['shareShort']}% | {d['factsKept']}/{d['factsTotal']} | {d['verbatim']}/{d['blocks']} | {d['changes']} | {d['splits']} | {d['ms']} |")
        lines.append('')
        lines.append('## Ablation (whole 9-document corpus)')
        lines.append('')
        lines.append('| Stage | Mean FK grade | Mean Reading Ease | Mean words/sentence |')
        lines.append('| --- | ---: | ---: | ---: |')
        for k, label in [('original', 'Original documents'), ('lexicon', 'Lexicon only (no sentence splitting)'), ('shipped', 'Shipped: lexicon + safe splitter + fact lock'), ('aggressive', 'Ablation: aggressive splitter, fact lock OFF')]:
            st = ablation['stages'][k]
            lines.append(f"| {label} | {st['fk']} | {st['ease']} | {st['wps']} |")
        lines.append('')
        lines.append(f"- Aggressive splitter (unsafe kinds allowed, fact lock off): **{ablation['guardOff']['orphanFragments']} orphan fragments** across {ablation['guardOff']['blocks']} lines in {ablation['guardOff']['docs']} documents ({ablation['guardOff']['failingBlocks']} fact-lock failures). The fact lock cannot see an orphan fragment (every number and negative word is still somewhere in the line), which is why those split kinds are switched off instead of relying on the lock.")
        lines.append(f"- Shipped engine (safe splitter): **{ablation['shippedFailingBlocks']}** lines fail the fact lock across the corpus; the benchmark output has **{s['orphans']}** orphan fragments.")
        lines.append(f"- Fault injection (drop every € amount right before the check): **{ablation['injected']['caught']} of {ablation['injected']['eligible']}** lines that had an amount were caught and shown word-for-word.")
        lines.append('')

    lines.append('## Automated accessibility checks (axe-core 4.10.2)')
    lines.append('')
    lines.append('Rules: WCAG 2.0 A/AA, WCAG 2.1 A/AA, WCAG 2.2 AA and axe best practice.')
    lines.append('')
    lines.append('| Screen | Violations |')
    lines.append('| --- | ---: |')
    for k, v in axe_results.items():
        lines.append(f'| {k} | {len(v)} |')
    lines.append('')
    if any(axe_results.values()):
        for k, v in axe_results.items():
            for x in v:
                lines.append(f"- {k}: `{x['id']}` ({x['impact']}) — {x['help']} — {x['nodes']} nodes, e.g. {x['targets']}")
        lines.append('')

    lines.append('## Colour contrast audit')
    lines.append('')
    lines.append('Computed from the live page styles (foreground vs effective background) against WCAG thresholds: 4.5:1 normal text, 3:1 large text (≥24 px, or ≥18.66 px bold).')
    lines.append('')
    screens = []
    for r in contrast_results:
        if r['screen'] not in screens:
            screens.append(r['screen'])
    for sc in screens:
        rows = [r for r in contrast_results if r['screen'] == sc]
        bad = [r for r in rows if not r['pass']]
        lines.append(f"### {sc} — {len(rows)} elements checked, {len(bad)} failures")
        lines.append('')
        lines.append('| Element | Foreground | Background | Ratio | Required | Result |')
        lines.append('| --- | --- | --- | ---: | ---: | --- |')
        for r in rows:
            lines.append(f"| `{r['sel']}` | {r['fg']} | {r['bg']} | {r['ratio']} | {r['req']} | {'pass' if r['pass'] else 'FAIL'} |")
        lines.append('')

    lines.append('## All checks')
    lines.append('')
    for g, v in groups.items():
        lines.append(f'### {g} — {v["pass"]} passed, {v["fail"]} failed')
        lines.append('')
        for c in checks:
            if c['group'] != g:
                continue
            mark = 'PASS' if c['pass'] else 'FAIL'
            d = f" — {md_escape(c['detail'])}" if c['detail'] else ''
            lines.append(f"- [{mark}] {md_escape(c['name'])}{d}")
        lines.append('')

    lines.append('## Notes and limits')
    lines.append('')
    lines.append('- These are automated checks in headless Chromium. No test with disabled participants or screen-reader users was run for this prototype; that is listed as the next step in the brief.')
    lines.append('- Flesch–Kincaid grade and Flesch Reading Ease use a rule-based syllable estimator, so the scores are estimates (same estimator family as our earlier PictoPlain project).')
    lines.append('- The fact lock checks numbers, amounts, dates, time limits, percentages and negative words. It does not prove that every nuance survived; that is why every card shows its original sentence and why the lexicon refuses to rewrite what it does not know.')
    lines.append('')

    (DOCS / 'TEST_REPORT.md').write_text('\n'.join(lines) + '\n', encoding='utf-8')
    return out


def main():
    httpd, port = start_server()
    url = f'http://127.0.0.1:{port}/index.html'
    with sync_playwright() as p:
        browser = p.chromium.launch()
        context = browser.new_context(viewport={'width': 1440, 'height': 900}, device_scale_factor=1)

        run_unit(browser)
        run_e2e(browser, url, context)
        run_offline_checks(browser, url, context)

        # axe on several states
        page = context.new_page()
        page.goto(url)
        page.evaluate("() => { try { localStorage.clear(); } catch (e) {} }")
        page.reload()
        page.wait_for_selector('#result-title')
        run_axe(page, 'sample 1 (bill) — default')
        contrast_audit(page, 'default light mode')

        page.click('[data-sample="contract"]')
        page.wait_for_timeout(150)
        run_axe(page, 'sample 2 (contract)')

        page.click('[data-sample="manual"]')
        page.wait_for_timeout(150)
        run_axe(page, 'sample 3 (router notice)')

        page.click('#step-next') if False else None
        page.click('#toggle-step')
        page.click('#toggle-contrast')
        for _ in range(5):
            page.click('#text-larger')
        page.wait_for_timeout(150)
        run_axe(page, 'step-by-step + high contrast + 200% text')
        contrast_audit(page, 'high contrast + 200% text')

        page.set_viewport_size({'width': 360, 'height': 780})
        page.click('#toggle-contrast')
        for _ in range(5):
            page.click('#text-smaller')
        page.click('#toggle-step')
        page.click('[data-sample="bill"]')
        page.wait_for_timeout(150)
        run_axe(page, 'mobile 360 px — default')
        page.close()

        static_source_scan()

        expect('e2e', 'no uncaught page errors during the whole run', len(page_errors) == 0, page_errors[:3])
        expect('e2e', 'no console errors during the whole run', len(console_errors) == 0, console_errors[:3])

        browser.close()
    httpd.shutdown()

    out = write_report()
    print(f"\n{out['passed']} of {out['total']} checks passed — {out['failed']} failed")
    for g, v in out['groups'].items():
        print(f"  {g:<26} {v['pass']:>3} pass  {v['fail']:>3} fail")
    if out['failed']:
        print('\nFAILED:')
        for c in checks:
            if not c['pass']:
                print(' -', c['group'], '|', c['name'], '|', c['detail'][:200])
    return 0 if out['failed'] == 0 else 1


if __name__ == '__main__':
    raise SystemExit(main())
