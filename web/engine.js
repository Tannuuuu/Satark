/* Satark rules engine + UPI decoder.
   This is the same logic the Android app will run in Kotlin. It is deterministic:
   rules decide the verdict from hard evidence; the on-device LLM (in the app) only
   rephrases and adds context. Everything here runs locally in the page. */
(function () {
  'use strict';

  const BANKS = ['SBIINB', 'SBINB', 'HDFCBK', 'ICICIB', 'AXISBK', 'KOTAKB', 'PNBSMS', 'BOBTXN', 'CANBNK', 'UNIONB', 'IDFCFB', 'YESBNK', 'INDBNK', 'PAYTMB', 'AIRBNK'];
  const NAMES = { SBIINB: 'SBI', SBINB: 'SBI', HDFCBK: 'HDFC Bank', ICICIB: 'ICICI Bank', AXISBK: 'Axis Bank', KOTAKB: 'Kotak Bank', PNBSMS: 'PNB', BOBTXN: 'Bank of Baroda', CANBNK: 'Canara Bank', UNIONB: 'Union Bank', IDFCFB: 'IDFC First', YESBNK: 'Yes Bank', INDBNK: 'Indian Bank', PAYTMB: 'Paytm', AIRBNK: 'Airtel Bank' };
  const SHORTENERS = /\b(bit\.ly|tinyurl\.com|cutt\.ly|is\.gd|rb\.gy|t\.co|shorturl\.at|tiny\.cc|ow\.ly|s\.id|rebrand\.ly|bitly\.ws)\//i;
  const LINK = /(https?:\/\/\S+|\b[a-z0-9-]+\.(?:com|in|net|org|xyz|top|info|ly|co|link|site|online|app|me|io)(?:\/\S*)?)/i;

  // r: reason keys. Each signal has weight: 'hard' (proof of scam) or 'soft' (be careful).
  const SIGNALS = [
    { id: 'kyc_link', w: 'hard', test: (t, c) => c.link && /\b(kyc|pan|aadhaa?r|e-?kyc|re-?kyc|केवाईसी|पैन)\b/i.test(t) },
    { id: 'short_link', w: 'soft', test: (t) => SHORTENERS.test(t) },
    { id: 'apk', w: 'hard', test: (t) => /\.apk\b/i.test(t) },
    { id: 'otp_ask', w: 'hard', test: (t) => /(share|tell|send|give|forward|batao|bataye|बताएं|बताइए|भेजें)[^.]{0,30}\b(otp|pin|cvv)\b|\b(otp|pin|cvv)\b[^.]{0,30}(share|tell|send|batao|बताएं|भेजें)/i.test(t) && !/(do not|don't|never|kabhi|न करें)\s*\w*\s*(share|tell|send)/i.test(t) },
    { id: 'digital_arrest', w: 'hard', test: (t) => /(digital arrest|डिजिटल अरेस्ट|cbi|narcotics|customs|money laundering|ed officer|crime branch|cyber police|parcel (has been )?(seized|confiscated)|drugs? (found|in your))/i.test(t) },
    { id: 'call_mobile', w: 'hard', test: (t) => /(call|contact|whatsapp|संपर्क|कॉल)[^0-9]{0,40}(\+?91[\s-]?)?[6-9]\d{4}[\s-]?\d{5}/i.test(t) && /(electric|bijli|बिजली|power|disconnect|bank|account|kyc|officer|police|customer care)/i.test(t) },
    { id: 'power_cut', w: 'soft', test: (t) => /(electricity|bijli|बिजली|power)[^.]{0,60}(cut|disconnect|कट|बंद)/i.test(t) },
    { id: 'urgency', w: 'soft', test: (t) => /(today|tonight|immediately|urgent|within \d+ ?(hours|hrs|minutes|mins)|last (warning|chance|reminder)|will be (blocked|suspended|closed|deactivated|disconnected)|आज|तुरंत|अभी|बंद हो जाएगा|ब्लॉक)/i.test(t) },
    { id: 'prize', w: 'soft', test: (t) => /(won|winner|lottery|lucky draw|kbc|prize|reward|cashback|refund of|जीत|इनाम|लॉटरी)/i.test(t) },
    { id: 'loan', w: 'soft', test: (t) => /(instant loan|pre-?approved|loan approved|no documents|without (documents|cibil)|लोन)/i.test(t) },
    { id: 'loan_link', w: 'hard', test: (t, c) => c.link && /(instant loan|pre-?approved|loan approved|no documents|लोन)/i.test(t) },
    { id: 'collect', w: 'hard', test: (t) => /(requested|request(ing)? (money|payment)|collect request|accept (to|and) receive|approve to receive|enter (upi )?pin to receive|pin daal(ke|kar) paise)/i.test(t) },
    { id: 'job_task', w: 'soft', test: (t) => /(work from home|part[- ]time job|daily (income|earning)|like (videos|youtube)|rate (hotels|products)|telegram task)/i.test(t) },
    { id: 'stock_tip', w: 'soft', test: (t) => /(guaranteed (returns|profit)|\d{2,3}% (returns|profit)|ipo allotment|trading group|vip group)/i.test(t) },
  ];

  function senderLookalike(sender) {
    if (!sender) return null;
    const raw = sender.toUpperCase().replace(/^[A-Z]{2}-/, '');
    const norm = raw.replace(/L/g, 'I').replace(/1/g, 'I').replace(/0/g, 'O').replace(/5/g, 'S');
    if (BANKS.includes(raw) || raw.length < 5) return null;
    let best = null;
    for (const b of BANKS) {
      const d = dist(norm, b);
      if (d <= 2 && (!best || d < best.d)) best = { d, b };
    }
    return best ? { claimed: NAMES[best.b] || best.b, raw: sender.replace(/^[A-Za-z]{2}-/, '') } : null;
  }

  function dist(a, b) { // Levenshtein
    const m = Array.from({ length: a.length + 1 }, (_, i) => [i]);
    for (let j = 1; j <= b.length; j++) m[0][j] = j;
    for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++)
      m[i][j] = Math.min(m[i - 1][j] + 1, m[i][j - 1] + 1, m[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    return m[a.length][b.length];
  }

  function parseUPI(str) {
    const m = String(str).trim().match(/^upi:\/\/(pay|mandate|collect)\?(.*)$/i);
    if (!m) return null;
    const p = {};
    m[2].split('&').forEach(kv => { const [k, v = ''] = kv.split('='); p[k.toLowerCase()] = decodeURIComponent(v.replace(/\+/g, ' ')); });
    return {
      kind: m[1].toLowerCase(),
      pa: p.pa || '', pn: p.pn || '', am: p.am ? Number(p.am) : null, tn: p.tn || '',
      recur: p.recur || p.recurrence || '', amrule: p.amrule || '', mode: p.mode || '',
    };
  }

  const SUSPICIOUS_VPA = /(refund|helpdesk|help\.?desk|support|care|kyc|reward|cashback|prize|lottery|claim|verify|official|govt|rbi|npci)/i;

  function analyseUPI(u) {
    const hits = [];
    const note = (u.tn + ' ' + u.pn).toLowerCase();
    if (u.kind === 'mandate' || u.recur) {
      hits.push({ id: 'mandate', w: 'soft' });
    } else {
      if (/(refund|prize|receive|cashback|reward|winning|lottery|claim)/i.test(note)) hits.push({ id: 'qr_pay_not_receive', w: 'hard' });
      if (SUSPICIOUS_VPA.test(u.pa)) hits.push({ id: 'vpa_suspicious', w: 'soft' });
      if (u.am && /(refund|prize|receive|cashback|reward)/i.test(note)) hits.push({ id: 'amount_locked', w: 'soft' });
    }
    return hits;
  }

  function check(input, sender) {
    const text = String(input || '').trim();
    const upiMatch = text.match(/upi:\/\/(pay|mandate|collect)\?\S+/i);
    const ctx = { link: LINK.test(text.replace(/upi:\/\/\S+/ig, '')) };
    let hits = [];
    let upi = null;
    if (upiMatch) { upi = parseUPI(upiMatch[0]); if (upi) hits = hits.concat(analyseUPI(upi)); }
    for (const s of SIGNALS) { try { if (s.test(text, ctx)) hits.push({ id: s.id, w: s.w }); } catch (e) { /* ignore */ } }
    const look = senderLookalike(sender);
    if (look) hits.unshift({ id: 'lookalike', w: 'hard', data: look });
    // combinations that become hard evidence
    const ids = new Set(hits.map(h => h.id));
    if (ids.has('power_cut') && ids.has('call_mobile')) hits.find(h => h.id === 'power_cut').w = 'hard';
    if (ids.has('prize') && ctx.link) hits.find(h => h.id === 'prize').w = 'hard';
    // dedupe overlapping reasons
    if (ids.has('loan_link')) hits = hits.filter(h => h.id !== 'loan');
    if (ids.has('kyc_link') && ids.has('short_link')) { /* keep both, both are visible to the user */ }
    const hard = hits.filter(h => h.w === 'hard').length;
    const soft = hits.filter(h => h.w === 'soft').length;
    let verdict = 'safe';
    if (hard >= 1) verdict = 'scam';
    else if (soft >= 1) verdict = 'careful';
    // order: hard first, keep top 3 for the screen
    hits.sort((a, b) => (a.w === b.w ? 0 : a.w === 'hard' ? -1 : 1));
    return { verdict, reasons: hits.slice(0, 3), all: hits, upi, kind: upi ? 'qr' : 'message', checked: SIGNALS.length + 5 };
  }

  window.SatarkEngine = { check, parseUPI, senderLookalike };
})();
