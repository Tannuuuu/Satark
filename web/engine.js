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
  const KYC = /(\bkyc\b|\be-?kyc\b|\bpan\b|\baadhaa?r\b|केवाईसी|केवाईसी|पैन|आधार)/i;
  const MONEY_ASK = /(send|transfer|pay|bhej|bhejo|bhej do|de do|bhejna|paise|paisa|₹|rs\.?\s?\d|\d{3,}\s?(rs|rupees)|upi)/i;
  const OTP_WORD = /\b(otp|pin|cvv)\b/i;
  const OTP_VERB = /(share|tell|send|give|forward|bata|batao|bata\s?de|bataiye|bhej|bhejo|de\s?do|बताएं|बताइए|बता\s?दो|भेजें|भेजो)/i;
  const NEG = /(do not|don't|dont|never|kabhi|mat|न करें|ना करें|कभी)\s*\w*\s*(share|tell|send|bata|बताएं)/i;

  // Each signal: 'hard' (proof of a scam) or 'soft' (a warning sign). Soft "context" signals
  // (urgency) never count on their own, so normal messages like "call me today" stay clear.
  const AMT = String.raw`(?:rs\.?|₹|inr)?\s?\d[\d,]{2,}(?:\s?k)?`;
  const MONEY_REQ = new RegExp(String.raw`((send|transfer|pay|bhej|bhejo|return|lauta|de)\s+(me\s+|us\s+|him\s+|her\s+|mujhe\s+)?` + AMT + String.raw`)|(` + AMT + String.raw`\s*(rs|rupees|₹)?\s*(bhej|bhejo|bhej do|de do|send|transfer|chahiye|needed))|((need|want|chahiye)\s+(some\s+|the\s+)?(money|paise|cash)|(need|want)\s+` + AMT + String.raw`)|(send|transfer)\s+(the\s+|some\s+)?(money|amount|paise)|paise\s+(bhej|chahiye|de)|money\s+urgently`, 'i');
  const CREDS = /(card number|card details|full card|cvv|expiry|password|user ?id|net ?banking|m-?pin|atm pin|login details)/i;
  const ASKV = /(send|share|reply|enter|update|verify|give|provide|confirm|batao|bhejo|submit)/i;

  const SIGNALS = [
    { id: 'kyc_link', w: 'hard', test: (t, c) => c.link && KYC.test(t) && !/(nearest branch|visit (your|the) branch|branch (visit|par))/i.test(t) },
    { id: 'short_link', w: 'soft', test: (t) => SHORTENERS.test(t) },
    { id: 'apk', w: 'hard', test: (t) => /\.apk\b/i.test(t) },
    { id: 'otp_ask', w: 'hard', test: (t) => !NEG.test(t) && (new RegExp(OTP_VERB.source + '.{0,30}' + OTP_WORD.source, 'i').test(t) || new RegExp(OTP_WORD.source + '.{0,30}' + OTP_VERB.source, 'i').test(t)) && !/is your otp|otp (is|for)/i.test(t) },
    { id: 'digital_arrest', w: 'hard', test: (t) => /(digital arrest|डिजिटल अरेस्ट|\bcbi\b|narcotics|money laundering|\bed officer|crime branch|cyber (crime|police)|drugs? (found|in your)|parcel (has been )?(seized|confiscated)|stay on (the )?video call|do not disconnect|illegal items|contraband|press \d.{0,30}(officer|customs|police))/i.test(t) },
    { id: 'new_number', w: 'hard', test: (t) => /(new number|naya number|my (phone|mobile) (broke|is broken|got lost)|lost my phone|phone kharab|mera naya)/i.test(t) && MONEY_ASK.test(t) },
    { id: 'advance_fee', w: 'hard', test: (t) => /((processing|registration|redelivery|re-delivery|delivery|customs|clearance|release|verification|handling|insurance)\s+(fee|charge|charges))|(pay\s+(rs\.?|₹)\s?\d+\s+(to|for)\s+(claim|release|redeliver|receive))/i.test(t) },
    { id: 'govt_refund', w: 'hard', test: (t, c) => /(income tax|tax refund|it refund|\bepf\b|pf refund|gst refund)/i.test(t) && (c.link || /bank details|account details/i.test(t)) },
    { id: 'call_mobile', w: 'hard', test: (t) => (/(call|contact|whatsapp|संपर्क|कॉल)[^0-9]{0,40}(\+?91[\s-]?)?[6-9][\dx]{4}[\s-]?[\dx]{5}/i.test(t) || /(\+?91[\s-]?)?[6-9][\dx]{4}[\s-]?[\dx]{5}\D{0,12}(par |pe )?(call|contact|कॉल)/i.test(t)) && /(electric|bijli|बिजली|power|disconnect|connection|bank|account|kyc|officer|police|customer care|lottery|prize|won|claim|kbc|refund|bijli|bill)/i.test(t) },
    { id: 'power_cut', w: 'soft', test: (t) => /(electricity|bijli|बिजली|power|connection)[^.]{0,60}(cut|disconnect|kat|katega|कट|बंद)/i.test(t) },
    { id: 'money_ask', w: 'soft', test: (t) => MONEY_REQ.test(t) && !/(debited|credited to your|has been credited|is due|bill of)/i.test(t) },
    { id: 'creds_ask', w: 'hard', test: (t) => CREDS.test(t) && ASKV.test(t) && !NEG.test(t) && !/(never|do not|don't) (ask|share)/i.test(t) },
    { id: 'bank_details_ask', w: 'soft', test: (t) => /(account number|bank details|account details|ifsc)/i.test(t) && ASKV.test(t) && !/(debited|credited)/i.test(t) },
    { id: 'upi_id_ask', w: 'soft', test: (t) => /(send|share|give|batao|bhejo)\s+(me\s+)?(your\s+)?upi\s?(id|number)/i.test(t) },
    { id: 'wrong_credit', w: 'hard', test: (t) => (/(credited|sent|transferred|aa gaye|bhej diye).{0,40}(by mistake|galti se|wrongly|accidentally)/i.test(t) || /(by mistake|accidentally|wrongly|galti se).{0,30}(credited|sent|transferred)/i.test(t)) && /(return|refund|approve|wapas|lauta|send back)/i.test(t) },
    { id: 'sim_threat', w: 'hard', test: (t) => /(sim|mobile number|number).{0,40}(deactivat|block|disconnect|band)/i.test(t) && /(trai|dot|press \d|officer|call|kyc)/i.test(t) },
    { id: 'urgency', w: 'ctx', test: (t) => /(today|tonight|immediately|urgent|urgently|jaldi|right now|\bnow\b|abhi|within \d+ ?(hours|hrs|minutes|mins)|last (warning|chance|reminder)|will be (blocked|suspended|closed|deactivated|disconnected|blacklisted)|आज|तुरंत|अभी|बंद हो जाएगा|ब्लॉक)/i.test(t) },
    { id: 'prize', w: 'soft', test: (t, c) => /(\bwon\b|winner|lottery|lucky draw|\bkbc\b|prize|जीत|इनाम|लॉटरी)/i.test(t) || (/(cashback|reward|refund)/i.test(t) && (c.link || /claim|call|fee|redeem now/i.test(t)) && !/credited/i.test(t)) },
    { id: 'loan', w: 'soft', test: (t) => /(instant loan|pre-?approved|loan approved|no documents|without (documents|cibil)|लोन)/i.test(t) },
    { id: 'loan_link', w: 'hard', test: (t, c) => c.link && /(instant loan|pre-?approved|loan approved|no documents|लोन)/i.test(t) },
    { id: 'collect', w: 'hard', test: (t) => /(has requested|requested (rs|₹)|request(ing)? (money|payment)|collect request|accept (to|and) receive|approve to receive|enter (upi )?pin to receive|pin daal(ke|kar) paise)/i.test(t) },
    { id: 'job_task', w: 'soft', test: (t) => /(work from home|part[- ]time job|daily (income|earning)|earn \S+ daily|like (videos|youtube)|liking (youtube )?videos|rate (hotels|products)|telegram task)/i.test(t) },
    { id: 'stock_tip', w: 'soft', test: (t) => /(guaranteed (returns|profit)|\d{2,3}% (guaranteed )?(returns|profit)|ipo allotment|trading group|vip group)/i.test(t) },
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
    // urgency is context only: it counts when something else is already wrong
    if (!hits.some(h => h.w !== 'ctx')) hits = hits.filter(h => h.w !== 'ctx');
    hits.forEach(h => { if (h.w === 'ctx') h.w = 'soft'; });
    // combinations that become hard evidence
    const ids = new Set(hits.map(h => h.id));
    if (ids.has('power_cut') && ids.has('call_mobile')) hits.find(h => h.id === 'power_cut').w = 'hard';
    if (ids.has('prize') && (ctx.link || ids.has('call_mobile') || ids.has('advance_fee'))) hits.find(h => h.id === 'prize').w = 'hard';
    if (ids.has('job_task') && /(t\.me\/|telegram|whatsapp|join)/i.test(text)) hits.find(h => h.id === 'job_task').w = 'hard';
    if (ids.has('prize') && ids.has('money_ask')) hits.find(h => h.id === 'prize').w = 'hard';
    if (ids.has('job_task') && ids.has('money_ask')) hits.find(h => h.id === 'job_task').w = 'hard';
    if (ids.has('money_ask') && (ids.has('new_number') || ids.has('wrong_credit'))) hits = hits.filter(h => h.id !== 'money_ask');
    if (ids.has('prize') && ids.has('govt_refund')) hits = hits.filter(h => h.id !== 'prize');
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
