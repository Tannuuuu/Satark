(function () {
  'use strict';
  const S = window.SATARK_STRINGS, E = window.SatarkEngine, SAMPLES = window.SATARK_SAMPLES;
  const $ = (s, r = document) => r.querySelector(s);
  const view = $('#view');
  const state = { lang: 'en', last: null, history: load() };

  const ICON = {
    msg: '<svg viewBox="0 0 24 24"><path d="M4 5h16v11H8l-4 4z"/></svg>',
    qr: '<svg viewBox="0 0 24 24"><rect x="3" y="3" width="7" height="7"/><rect x="14" y="3" width="7" height="7"/><rect x="3" y="14" width="7" height="7"/><path d="M14 14h3v3h-3zM20 14v7M14 20h3"/></svg>',
    mic: '<svg viewBox="0 0 24 24"><rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v3"/></svg>',
    img: '<svg viewBox="0 0 24 24"><rect x="3" y="4" width="18" height="16" rx="2"/><circle cx="9" cy="10" r="2"/><path d="M21 16l-5-5-9 9"/></svg>',
    speak: '<svg viewBox="0 0 24 24"><path d="M4 9v6h4l5 4V5L8 9zM17 9a4 4 0 0 1 0 6"/></svg>',
  };

  function load() { try { return JSON.parse(localStorage.getItem('satark.history') || '[]'); } catch (e) { return []; } }
  function save() { try { localStorage.setItem('satark.history', JSON.stringify(state.history.slice(0, 6))); } catch (e) {} }
  const trusted = () => ($('#trusted').value.trim() || 'Rahul');
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const fill = (t, d) => t.replace(/\{(\w+)\}/g, (_, k) => (d[k] != null ? d[k] : ''));
  function render(html) { view.innerHTML = html; view.style.animation = 'none'; void view.offsetWidth; view.style.animation = ''; }

  function tick() { const d = new Date(); $('#clock').textContent = d.getHours() + ':' + String(d.getMinutes()).padStart(2, '0'); }
  tick(); setInterval(tick, 30000);

  /* ---------------- screens ---------------- */
  function home() {
    const rec = state.history.length ? state.history.map((h, i) =>
      `<div class="ri" data-h="${i}"><span class="t">${esc(h.text)}</span><span class="tagv ${h.verdict}">${{ scam: 'Scam', careful: 'Careful', safe: 'Safe' }[h.verdict]}</span></div>`).join('')
      : '<div class="ri" style="cursor:default"><span class="t">Nothing checked yet.</span></div>';
    render(`
      <div class="ah"><span>Satark</span><span>On this phone</span></div>
      <div class="home-title">Is something worrying you?</div>
      <div class="home-sub">Show it to Satark. You'll get a clear answer in seconds.</div>
      <div class="tiles">
        <button class="tile" data-go="paste">${ICON.msg}<b>A message</b><span>SMS or WhatsApp</span></button>
        <button class="tile" data-go="scan">${ICON.qr}<b>Scan a QR</b><span>Before you pay</span></button>
        <button class="tile" data-go="say">${ICON.mic}<b>Say it</b><span>What the caller said</span></button>
        <button class="tile" data-go="shot">${ICON.img}<b>Screenshot</b><span>Any app</span></button>
      </div>
      <div class="recent"><div class="rl">Recent checks</div>${rec}</div>
      <div class="trusted">Trusted person: <b>${esc(trusted())}</b> · Helpline 1930</div>`);
  }

  function scan() {
    render(`
      <div class="ah"><button class="back-btn" data-go="home">‹ Back</button><span>Scan a QR</span></div>
      <div class="scan">
        <div class="vf" id="vf"><div class="frame"><div class="line"></div></div><div class="vt" id="vt">Point at the QR code</div></div>
        <div class="sec">Or try a sample QR</div>
        <div class="samples">
          ${SAMPLES.filter(s => s.text.startsWith('upi://')).map(s => `<button data-sample="${s.id}">${esc(s.label)}<small>${esc(s.text)}</small></button>`).join('')}
        </div>
      </div>`);
    startCamera();
  }

  let stream = null, raf = 0;
  async function startCamera() {
    if (!('BarcodeDetector' in window) || !navigator.mediaDevices) { $('#vt').textContent = 'Camera scanning runs in the Android app. Pick a sample below.'; return; }
    try {
      const det = new window.BarcodeDetector({ formats: ['qr_code'] });
      stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } });
      const v = document.createElement('video'); v.playsInline = true; v.muted = true; v.srcObject = stream; await v.play();
      $('#vf').prepend(v);
      const loop = async () => {
        if (!stream) return;
        try { const c = await det.detect(v); if (c.length) { stopCamera(); run(c[0].rawValue, ''); return; } } catch (e) {}
        raf = requestAnimationFrame(loop);
      };
      loop();
    } catch (e) { $('#vt').textContent = 'No camera here. Pick a sample below.'; }
  }
  function stopCamera() { if (stream) { stream.getTracks().forEach(t => t.stop()); stream = null; } cancelAnimationFrame(raf); }

  function say() {
    const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
    render(`
      <div class="ah"><button class="back-btn" data-go="home">‹ Back</button><span>Say it</span></div>
      <div class="say">
        <div class="home-sub" style="margin-top:14px">Tell Satark what the caller said, in Hindi or English.</div>
        <button class="mic" id="mic" aria-label="Start listening">${ICON.mic}</button>
        <div class="heard" id="heard">${SR ? 'Tap the mic and speak.' : 'Voice input runs in the Android app. Type what you heard on the left, or try the sample below.'}</div>
        <div class="samples"><button data-sample="arrest">"He says I'm under digital arrest"<small>sample</small></button></div>
      </div>`);
    if (!SR) return;
    $('#mic').onclick = () => {
      const r = new SR(); r.lang = state.lang === 'hi' ? 'hi-IN' : 'en-IN'; r.interimResults = true;
      $('#mic').classList.add('live'); $('#heard').textContent = 'Listening…';
      r.onresult = ev => { const t = Array.from(ev.results).map(x => x[0].transcript).join(' '); $('#heard').textContent = t; if (ev.results[ev.results.length - 1].isFinal) { r.stop(); setTimeout(() => run(t, ''), 300); } };
      r.onerror = () => { $('#mic').classList.remove('live'); $('#heard').textContent = 'Could not hear that. Try again, or type it on the left.'; };
      r.onend = () => $('#mic').classList.remove('live');
      r.start();
    };
  }

  function shot() {
    const inp = document.createElement('input'); inp.type = 'file'; inp.accept = 'image/*';
    inp.onchange = async () => {
      const f = inp.files[0]; if (!f) return;
      if ('BarcodeDetector' in window) {
        try { const bmp = await createImageBitmap(f); const c = await new window.BarcodeDetector({ formats: ['qr_code'] }).detect(bmp); if (c.length) return run(c[0].rawValue, ''); } catch (e) {}
      }
      render(`<div class="ah"><button class="back-btn" data-go="home">‹ Back</button><span>Screenshot</span></div>
        <div class="home-title" style="font-size:24px">Screenshots are read on the phone in the Android app.</div>
        <div class="home-sub">In this web prototype, paste the text from the screenshot on the left and tap Ask Satark.</div>`);
    };
    inp.click();
  }

  function paste() { $('#msg').focus(); $('#msg').scrollIntoView({ behavior: 'smooth', block: 'center' }); }

  /* ---------------- check + verdict ---------------- */
  function run(text, sender) {
    if (!String(text).trim()) { paste(); return; }
    stopCamera();
    const t0 = performance.now();
    const res = E.check(text, sender);
    res.ms = Math.max(1, Math.round(performance.now() - t0));
    res.text = text; res.sender = sender;
    state.last = res;
    showTrace(res);
    const steps = ['Reading it', 'Checking ' + (res.checked) + ' scam signs', 'Writing it in plain words'];
    render(`<div class="ah"><span>Satark</span><span>Checking</span></div><div class="checking">${steps.map((s, i) => `<div class="ck" id="ck${i}"><i></i>${s}</div>`).join('')}</div>`);
    const stepT = 330;
    steps.forEach((_, i) => {
      setTimeout(() => { const el = $('#ck' + i); if (el) el.className = 'ck on'; }, i * stepT);
      setTimeout(() => { const el = $('#ck' + i); if (el) el.className = 'ck done'; }, i * stepT + stepT - 40);
    });
    setTimeout(() => { verdict(res); buzz(res.verdict); }, steps.length * stepT + 120);
    state.history.unshift({ text: (sender ? sender + ' · ' : '') + text, verdict: res.verdict, sender, raw: text });
    state.history = state.history.slice(0, 6); save();
  }

  function keyFor(res) {
    if (res.verdict === 'scam') return res.upi || res.all.some(h => h.id === 'collect') ? 'scam_qr' : 'scam';
    if (res.verdict === 'careful' && res.all.some(h => h.id === 'mandate')) return 'mandate';
    return res.verdict;
  }

  function reasonText(h, res, L) {
    const u = res.upi || {};
    const d = { bank: h.data && h.data.claimed, raw: h.data && h.data.raw, pa: u.pa, am: u.am != null ? u.am.toLocaleString('en-IN') : '', recur: L.recur[(u.recur || '').toLowerCase()] || L.recur[''] };
    return fill(L.r[h.id] || h.id, d);
  }

  function verdict(res) {
    const L = S[state.lang], k = keyFor(res), v = res.verdict, name = trusted();
    let reasons = res.reasons.map(h => reasonText(h, res, L));
    if (v === 'safe') reasons = [L.r.safe_1, L.r.safe_2, L.r.safe_3];
    const isPay = !!res.upi || res.all.some(h => h.id === 'collect');
    const acts = v === 'scam'
      ? `<button class="a main" data-act="family">${esc(fill(L.act.call, { name }))}</button>
         <div class="two"><button class="a" data-act="report">${L.act.report}</button><button class="a" data-act="home">${isPay ? L.act.dontpay : L.act.block}</button></div>`
      : v === 'careful'
      ? `<button class="a main" data-act="family">${esc(fill(L.act.ask, { name }))}</button>
         <div class="two"><button class="a" data-act="home">${k === 'mandate' ? L.act.cancel : L.act.dontpay}</button><button class="a" data-act="report">${L.act.report}</button></div>`
      : `<button class="a main" data-act="home">${L.act.ok}</button>`;
    const source = res.upi ? `Pay to <b>${esc(res.upi.pa)}</b>${res.upi.pn ? ' · ' + esc(res.upi.pn) : ''}${res.upi.am ? ' · <b>₹' + res.upi.am.toLocaleString('en-IN') + '</b>' : ''}${res.upi.kind === 'mandate' ? ' · AutoPay' : ''}`
      : `${res.sender ? '<b>' + esc(res.sender) + '</b> · ' : ''}${esc(res.text)}`;
    render(`
      <div class="ah"><button class="back-btn" data-go="home">‹ Home</button>
        <div class="lang">${['en', 'hi', 'or'].map(l => `<button data-lang="${l}" class="${l === state.lang ? 'on' : ''}">${{ en: 'EN', hi: 'हिं', or: 'ଓଡ଼ି' }[l]}</button>`).join('')}</div></div>
      <div class="verdict ${v}">${L.head[k]}</div>
      <div class="vsub">${L.sub[k]}</div>
      <button class="listen" data-act="speak">${ICON.speak}${L.listen}</button>
      <div class="quote">${source}</div>
      <div class="sec">${L.why[v]}</div>
      <div class="rs">${reasons.map((r, i) => `<div><span class="n">${i + 1}</span><span>${esc(r)}</span></div>`).join('')}</div>
      <div class="acts">${v === 'safe' ? '' : `<div class="sec">${L.todo}</div>`}${acts}<div class="mini">${L.checkedIn} · ${res.ms} ms · ${L.nothing}</div></div>`);
  }

  function family() {
    const res = state.last, L = S.en, name = trusted(), k = keyFor(res);
    render(`
      <div class="ah"><span>${esc(name)}'s phone</span><span>Satark</span></div>
      <div class="guard">
        <div class="notif"><div class="from">SATARK · FROM MAA</div><div style="font-size:13.5px;margin-top:4px">Maa asked you to check something before she pays.</div></div>
        <div class="gt">${res.verdict === 'scam' ? 'Maa nearly fell for a scam.' : 'Maa wants your opinion.'}</div>
        <div class="vsub">${res.verdict === 'scam' ? 'She stopped. Nothing was paid.' : 'Nothing has been paid yet.'}</div>
        <div class="quote">What she saw: ${res.upi ? 'Pay ' + esc(res.upi.pa) + (res.upi.am ? ' ₹' + res.upi.am.toLocaleString('en-IN') : '') : esc(res.text)}</div>
        <div class="okbox"><b>SATARK TOLD HER</b><div style="margin-top:3px">${L.head[k]} ${esc(reasonText(res.reasons[0] || { id: 'safe_1' }, res, L))}</div></div>
        <div class="acts"><button class="a main" data-act="home">Call Maa now</button><button class="a" data-act="report">Report on 1930</button>
          <div class="mini">Sent only because she tapped "${esc(fill(S[state.lang].act.call, { name }))}"</div></div>
      </div>`);
  }

  function report() {
    render(`<div class="ah"><button class="back-btn" data-go="home">‹ Home</button><span>Report</span></div>
      <div class="home-title" style="font-size:26px">Report it on 1930</div>
      <div class="home-sub">The national cyber-crime helpline. If money has already gone, call within the first hour: banks can often freeze it.</div>
      <div class="quote" style="max-height:none">Satark has copied the message, sender and time, so you can read them out on the call.</div>
      <div class="acts"><a class="a main" href="tel:1930" style="text-decoration:none">Call 1930</a><a class="a" href="https://cybercrime.gov.in" target="_blank" rel="noopener" style="text-decoration:none">Report at cybercrime.gov.in</a></div>`);
  }

  /* ---------------- voice + haptics ---------------- */
  function speak() {
    if (!('speechSynthesis' in window) || !state.last) return;
    const L = S[state.lang], res = state.last, k = keyFor(res);
    const rs = res.verdict === 'safe' ? [L.r.safe_1, L.r.safe_2] : res.reasons.map(h => reasonText(h, res, L));
    const u = new SpeechSynthesisUtterance([L.head[k], L.sub[k]].concat(rs).join(' '));
    u.lang = { en: 'en-IN', hi: 'hi-IN', or: 'or-IN' }[state.lang]; u.rate = 0.92;
    const v = speechSynthesis.getVoices().find(x => x.lang && x.lang.toLowerCase().startsWith(u.lang.slice(0, 2)));
    if (v) u.voice = v;
    speechSynthesis.cancel(); speechSynthesis.speak(u);
  }
  function buzz(v) { if (navigator.vibrate) navigator.vibrate(v === 'scam' ? [90, 70, 90, 70, 260] : v === 'careful' ? [120, 90, 120] : [40]); }

  /* ---------------- engine trace (left panel) ---------------- */
  function showTrace(res) {
    const items = [];
    if (res.upi) items.push(`<li><span class="pill info">decoded</span><span>UPI ${res.upi.kind}: pay <code>${esc(res.upi.pa)}</code>${res.upi.am ? ' · ₹' + res.upi.am : ''}${res.upi.recur ? ' · ' + esc(res.upi.recur) : ''}</span></li>`);
    res.all.forEach(h => items.push(`<li><span class="pill ${h.w}">${h.w === 'hard' ? 'proof' : 'warning'}</span><span><code>${h.id}</code> · ${esc(reasonText(h, res, S.en))}</span></li>`));
    if (!res.all.length) items.push('<li><span class="pill info">clear</span><span>No scam signs matched.</span></li>');
    items.push(`<li><span class="pill info">verdict</span><span><b>${res.verdict}</b> · ${res.all.filter(h => h.w === 'hard').length} proof, ${res.all.filter(h => h.w === 'soft').length} warning · ${res.ms} ms</span></li>`);
    $('#traceList').innerHTML = items.join(''); $('#trace').hidden = false;
  }

  /* ---------------- wiring ---------------- */
  $('#chips').innerHTML = SAMPLES.map(s => `<button class="chip" data-sample="${s.id}">${esc(s.label)}</button>`).join('');
  document.addEventListener('click', e => {
    const t = e.target.closest('[data-go],[data-sample],[data-lang],[data-act],[data-h]');
    if (!t) return;
    if (t.dataset.go) { stopCamera(); ({ home, scan, say, shot, paste })[t.dataset.go](); }
    else if (t.dataset.sample) {
      const s = SAMPLES.find(x => x.id === t.dataset.sample);
      document.querySelectorAll('.chip').forEach(c => c.classList.toggle('on', c.dataset.sample === s.id));
      $('#sender').value = s.sender; $('#msg').value = s.text; run(s.text, s.sender);
    }
    else if (t.dataset.lang) { state.lang = t.dataset.lang; verdict(state.last); }
    else if (t.dataset.h) { const h = state.history[+t.dataset.h]; run(h.raw || h.text, h.sender || ''); }
    else if (t.dataset.act === 'family') family();
    else if (t.dataset.act === 'report') report();
    else if (t.dataset.act === 'speak') speak();
    else if (t.dataset.act === 'home') home();
  });
  $('#ask').onclick = () => run($('#msg').value, $('#sender').value.trim());
  $('#msg').addEventListener('keydown', e => { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) $('#ask').click(); });
  home();
})();
