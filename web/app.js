(function () {
  'use strict';
  const S = window.SATARK_STRINGS, E = window.SatarkEngine, SAMPLES = window.SATARK_SAMPLES, IC = window.SATARK_ICONS;
  const $ = (s, r = document) => r.querySelector(s);
  const view = $('#view');
  const state = { lang: 'en', last: null, history: load(), trusted: localStorage.getItem('satark.trusted') || 'Rahul', draft: '', sender: '' };
  const icon = (n, cls = 'ic') => (IC[n] || '').replace('<svg ', `<svg class="${cls}" `);

  function load() { try { return JSON.parse(localStorage.getItem('satark.history') || '[]'); } catch (e) { return []; } }
  function save() { try { localStorage.setItem('satark.history', JSON.stringify(state.history.slice(0, 5))); } catch (e) {} }
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const fill = (t, d) => t.replace(/\{(\w+)\}/g, (_, k) => (d[k] != null ? d[k] : ''));
  const rupees = n => '₹' + Number(n).toLocaleString('en-IN');
  function render(html) { view.innerHTML = `<div class="scr">${html}</div>`; view.scrollTop = 0; }
  const bar = (title, back = 'home', right = '') =>
    `<div class="abar">${back ? `<button class="iconbtn" data-go="${back}" aria-label="Back">${icon('arrow-left')}</button>` : ''}<span class="t">${title}</span>${right || '<span style="width:34px"></span>'}</div>`;

  function tick() { const d = new Date(); $('#clock').textContent = d.getHours() + ':' + String(d.getMinutes()).padStart(2, '0'); }
  tick(); setInterval(tick, 30000);

  // voices load async in Chrome
  let voices = [];
  const loadVoices = () => { voices = 'speechSynthesis' in window ? speechSynthesis.getVoices() : []; };
  loadVoices(); if ('speechSynthesis' in window) speechSynthesis.onvoiceschanged = loadVoices;
  const voiceFor = l => voices.find(v => (v.lang || '').toLowerCase().replace('_', '-').startsWith({ en: 'en-in', hi: 'hi', or: 'or' }[l]))
    || (l === 'en' ? voices.find(v => /^en/i.test(v.lang)) : null);

  /* ---------------- home ---------------- */
  function initials(s) {
    if (s.text.startsWith('upi://')) return 'QR';
    const x = (s.sender || '').replace(/^[A-Z]{2}-/, '');
    return x ? x.replace(/[^A-Za-z]/g, '').slice(0, 2).toUpperCase() || '#' : 'Me';
  }
  function preview(s) {
    if (s.text.startsWith('upi://')) { const u = E.parseUPI(s.text); return u ? `Pay ${u.pn || u.pa}${u.am ? ' · ' + rupees(u.am) : ''}${u.kind === 'mandate' ? ' · AutoPay' : ''}` : s.text; }
    return s.text;
  }
  function home() {
    const rec = state.history.map((h, i) => `<li><button class="msg" data-h="${i}">
        <span class="mx"><b>${esc(h.sender || (h.raw.startsWith('upi://') ? 'UPI QR' : 'Pasted message'))}</b><span>${esc(h.raw)}</span></span>
        <span class="tag ${h.verdict}">${{ scam: 'Scam', careful: 'Careful', safe: 'No signs' }[h.verdict]}</span></button></li>`).join('');
    render(`
      <div class="abar"><span class="t"><img src="icon.svg" alt="">Satark</span><span class="cap">On this phone</span></div>
      <h3 class="hello">Is something worrying you?</h3>
      <p class="sub">Show it to Satark before you pay, reply or click.</p>
      <form class="compose" id="compose">
        <label for="msg">Paste the message or UPI link</label>
        <textarea id="msg" rows="3" placeholder="e.g. Your account will be blocked today…">${esc(state.draft)}</textarea>
        <div class="meta"><label for="sender">From</label><input id="sender" placeholder="Sender, if shown (optional)" value="${esc(state.sender)}" autocomplete="off"></div>
        <button class="btn main" type="submit">${icon('shield-check')}Check it</button>
      </form>
      <div class="quick">
        <button class="q" data-go="scan"><span>${icon('qr-code')}</span>Scan a QR</button>
        <button class="q" data-go="say"><span>${icon('microphone')}</span>Say it</button>
        <button class="q" data-go="shot"><span>${icon('image-square')}</span>Screenshot</button>
      </div>
      <div class="listh"><span class="cap">Messages to try</span></div>
      <ul class="inbox">${SAMPLES.map(s => `<li><button class="msg" data-sample="${s.id}">
        <span class="av ${s.text.startsWith('upi://') ? 'qr' : ''}">${esc(initials(s))}</span>
        <span class="mx"><b>${esc(s.sender || s.label)}</b><span>${esc(preview(s))}</span></span></button></li>`).join('')}</ul>
      ${rec ? `<div class="listh"><span class="cap">Your recent checks</span><button data-act="clear">Clear</button></div><ul class="inbox">${rec}</ul>` : ''}
      <div class="trust"><label for="trusted">Trusted person</label><input id="trusted" value="${esc(state.trusted)}" maxlength="16" autocomplete="off"></div>`);
    $('#compose').onsubmit = e => { e.preventDefault(); const t = $('#msg').value; if (!t.trim()) { $('#msg').focus(); return; } run(t, $('#sender').value.trim()); };
    $('#msg').oninput = e => { state.draft = e.target.value; };
    $('#sender').oninput = e => { state.sender = e.target.value; };
    $('#trusted').oninput = e => { state.trusted = e.target.value.trim() || 'Rahul'; localStorage.setItem('satark.trusted', state.trusted); };
  }

  /* ---------------- scan / screenshot (QR from camera or image) ---------------- */
  function scan() {
    render(`${bar('Scan a QR')}
      <div class="vf" id="vf"><div class="frame"><div class="line"></div></div><div class="vt" id="vt">Point at the QR code</div></div>
      <div class="stack">
        <button class="btn" data-go="shot">${icon('image-square')}Use a photo or screenshot</button>
      </div>
      <div class="listh"><span class="cap">Or try a sample QR</span></div>
      <ul class="inbox">${SAMPLES.filter(s => s.text.startsWith('upi://')).map(s => `<li><button class="msg" data-sample="${s.id}"><span class="av qr">QR</span><span class="mx"><b>${esc(s.label)}</b><span>${esc(preview(s))}</span></span></button></li>`).join('')}</ul>`);
    startCamera();
  }
  let stream = null, raf = 0;
  async function startCamera() {
    if (!('BarcodeDetector' in window) || !navigator.mediaDevices) { $('#vt').textContent = 'Live scanning needs Chrome on Android. Use a photo below.'; return; }
    try {
      const det = new window.BarcodeDetector({ formats: ['qr_code'] });
      stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } });
      const v = document.createElement('video'); v.playsInline = true; v.muted = true; v.srcObject = stream; await v.play();
      const vf = $('#vf'); if (!vf) return stopCamera(); vf.prepend(v);
      const loop = async () => {
        if (!stream) return;
        try { const c = await det.detect(v); if (c.length) { stopCamera(); run(c[0].rawValue, ''); return; } } catch (e) {}
        raf = requestAnimationFrame(loop);
      };
      loop();
    } catch (e) { const vt = $('#vt'); if (vt) vt.textContent = 'No camera access. Use a photo below.'; }
  }
  function stopCamera() { if (stream) { stream.getTracks().forEach(t => t.stop()); stream = null; } cancelAnimationFrame(raf); }

  function decodeImage(file) {
    return new Promise(res => {
      const img = new Image();
      img.onload = () => {
        const s = Math.min(1, 1400 / Math.max(img.width, img.height));
        const c = document.createElement('canvas'); c.width = img.width * s; c.height = img.height * s;
        const x = c.getContext('2d'); x.drawImage(img, 0, 0, c.width, c.height);
        const d = x.getImageData(0, 0, c.width, c.height);
        const r = window.jsQR ? window.jsQR(d.data, c.width, c.height) : null;
        URL.revokeObjectURL(img.src); res(r ? r.data : null);
      };
      img.onerror = () => res(null);
      img.src = URL.createObjectURL(file);
    });
  }
  function shot() {
    stopCamera();
    render(`${bar('Screenshot')}
      <h3 class="hello" style="font-size:26px">Show Satark a screenshot or photo</h3>
      <p class="sub">If it has a UPI QR code, Satark reads it right here. Nothing is uploaded.</p>
      <div class="stack" style="margin-top:18px">
        <label class="btn main" for="pick">${icon('image-square')}Choose an image</label>
        <input id="pick" type="file" accept="image/*" hidden>
      </div>
      <p class="note" id="shotNote">Reading the text in a screenshot (OCR) happens on the phone in the Android app. Here, paste the text on the home screen instead.</p>`);
    $('#pick').onchange = async e => {
      const f = e.target.files[0]; if (!f) return;
      $('#shotNote').textContent = 'Reading the image…';
      const data = await decodeImage(f);
      if (data) run(data, '');
      else $('#shotNote').textContent = 'No QR code found in that image. For a text screenshot, paste the message on the home screen.';
    };
  }

  /* ---------------- say it ---------------- */
  function say() {
    const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
    render(`${bar('Say it')}
      <p class="sub" style="margin-top:6px">Tell Satark what the caller said, in Hindi or English.</p>
      ${SR ? `<button class="mic" id="mic" aria-label="Start listening">${icon('microphone')}</button>` : ''}
      <label for="heard" class="cap" style="margin-top:${SR ? 8 : 18}px">${SR ? 'What Satark heard' : 'Type what the caller said'}</label>
      <textarea class="heard" id="heard" rows="3" placeholder="He said he's from CBI and I'm under digital arrest…"></textarea>
      <div class="stack"><button class="btn main" id="sayGo">${icon('shield-check')}Check it</button>
        <button class="btn" data-sample="arrest">Try a sample: "digital arrest" call</button></div>
      <p class="note">${SR ? 'In this web prototype, voice uses your browser\'s speech service, which may go online. The Android app turns speech into text on the phone (whisper.cpp).' : 'Voice input runs on the phone in the Android app.'}</p>`);
    $('#sayGo').onclick = () => { const t = $('#heard').value; if (t.trim()) run(t, ''); else $('#heard').focus(); };
    if (!SR) return;
    $('#mic').onclick = () => {
      const r = new SR(); r.lang = state.lang === 'hi' ? 'hi-IN' : 'en-IN'; r.interimResults = true;
      $('#mic').classList.add('live');
      r.onresult = ev => { const t = Array.from(ev.results).map(x => x[0].transcript).join(' '); $('#heard').value = t; if (ev.results[ev.results.length - 1].isFinal) { r.stop(); setTimeout(() => run(t, ''), 400); } };
      r.onerror = () => { $('#mic').classList.remove('live'); $('#heard').placeholder = 'Could not hear that. Type it instead.'; };
      r.onend = () => { const m = $('#mic'); if (m) m.classList.remove('live'); };
      r.start();
    };
  }

  /* ---------------- check ---------------- */
  function run(text, sender) {
    stopCamera();
    const t0 = performance.now();
    const res = E.check(text, sender);
    res.ms = Math.max(1, Math.round(performance.now() - t0));
    res.text = text; res.sender = sender;
    state.last = res;
    showTrace(res);
    const steps = ['Reading it', `Checking ${res.checked} scam signs`, 'Writing it in plain words'];
    render(`<div class="abar"><span class="t"><img src="icon.svg" alt="">Satark</span></div>
      <div class="checking" role="status"><div class="shieldpulse">${icon('shield-check')}</div>${steps.map((s, i) => `<div class="ck" id="ck${i}"><i></i>${s}</div>`).join('')}</div>`);
    const T = 320;
    steps.forEach((_, i) => {
      setTimeout(() => { const el = $('#ck' + i); if (el) el.className = 'ck on'; }, i * T);
      setTimeout(() => { const el = $('#ck' + i); if (el) el.className = 'ck done'; }, i * T + T - 40);
    });
    setTimeout(() => { verdict(res); buzz(res.verdict); }, steps.length * T + 120);
    state.history = [{ raw: text, sender, verdict: res.verdict }].concat(state.history.filter(h => h.raw !== text)).slice(0, 5); save();
    state.draft = ''; state.sender = '';
  }

  function keyFor(res) {
    if (res.verdict === 'scam') return res.upi || res.all.some(h => h.id === 'collect') ? 'scam_qr' : 'scam';
    if (res.verdict === 'careful' && res.all.some(h => h.id === 'mandate')) return 'mandate';
    return res.verdict;
  }
  function reasonText(h, res, L) {
    const u = res.upi || {};
    const d = { bank: h.data && h.data.claimed, raw: h.data && h.data.raw, pa: u.pa, am: u.am != null ? Number(u.am).toLocaleString('en-IN') : '', recur: L.recur[(u.recur || '').toLowerCase()] || L.recur[''] };
    return fill(L.r[h.id] || L.r.safe_1, d);
  }

  function verdict(res) {
    const L = S[state.lang], k = keyFor(res), v = res.verdict, name = state.trusted;
    const reasons = v === 'safe' ? [L.r.safe_1, L.r.safe_2, L.r.safe_3] : res.reasons.map(h => reasonText(h, res, L));
    const isPay = !!res.upi || res.all.some(h => h.id === 'collect');
    const acts = v === 'scam'
      ? `<button class="btn main" data-act="call">${icon('phone-call')}${esc(fill(L.act.call, { name }))}</button>
         <div class="two"><button class="btn" data-act="report">${L.act.report}</button><button class="btn" data-go="home">${isPay ? L.act.dontpay : L.act.block}</button></div>`
      : v === 'careful'
      ? `<button class="btn main" data-act="call">${icon('phone-call')}${esc(fill(L.act.ask, { name }))}</button>
         <div class="two"><button class="btn" data-go="home">${k === 'mandate' ? L.act.cancel : L.act.dontpay}</button><button class="btn" data-act="report">${L.act.report}</button></div>`
      : `<button class="btn main" data-go="home">${L.act.ok}</button>`;
    const u = res.upi;
    const from = u ? (u.kind === 'mandate' ? 'AutoPay request' : 'UPI QR') : (res.sender || 'The message');
    const body = u ? `Pay to <b>${esc(u.pa)}</b>${u.pn ? ' · ' + esc(u.pn) : ''}${u.am ? ' · <b>' + rupees(u.am) + '</b>' : ''}` : esc(res.text);
    const long = !u && res.text.length > 140;
    const canSpeak = 'speechSynthesis' in window && !!voiceFor(state.lang);
    const or = state.lang === 'or' ? ' or' : '';
    render(`
      <div class="vtop ${v}">
        ${bar('', 'home', `<div class="lang" role="group" aria-label="Language">${['en', 'hi', 'or'].map(l => `<button data-lang="${l}" class="${l === state.lang ? 'on' : ''}" aria-pressed="${l === state.lang}" lang="${l}">${{ en: 'EN', hi: 'हिं', or: 'ଓଡ଼ି' }[l]}</button>`).join('')}</div>`)}
        <h3 class="verdict${or}" lang="${state.lang}">${L.head[k]}</h3>
        <p class="vsub${or}" lang="${state.lang}">${L.sub[k]}</p>
        ${canSpeak ? `<button class="listen${or}" data-act="speak">${icon('speaker-high')}${L.listen}</button>` : ''}
      </div>
      <div class="quote" id="quote"><span class="q-from">${esc(from)}</span><span class="q-body">${body}</span>${long ? '<button data-act="more">Show all</button>' : ''}</div>
      <div class="sec cap${or}" lang="${state.lang}">${L.why[v]}</div>
      <ol class="rs${or}" lang="${state.lang}">${reasons.map((r, i) => `<li><span class="n">${i + 1}</span><span>${esc(r)}</span></li>`).join('')}</ol>
      <div class="acts${or}" lang="${state.lang}">${acts}<div class="mini">${L.checkedIn} ${res.ms} ms · ${L.nothing}</div></div>`);
  }

  function calling() {
    const name = state.trusted;
    render(`<div class="calling" role="status">
        <div class="ring">${icon('phone-call')}</div>
        <h3>Calling ${esc(name)}…</h3>
        <p class="sub">Satark also sends ${esc(name)} exactly what you saw.</p>
        <p class="note">In the app this is a real phone call. Here, we show what lands on ${esc(name)}'s phone.</p>
      </div>`);
    clearTimeout(calling.t); calling.t = setTimeout(family, 2200);
  }

  function family() {
    const res = state.last, L = S.en, name = state.trusted, k = keyFor(res);
    const saw = res.upi ? `Pay ${res.upi.pa}${res.upi.am ? ' ' + rupees(res.upi.am) : ''}` : res.text;
    const top = res.reasons[0] ? reasonText(res.reasons[0], res, L) : '';
    render(`${bar(`${esc(name)}'s phone`)}
      <span class="devlabel">${icon('eye', 'ic sm')}What ${esc(name)} sees</span>
      <div class="notif"><img src="icon.svg" alt=""><div><b>Satark · Maa needs you</b><p>Maa asked you to check something before she pays.</p></div></div>
      <h3 class="gt">${res.verdict === 'scam' ? 'Maa nearly fell for a scam.' : 'Maa wants your opinion.'}</h3>
      <p class="sub">${res.verdict === 'scam' ? 'She stopped. Nothing was paid.' : 'Nothing has been paid yet.'}</p>
      <div class="quote"><span class="q-from">What she saw</span><span class="q-body">${esc(saw)}</span></div>
      <div class="told"><b>Satark told her</b>${L.head[k]} ${esc(top)}</div>
      <div class="acts"><button class="btn main" data-go="home">${icon('phone')}Call Maa back</button><button class="btn" data-act="report">Report on 1930</button>
        <div class="mini">Sent only because she tapped "${esc(fill(L.act.call, { name }))}"</div></div>`);
  }

  function report() {
    render(`${bar('Report')}
      <h3 class="hello" style="font-size:28px">Report it on 1930</h3>
      <p class="sub">The national cyber-crime helpline. If money has already gone, call within the first hour: banks can often freeze it.</p>
      <div class="quote"><span class="q-from">Ready to read out on the call</span><span class="q-body">${state.last ? esc((state.last.sender ? state.last.sender + ': ' : '') + state.last.text) : ''}</span></div>
      <div class="acts"><a class="btn main" href="tel:1930">${icon('phone')}Call 1930</a><a class="btn" href="https://cybercrime.gov.in" target="_blank" rel="noopener">Report at cybercrime.gov.in</a></div>`);
  }

  /* ---------------- voice + haptics ---------------- */
  function speak() {
    const L = S[state.lang], res = state.last, k = keyFor(res), voice = voiceFor(state.lang);
    if (!res || !voice) return;
    const rs = res.verdict === 'safe' ? [L.r.safe_1, L.r.safe_2] : res.reasons.map(h => reasonText(h, res, L));
    const u = new SpeechSynthesisUtterance([L.head[k], L.sub[k]].concat(rs).join(' '));
    u.voice = voice; u.lang = voice.lang; u.rate = 0.92;
    speechSynthesis.cancel(); speechSynthesis.speak(u);
  }
  function buzz(v) { if (navigator.vibrate) navigator.vibrate(v === 'scam' ? [90, 70, 90, 70, 260] : v === 'careful' ? [120, 90, 120] : [40]); }

  /* ---------------- engine trace (beside the phone) ---------------- */
  function showTrace(res) {
    const items = [];
    if (res.upi) items.push(`<li><span class="pill info">decoded</span><span>UPI ${res.upi.kind}: pay <code>${esc(res.upi.pa)}</code>${res.upi.am ? ' · ' + rupees(res.upi.am) : ''}${res.upi.recur ? ' · ' + esc(res.upi.recur) : ''}</span></li>`);
    res.all.forEach(h => items.push(`<li><span class="pill ${h.w}">${h.w === 'hard' ? 'proof' : 'warning'}</span><span><code>${h.id}</code> ${esc(reasonText(h, res, S.en))}</span></li>`));
    if (!res.all.length) items.push('<li><span class="pill info">clear</span><span>None of the scam signs matched.</span></li>');
    const hard = res.all.filter(h => h.w === 'hard').length, soft = res.all.length - hard;
    items.push(`<li><span class="pill info">verdict</span><span><b>${res.verdict}</b>: ${hard} proof, ${soft} warning, ${res.checked} signs checked in ${res.ms} ms</span></li>`);
    $('#traceList').innerHTML = items.join(''); $('#traceEmpty').hidden = true;
  }

  /* ---------------- wiring ---------------- */
  view.addEventListener('click', e => {
    const t = e.target.closest('[data-go],[data-sample],[data-lang],[data-act],[data-h]');
    if (!t) return;
    if (t.dataset.go) { stopCamera(); clearTimeout(calling.t); ({ home, scan, say, shot })[t.dataset.go](); }
    else if (t.dataset.sample) { const s = SAMPLES.find(x => x.id === t.dataset.sample); run(s.text, s.sender); }
    else if (t.dataset.lang) { state.lang = t.dataset.lang; verdict(state.last); }
    else if (t.dataset.h) { const h = state.history[+t.dataset.h]; run(h.raw, h.sender || ''); }
    else ({ call: calling, report, speak, clear: () => { state.history = []; save(); home(); }, more: () => { $('#quote').classList.add('open'); t.remove(); } })[t.dataset.act]();
  });
  home();
})();
