/*
 * ClauseCard "your move" drafts
 * ------------------------------------------------------------
 * Turns what the document says into a ready-to-edit message the customer
 * can send. It is built ONLY from facts found in the document (dates,
 * amounts, clause numbers). It never sends anything: the customer copies
 * the text, checks it, and sends it from their own email or by phone.
 */
(function (root) {
  'use strict';
  var CC = root.CC = root.CC || {};

  function clean(s) { return String(s || '').replace(/\s+/g, ' ').trim(); }

  function ctxOf(result) {
    var text = result.text || '';
    var c = { company: result.company || 'the company' };
    var m;

    m = text.match(/\baccount(?:\s+(?:number|no\.?))?\s*[:\-]?\s*(?:ending\s+)?(\d{2,})\b/i) || text.match(/\bending\s+(\d{4})\b/i);
    c.account = m ? m[1] : '';
    m = text.match(/[\w.+-]+@[\w.-]+\.\w+/); c.email = m ? m[0] : '';
    m = text.match(/\bcall\s+(\d{3,})\b/i); c.phone = m ? m[1] : '';
    m = text.match(/\bbill date\s*:\s*([^\n]+)/i); c.billDate = m ? clean(m[1]) : '';
    m = text.match(/\bwrite to\s+([^.\n]+)/i); c.writeTo = m ? clean(m[1]) : '';

    // price change: date + from/to + increase amount
    m = text.match(/from\s+([€£$]\s?\d+(?:[.,]\d+)*)\s+to\s+([€£$]\s?\d+(?:[.,]\d+)*)/i);
    if (m && /\b(?:increase|increases|rise|rises|go up)\b/i.test(text)) {
      var pm = text.match(/(?:with effect from|effective(?: from)?|from)\s+(\d{1,2}\s+[A-Za-z]+\s+\d{4})/i);
      var inc = text.match(/(?:increase|rise)\s+by\s+([€£$]\s?\d+(?:[.,]\d+)*)/i);
      var fee = text.match(/(?:the monthly|monthly)\s+(.+?)\s+fee\s+will\s+(?:increase|rise|go up)/i);
      c.priceChange = {
        from: m[1].replace(/\s+/g, ' '), to: m[2].replace(/\s+/g, ' '),
        date: pm ? pm[1] : '', increase: inc ? inc[1].replace(/\s+/g, ' ') : '',
        feeName: fee ? clean(fee[1]) : ''
      };
    }
    m = text.match(/clause\s+(\d+(?:\.\d+)+)/i); c.clause = m ? m[1] : '';
    m = text.match(/(\d+)\s+days['’]?\s+(?:written\s+)?notice/i); c.noticeDays = m ? m[1] : '';
    m = text.match(/return the router within\s+(\d+)\s+days/i) || text.match(/return[^.]{0,40}?within\s+(\d+)\s+days/i);
    c.returnDays = m ? m[1] : '';
    m = text.match(/late return fee of\s+([€£$]\s?\d+(?:[.,]\d+)*)/i); c.lateFee = m ? m[1].replace(/\s+/g, ' ') : '';
    m = text.match(/\bmodel\s*:?\s*([A-Z0-9][A-Z0-9-]+)/i); c.model = m ? m[1] : '';
    return c;
  }

  function cite(result, labelRe) {
    var out = [];
    (result.blocks || []).forEach(function (b) {
      var ref = b.label || b.section || '';
      if (ref && new RegExp(labelRe, 'i').test(b.plain || b.text || '')) out.push(ref);
    });
    return out.filter(function (v, i, a) { return a.indexOf(v) === i; });
  }

  function build(result) {
    var c = ctxOf(result);
    var drafts = [];
    var text = result.text || '';

    // 1) Price change notice with a right to leave -> objection + cancellation
    if (c.priceChange && c.priceChange.date && c.priceChange.from && c.priceChange.to) {
      var pc = c.priceChange;
      var feeLine = pc.feeName
        ? 'Your notice says the monthly ' + pc.feeName + ' fee will go up from ' + pc.from + ' to ' + pc.to + ' on ' + pc.date + '.'
        : 'Your notice says the monthly price will go up from ' + pc.from + ' to ' + pc.to + ' on ' + pc.date + '.';
      var incLine = pc.increase ? ' That is ' + pc.increase + ' more each month.' : '';
      var clauseLine = c.clause ? 'Under clause ' + c.clause + ', ' : '';
      var lines = [];
      lines.push('Hello ' + c.company + ',');
      lines.push('');
      lines.push('I received your price change notice' + (c.billDate ? ' dated ' + c.billDate : '') + (c.account ? ' about my account ending ' + c.account : '') + '.');
      lines.push('');
      lines.push(feeLine + incLine);
      lines.push('');
      lines.push('I do not agree to this change. ' + clauseLine + 'I am ending my contract before ' + pc.date + ' without an early exit fee.');
      lines.push('Please confirm in writing:');
      lines.push('1. that my contract will end before the new fee starts;');
      lines.push('2. that no early exit fee will be charged;');
      lines.push('3. the final amount I need to pay, and the date it is due.');
      lines.push('');
      lines.push('[Your name]');
      lines.push('[Your phone number]');
      lines.push('[Today\'s date]');
      var cites = [];
      if (c.clause) cites.push('Clause ' + c.clause);
      cites = cites.concat(cite(result, 'end this contract|without an early exit fee'));
      drafts.push({
        id: 'reject-price-change',
        title: 'Tell them you do not agree to the price change',
        note: 'Built from the dates, amounts and clause number in your notice. Add your name and phone number, check every line, then send it yourself.',
        to: c.email || (c.phone ? 'Call ' + c.phone : '(see your notice)'),
        subject: 'Price change on ' + pc.date + (c.account ? ' — account ending ' + c.account : '') + ' — I do not agree',
        body: lines.join('\n'),
        cites: cites.filter(function (v, i, a) { return v && a.indexOf(v) === i; })
      });
    }

    // 2) Contract terms -> notice to end the contract
    if (result.docType === 'contract' && /(?:end|cancel)\s+(?:this|your)\s+contract/i.test(text + ' ' + (result.plainSentenceList || []).join(' ')) && c.noticeDays) {
      var c1 = cite(result, 'end this contract');
      var lines2 = [];
      lines2.push('Hello ' + c.company + ',');
      lines2.push('');
      lines2.push('I would like to end my contract.' + (c.writeTo ? ' Your contract gives this address for written requests: ' + c.writeTo + '.' : ''));
      lines2.push('');
      lines2.push('Your contract says I can end it after the minimum term by giving ' + c.noticeDays + ' days\' notice. This message is my written request to end the contract.');
      lines2.push('Please confirm in writing:');
      lines2.push('1. the date my contract will end;');
      lines2.push('2. whether an early exit fee applies, and how it was calculated;');
      lines2.push('3. the final amount I need to pay, and the date it is due.');
      lines2.push('');
      lines2.push('[Your name]');
      lines2.push('[Your account number]');
      lines2.push('[Today\'s date]');
      drafts.push({
        id: 'end-contract',
        title: 'Give notice to end your contract',
        note: 'Built from clauses ' + (c1.length ? c1.map(function (x) { return x.replace('Clause ', ''); }).join(', ') : '') + ' and the notice period in your contract. Check every line before you send it.',
        to: c.writeTo || (c.phone ? 'Call ' + c.phone : '(see your contract)'),
        subject: 'Notice to end my contract — ' + c.noticeDays + ' days\' notice' + (c.account ? ' — account ending ' + c.account : ''),
        body: lines2.join('\n'),
        cites: c1
      });
    }

    // 3) Equipment return notice
    if (c.returnDays && c.lateFee) {
      var lines3 = [];
      lines3.push('Hello ' + c.company + ',');
      lines3.push('');
      lines3.push('I am returning my ' + (c.model ? 'router (model ' + c.model + ')' : 'router') + '. Your notice says I must return it within ' + c.returnDays + ' days, and that a late return fee of ' + c.lateFee + ' applies if you do not receive it in time.');
      lines3.push('');
      lines3.push('I am sending it back on [date you post it], using the prepaid return bag. I am keeping the proof of postage.');
      lines3.push('');
      lines3.push('Please confirm in writing that you have received the router and that no late return fee will be charged.');
      lines3.push('');
      lines3.push('[Your name]');
      lines3.push('[Your account number]');
      drafts.push({
        id: 'return-router',
        title: 'Return the router on time and keep proof of postage',
        note: 'Built from the return period and fee in your notice. Check every line before you send it.',
        to: '(the address printed on your return bag)',
        subject: 'Returning my ' + (c.model ? c.company + ' router (model ' + c.model + ')' : 'router'),
        body: lines3.join('\n'),
        cites: cite(result, 'return the router|late return fee')
      });
    }

    return { ctx: c, drafts: drafts };
  }

  CC.messages = { build: build, ctxOf: ctxOf };
})(typeof window !== 'undefined' ? window : globalThis);
