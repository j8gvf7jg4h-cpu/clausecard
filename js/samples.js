/*
 * ClauseCard built-in samples
 * ------------------------------------------------------------
 * Three SYNTHETIC documents written for this project. "Brightline Mobile",
 * the prices, the account number and the addresses are made up. Any
 * similarity to a real operator's documents is unintended.
 * They follow the three shapes of writing the Plain talk theme names:
 * a bill, contract terms, and an equipment notice.
 */
(function (root) {
  'use strict';
  var CC = root.CC = root.CC || {};

  var BILL = [
    'BRIGHTLINE MOBILE — MONTHLY BILL AND PRICE-CHANGE NOTICE',
    'Bill date: 2 February 2027',
    'Account: ending 4471',
    'Bill period: 1 January 2027 to 31 January 2027',
    '',
    'YOUR CHARGES THIS MONTH',
    'Unlimited 5G Plus plan (includes 100 GB of data): €24.99',
    'Out-of-bundle data (3.2 GB at €2.50 per GB): €8.00',
    'Roaming outside the EU (fair-use rate): €0.00',
    'Total to pay (includes VAT at 23%): €32.99',
    '',
    'PRICE CHANGE NOTICE',
    'With effect from 1 March 2027, the monthly Administrative and network fee will increase from €2.49 to €4.99.',
    'As a result, your monthly charges will increase by €2.50 per month.',
    'You may terminate this agreement without an early termination fee before the change takes effect, in accordance with clause 4.3 of your contract.',
    'If you do not agree to this change, you are required to notify us prior to 1 March 2027.',
    '',
    'PAYMENT',
    'Payment is due no later than 20 February 2027.',
    'A late payment fee of €5.00 shall apply if payment is not received within 14 days of the due date.',
    'To discuss this bill, call 1904 or write to billing@brightlinemobile.example.'
  ].join('\n');

  var CONTRACT = [
    'BRIGHTLINE MOBILE — FIXED-TERM CONTRACT: KEY TERMS (EXCERPT)',
    'CP Number: CP-2027-0142',
    'Version: 3.2, 1 January 2027',
    '',
    '2. TERM AND RENEWAL',
    '2.1 This agreement commences on the activation date and remains in force for a minimum term of 12 months.',
    '2.2 Following the expiry of the minimum term, this agreement shall automatically renew on a monthly basis until either party terminates it.',
    '',
    '4. PRICE CHANGES',
    '4.1 The monthly charges are as set out in the tariff sheet current at the date of this agreement.',
    '4.3 We may change the monthly charges by giving you at least 30 days\' written notice.',
    '4.4 If you do not agree to a change under clause 4.3, you may terminate this agreement without an early termination fee before the change takes effect.',
    '',
    '6. ENDING THE AGREEMENT',
    '6.1 You may terminate this agreement at any time after the minimum term by giving 30 days\' notice.',
    '6.2 If you terminate this agreement during the minimum term, an early termination fee shall apply. The fee is calculated as the remaining monthly charges of the minimum term. It will not exceed €120.',
    '',
    '8. HOW TO END THIS AGREEMENT',
    '8.3 To terminate this agreement, call 1904 or write to Brightline Mobile, PO Box 44, Dublin 1.',
    '8.4 Termination takes effect 30 days after we receive your request.',
    '',
    '9. COMPLAINTS AND DATA',
    '9.1 You must submit a complaint within 6 months of the disputed charge.',
    '9.2 The Unlimited 5G Plus plan includes 100 GB of data per billing cycle; after that, your speed will be reduced in accordance with the fair use policy.'
  ].join('\n');

  var MANUAL = [
    'BRIGHTLINE MOBILE — HOME ROUTER BR-220: QUICK START AND RETURN NOTICE',
    'Model: BR-220',
    'Firmware: 4.1',
    '',
    'BEFORE YOU START',
    'Disconnect the power supply from the router before inserting the fibre connector.',
    'Insert the fibre connector into the port marked FIBRE until you hear a click.',
    'Do not use the device near water or in a damp location.',
    '',
    'LIGHTS AND RESET',
    'The optical indicator will show a steady green light within 120 seconds.',
    'If the optical indicator flashes red for more than 5 minutes, press the reset button for 10 seconds.',
    'After a reset, the router reverts to the settings it was supplied with.',
    '',
    'RETURNING THE ROUTER',
    'If you cancel your contract, you must return the router within 14 days of the cancellation date.',
    'We shall provide a prepaid return bag with your cancellation confirmation.',
    'A late return fee of €39.00 will be charged if the router is not returned within 14 days.',
    'Keep the proof of postage until your final bill is issued.'
  ].join('\n');

  CC.samples = [
    { id: 'bill', label: 'Telecom bill + price-change notice', short: 'Bill', text: BILL },
    { id: 'contract', label: 'Contract terms (excerpt)', short: 'Contract', text: CONTRACT },
    { id: 'manual', label: 'Router quick-start + return notice', short: 'Router notice', text: MANUAL }
  ];
})(typeof window !== 'undefined' ? window : globalThis);
