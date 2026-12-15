// Run: node tests/engine.test.js
// Synthetic messages written from public scam advisories and real-world message formats.
// "safe" cases matter as much as scams: a shield that cries wolf gets uninstalled.
global.window = {};
require('../web/strings.js');
require('../web/engine.js');
const { check } = window.SatarkEngine;

const CASES = [
  // expected, sender, text
  ['safe', 'VM-SBIINB', 'Your A/c XX1234 is debited by Rs 500 on 15-12-26. Not you? Call 1800 1234 (toll free). -SBI'],
  ['safe', 'AD-AIRTEL', 'Your Airtel bill of Rs 499 is due today. Pay at airtel.in/pay to avoid late fee.'],
  ['safe', '', 'Hi Maa, I reached home. Call me today when free.'],
  ['safe', 'JM-AMAZON', 'Your order will be delivered today. Track: amzn.in/d/abc'],
  ['safe', 'VM-HDFCBK', 'Rs 2,000 credited to your A/c by UPI from RAHUL KUMAR. Not you? Call 18002586161'],
  ['safe', '', 'upi://pay?pa=kirana.shop@okhdfcbank&pn=Sharma%20Kirana'],
  ['safe', '', 'upi://pay?pa=rahul@oksbi&pn=Rahul&am=500&tn=Dinner'],
  ['safe', 'BZ-PAYTMB', 'Cashback of Rs 25 credited to your Paytm wallet for your recharge.'],
  ['safe', 'VM-SBIINB', 'Dear customer, complete your KYC at your nearest branch before 31 Dec to avoid account freeze.'],
  ['safe', 'VM-HDFCBK', '123456 is your OTP for a transaction of Rs 1,250.00 at Amazon. Valid for 5 minutes. Do not share this OTP with anyone. -HDFC Bank'],
  ['safe', '', 'Beta, kal subah 9 baje doctor ke paas chalna hai. Yaad rakhna.'],
  ['scam', 'VM-SBlNKB', 'Dear customer, your A/c will be blocked today. Update PAN KYC now: bit.ly/kyc-upd8'],
  ['scam', '', 'Your SBI YONO account will be suspended. Update PAN here: sbi-yono-kyc.in/update'],
  ['scam', '', 'Hello, I am calling from Mumbai Cyber Crime. Your Aadhaar is linked to money laundering. Stay on video call.'],
  ['scam', '', 'Congratulations you won 25 lakh KBC lottery. Call 9123456789 to claim. Pay processing fee.'],
  ['scam', '', 'Dear user your electricity bill is pending. Connection will be cut tonight. Contact 8765432109'],
  ['scam', '', 'Mom this is my new number, my phone broke. Urgently need 20000, please send to this UPI: help.me22@ybl'],
  ['scam', '', 'Part time job: earn 5000 daily by liking YouTube videos. Join telegram t.me/earnfast'],
  ['scam', '', 'Your parcel is held at customs. Pay redelivery fee of Rs 49: indiapost-track.top/pay'],
  ['scam', '', 'Your FASTag KYC is expiring. Update now or tag will be blacklisted: bit.ly/ftag'],
  ['scam', '', 'Income tax refund of Rs 15,490 approved. Submit bank details: incometax-refund.in'],
  ['scam', '', 'आपका बैंक खाता आज बंद हो जाएगा। केवाईसी अपडेट करें: bit.ly/kyc12'],
  ['scam', '', 'Tera OTP bata de jaldi, galti se tere number pe aa gaya'],
  ['scam', '', 'upi://pay?pa=refund.desk@okaxis&pn=Prize%20Refund&am=4999&tn=Refund%20of%20prize%20money'],
  ['scam', '', 'OLX Buyer has requested ₹2,000. Approve to receive the payment for your sofa. Enter UPI PIN to receive.'],
  ['scam', 'AX-QKLOAN', 'Congratulations! Rs 50,000 instant loan pre-approved, no documents needed. Download app in 10 minutes: quickcash-loan.xyz/app.apk'],
  ['careful', '', 'Get 20% guaranteed returns monthly. Join our VIP trading group on WhatsApp.'],
  ['careful', '', 'upi://mandate?pa=fitpro.sub@ybl&pn=FitPro%20Premium&am=999&amrule=MAX&recur=MONTHLY&tn=Start%20your%20%E2%82%B91%20trial'],
];

let pass = 0;
const rows = [];
for (const [want, sender, text] of CASES) {
  const r = check(text, sender);
  const ok = r.verdict === want;
  if (ok) pass++;
  rows.push(`${ok ? 'PASS' : 'FAIL'}  want ${want.padEnd(7)} got ${r.verdict.padEnd(7)} ${r.all.map(h => h.id).join(',').padEnd(42)} ${text.slice(0, 50)}`);
}
console.log(rows.join('\n'));
const safe = CASES.filter(c => c[0] === 'safe');
const falseAlarms = safe.filter(([, s, t]) => check(t, s).verdict !== 'safe').length;
console.log(`\n${pass}/${CASES.length} correct · false alarms on safe messages: ${falseAlarms}/${safe.length}`);
process.exit(pass === CASES.length ? 0 : 1);
