import { analyzeSwing, findSwingWindow, BONES, P } from './analysis.js';

{
  const $ = (id) => document.getElementById(id);
  const vid = $('vid'), ov = $('ov'), form = $('form');
  const PHASES = [['address', 'Uppställning'], ['top', 'Toppen'], ['impact', 'Träff'], ['finish', 'Avslut']];
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  let landmarker = null, tsBase = 0, url = null, result = null, fpsUsed = 30, busy = false;
  // Beskärning: manuellt satta gränser, eller fönstret som hittades automatiskt
  const trim = { start: null, end: null, auto: null };
  const fmtS = (t) => t.toFixed(1).replace('.', ',');
  function trimUI() {
    const d = vid.duration || 0;
    const manual = trim.start !== null || trim.end !== null;
    const a = manual ? (trim.start ?? 0) : trim.auto?.start, b = manual ? (trim.end ?? d) : trim.auto?.end;
    $('trimAuto').disabled = !manual;
    if (d && a !== undefined) {
      $('band').hidden = false;
      $('band').style.left = `calc((100% - 16px) * ${a / d})`;
      $('band').style.width = `calc((100% - 16px) * ${(b - a) / d})`;
    } else $('band').hidden = true;
    $('trimTxt').textContent = manual ? `${fmtS(a)} till ${fmtS(b)} s (manuellt)`
      : trim.auto ? `${fmtS(a)} till ${fmtS(b)} s (hittat automatiskt)` : 'Svingen hittas automatiskt';
  }
  $('trimStart').addEventListener('click', () => {
    trim.start = vid.currentTime;
    if (trim.end !== null && trim.end < trim.start + 1) trim.end = null;
    trimUI();
  });
  $('trimEnd').addEventListener('click', () => {
    trim.end = vid.currentTime;
    if (trim.start !== null && trim.start > trim.end - 1) trim.start = null;
    if (trim.end < 1) trim.end = null;
    trimUI();
  });
  $('trimAuto').addEventListener('click', () => { trim.start = trim.end = null; trimUI(); });

  // Kom ihåg hand och längd i den här webbläsaren
  try {
    const saved = JSON.parse(localStorage.getItem('golfsving') || '{}');
    if (saved.hand === 'L') $('handL').checked = true;
    if (saved.height) $('height').value = saved.height;
  } catch {}
  const remember = () => {
    try { localStorage.setItem('golfsving', JSON.stringify({ hand: form.hand.value, height: $('height').value })); } catch {}
  };

  const showErr = (msg) => { $('err').textContent = msg; $('err').hidden = !msg; };
  const progress = (frac, txt) => {
    $('prog').hidden = false;
    $('progBall').style.left = `calc(6px + (100% - 52px) * ${Math.max(0, Math.min(1, frac)).toFixed(3)})`;
    $('progTxt').textContent = txt;
  };

  // Video
  $('file').addEventListener('change', () => {
    const f = $('file').files[0];
    if (!f) return;
    if (url) URL.revokeObjectURL(url);
    url = URL.createObjectURL(f);
    vid.src = url;
    vid.playbackRate = 0.25;
    result = null;
    $('results').hidden = true;
    $('phaseBtns').hidden = true;
    $('lower').hidden = true;
    $('flags').innerHTML = '';
    trim.start = trim.end = trim.auto = null;
    $('empty').hidden = true;
    $('player').hidden = false;
    $('fileLbl').textContent = f.name.length > 34 ? 'Video vald: ' + f.name.slice(0, 30) + '…' : 'Video vald: ' + f.name;
    showErr('');
    $('go').disabled = true;
    $('work').scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start' });
  });
  vid.addEventListener('loadedmetadata', () => {
    $('go').disabled = false;
    trimUI();
    if (vid.duration > 60) showErr('Videon är längre än en minut. Appen letar bara efter svingen i den första minuten, så beskär gärna med knapparna under videon.');
    draw();
  });
  vid.addEventListener('error', () => showErr('Videon gick inte att öppna i webbläsaren. Prova en annan video, eller spela in i formatet "Mest kompatibelt" (Inställningar, Kamera, Format).'));

  $('play').addEventListener('click', () => { if (vid.paused) vid.play().catch(() => {}); else vid.pause(); });
  vid.addEventListener('play', () => { $('play').textContent = 'Paus'; loop(); });
  vid.addEventListener('pause', () => { $('play').textContent = 'Spela'; });
  vid.addEventListener('timeupdate', () => { if (vid.duration) $('seek').value = Math.round((vid.currentTime / vid.duration) * 1000); });
  vid.addEventListener('seeked', draw);
  $('seek').addEventListener('input', () => { if (vid.duration) vid.currentTime = ($('seek').value / 1000) * vid.duration; });
  document.querySelectorAll('.speeds button').forEach((b) => b.addEventListener('click', () => {
    vid.playbackRate = Number(b.dataset.rate);
    document.querySelectorAll('.speeds button').forEach((x) => x.classList.toggle('on', x === b));
  }));
  // Startbilden: på smal skärm visas högra delen av banan med flaggan
  const loop = () => { draw(); if (!vid.paused && !vid.ended) requestAnimationFrame(loop); };
  new ResizeObserver(draw).observe($('vbox'));

  // Ritar skelettet över videon
  function contentRect(el, vw, vh) {
    const W = el.clientWidth, H = el.clientHeight;
    const s = Math.min(W / vw, H / vh);
    return { x: (W - vw * s) / 2, y: (H - vh * s) / 2, s };
  }

  function drawPose(ctx, res, i, ox, oy, s, lw) {
    const pt = (id) => ({ x: ox + res.pts[id][i].x * s, y: oy + res.pts[id][i].y * s });
    // Referenser från uppställningen
    ctx.setLineDash([6 * lw, 6 * lw]);
    ctx.strokeStyle = 'rgba(255,255,255,.85)';
    ctx.lineWidth = 2 * lw;
    ctx.beginPath();
    ctx.arc(ox + res.ref.head.x * s, oy + res.ref.head.y * s, res.ref.headR * s * 1.1, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(ox + res.ref.hip.x * s, oy + res.ref.hip.y * s);
    ctx.lineTo(ox + (res.ref.hip.x + (res.ref.sh.x - res.ref.hip.x) * 1.35) * s, oy + (res.ref.hip.y + (res.ref.sh.y - res.ref.hip.y) * 1.35) * s);
    ctx.stroke();
    ctx.setLineDash([]);
    // Skelett
    ctx.strokeStyle = '#ffcc33';
    ctx.lineWidth = 3.5 * lw;
    ctx.lineCap = 'round';
    for (const [a, b] of BONES) {
      const p = pt(a), q = pt(b);
      ctx.beginPath(); ctx.moveTo(p.x, p.y); ctx.lineTo(q.x, q.y); ctx.stroke();
    }
    // Rygglinje nu
    const hip = { x: (pt(P.lHip).x + pt(P.rHip).x) / 2, y: (pt(P.lHip).y + pt(P.rHip).y) / 2 };
    const sh = { x: (pt(P.lSh).x + pt(P.rSh).x) / 2, y: (pt(P.lSh).y + pt(P.rSh).y) / 2 };
    ctx.strokeStyle = '#ff6b5e';
    ctx.beginPath(); ctx.moveTo(hip.x, hip.y); ctx.lineTo(hip.x + (sh.x - hip.x) * 1.35, hip.y + (sh.y - hip.y) * 1.35); ctx.stroke();
    ctx.fillStyle = '#fff';
    for (const id of [P.nose, P.lSh, P.rSh, P.lEl, P.rEl, P.lWr, P.rWr, P.lHip, P.rHip, P.lKn, P.rKn, P.lAn, P.rAn]) {
      const p = pt(id);
      ctx.beginPath(); ctx.arc(p.x, p.y, 3.5 * lw, 0, Math.PI * 2); ctx.fill();
    }
  }

  function draw() {
    const box = $('vbox');
    const dpr = window.devicePixelRatio || 1;
    const W = box.clientWidth, H = box.clientHeight;
    if (ov.width !== Math.round(W * dpr) || ov.height !== Math.round(H * dpr)) { ov.width = Math.round(W * dpr); ov.height = Math.round(H * dpr); }
    const ctx = ov.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, W, H);
    if (!result || !vid.videoWidth) return;
    const r = contentRect(vid, vid.videoWidth, vid.videoHeight);
    // vid fyller boxen, så rektangeln gäller även canvasen
    const raw = Math.round((vid.currentTime - result.t0) * result.vfps);
    if (raw < -2 || raw > result.n + 1) { $('lower').hidden = true; return; } // utanför det analyserade fönstret
    const i = Math.max(0, Math.min(result.n - 1, raw));
    const s = r.s * (vid.videoWidth / result.W);
    drawPose(ctx, result, i, r.x + (box.clientWidth - vid.clientWidth) / 2, r.y + (box.clientHeight - vid.clientHeight) / 2, s, 1);
    const cur = PHASES.find(([k]) => Math.abs(result.phases[k] - i) <= 1);
    document.querySelectorAll('#phaseBtns button').forEach((b) => b.classList.toggle('on', !!cur && b.dataset.k === cur[0]));
    // Sändningsgrafik: senaste fasen som passerats
    let last = PHASES[0];
    for (const p of PHASES) if (i >= result.phases[p[0]] - 1) last = p;
    $('lowerPhase').textContent = last[1];
    $('lowerInfo').textContent = result.slow > 1 ? `Slow motion ${result.slow}x` : `${vid.currentTime.toFixed(2).replace('.', ',')} s`;
    $('lower').hidden = false;
  }

  // Laddar analysmotorn första gången
  async function ensureLandmarker() {
    if (landmarker) return landmarker;
    progress(0.01, 'Laddar analysmotorn');
    const vision = await import('./vendor/vision_bundle.mjs');
    // Modellen (.task) har ändelsen .wasm för att artifact-servern ska leverera den som en vanlig fil
    const resp = await fetch('vendor/pose_landmarker_full.model.wasm');
    if (!resp.ok) throw new Error('Kunde inte ladda modellen');
    const total = Number(resp.headers.get('content-length')) || 9398198;
    const reader = resp.body.getReader();
    const chunks = [];
    let got = 0;
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      chunks.push(value); got += value.length;
      progress(0.02 + 0.13 * Math.min(1, got / total), `Laddar analysmotorn: ${(got / 1e6).toFixed(1).replace('.', ',')} av ${(total / 1e6).toFixed(1).replace('.', ',')} MB`);
    }
    const buf = new Uint8Array(got);
    let o = 0;
    for (const c of chunks) { buf.set(c, o); o += c.length; }
    progress(0.16, 'Startar analysmotorn');
    const fileset = await vision.FilesetResolver.forVisionTasks(new URL('vendor/wasm', location.href).href.replace(/\/$/, ''));
    const make = (delegate) => vision.PoseLandmarker.createFromOptions(fileset, {
      baseOptions: { modelAssetBuffer: buf, delegate },
      runningMode: 'VIDEO', numPoses: 1,
      minPoseDetectionConfidence: 0.5, minPosePresenceConfidence: 0.5, minTrackingConfidence: 0.5,
    });
    try { landmarker = await make('GPU'); } catch { landmarker = await make('CPU'); }
    return landmarker;
  }

  function seekTo(t) {
    return new Promise((resolve) => {
      if (Math.abs(vid.currentTime - t) < 1e-4 && vid.readyState >= 2) return resolve();
      let done = false;
      const finish = () => { if (!done) { done = true; resolve(); } };
      const onSeeked = () => {
        vid.removeEventListener('seeked', onSeeked);
        if (vid.requestVideoFrameCallback) { vid.requestVideoFrameCallback(finish); setTimeout(finish, 80); } else finish();
      };
      vid.addEventListener('seeked', onSeeked);
      setTimeout(() => { vid.removeEventListener('seeked', onSeeked); finish(); }, 3000);
      vid.currentTime = t;
    });
  }

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (busy || !vid.src) return;
    busy = true;
    remember();
    showErr('');
    $('go').disabled = true;
    try {
      // iOS visar inga bildrutor förrän videon spelats en gång
      try { await vid.play(); vid.pause(); } catch {}
      const lm = await ensureLandmarker();
      const dur = vid.duration;
      // Tidsstämplarna till analysmotorn måste öka och följa bildrutornas avstånd
      const detect = (step) => { tsBase += step; return lm.detectForVideo(vid, Math.round(tsBase)).landmarks?.[0] || null; };
      const speedSel = $('speed').value; // 'auto', '1', '4' eller '8'
      const manual = trim.start !== null || trim.end !== null;
      let k = speedSel === 'auto' ? 1 : Number(speedSel); // slow motion-faktor
      let t0 = manual ? (trim.start ?? 0) : 0;
      let t1 = manual ? (trim.end ?? dur) : Math.min(dur, 30 * k);
      if (speedSel === 'auto' || (!manual && dur > 6)) {
        // Grov sökning efter svingen (och slow motion-faktorn), 8 bildrutor per sekund
        const cf = 8, cStart = manual ? t0 : 0, cEnd = manual ? t1 : Math.min(dur, 120);
        const cn = Math.max(2, Math.floor((cEnd - cStart) * cf));
        const coarse = [];
        for (let i = 0; i < cn; i++) {
          const t = cStart + i / cf;
          await seekTo(t);
          coarse.push({ t, lm: detect(1000 / cf) });
          if (i % 2 === 0) progress(0.18 + 0.22 * (i / cn), `Letar efter svingen: ${fmtS(t)} av ${fmtS(cEnd)} s`);
        }
        const w = findSwingWindow(coarse, vid.videoWidth, vid.videoHeight, cf, dur, speedSel === 'auto' ? 'auto' : k);
        if (w) {
          k = w.slow;
          if (!manual) { t0 = w.start; t1 = w.end; trim.auto = { start: t0, end: t1 }; trimUI(); }
        } else if (!manual) { t1 = Math.min(dur, 30 * k); }
      }
      const span = Math.max(0.5, t1 - t0);
      // Bildrutor att analysera: tätt i normal video, varje bildruta i slow motion (ca 120 verkliga per sekund)
      let vfps = k === 1 ? (span <= 10 ? 60 : Math.max(15, Math.floor(600 / span))) : Math.max(10, Math.round(120 / k));
      if (span * vfps > 900) vfps = Math.max(8, Math.floor(900 / span));
      fpsUsed = vfps;
      const n = Math.floor(span * vfps);
      const frames = [];
      for (let i = 0; i < n; i++) {
        const t = t0 + i / vfps;
        await seekTo(t);
        frames.push({ t, lm: detect(1000 / vfps) });
        if (i % 3 === 0) progress(0.4 + 0.56 * (i / n), `Analyserar svingen: bildruta ${i + 1} av ${n}`);
      }
      const opts = {
        W: vid.videoWidth, H: vid.videoHeight, fps: vfps * k,
        hand: form.hand.value, view: form.view.value, heightCm: $('height').value, outcome: $('outcome').value,
      };
      let res = analyzeSwing(frames, opts);
      // Ser nedsvingen för långsam ut trots normal hastighet: räkna om som slow motion
      if (res.ok && speedSel === 'auto' && k === 1) {
        const down = res.times.impact - res.times.top;
        if (down > 0.6) {
          k = down < 1.6 ? 4 : 8;
          res = analyzeSwing(frames, { ...opts, fps: vfps * k });
        }
      }
      if (res.ok) res.slow = k;
      if (!res.ok) { showErr(res.error); $('prog').hidden = true; return; }
      result = res;
      res.t0 = t0;
      res.vfps = fpsUsed;
      progress(0.97, 'Tar fram bilder av faserna');
      if (res.slow > 1) document.querySelector('.speeds [data-rate="1"]').click();
      await renderResults(res);
      $('prog').hidden = true;
      await seekTo(res.times.address);
      draw();
      $('results').scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start' });
    } catch (err) {
      console.error(err);
      showErr('Analysen kunde inte köras i den här webbläsaren. Prova Safari eller Chrome i senaste versionen. (' + (err?.message || err) + ')');
      $('prog').hidden = true;
    } finally {
      busy = false;
      $('go').disabled = false;
    }
  });

  async function renderResults(res) {
    // Fasknappar under videon
    $('phaseBtns').innerHTML = PHASES.map(([k, name]) => `<button type="button" data-k="${k}">${name}</button>`).join('');
    $('phaseBtns').hidden = false;
    $('phaseBtns').querySelectorAll('button').forEach((b) => b.addEventListener('click', () => { vid.pause(); vid.currentTime = res.times[b.dataset.k]; }));

    // Bilder av faserna
    const tw = 480, th = Math.round((tw * res.H) / res.W);
    $('thumbs').innerHTML = PHASES.map(([k, name]) => `<button type="button" class="thumb" data-k="${k}"><canvas width="${tw}" height="${th}"></canvas><span>${name}</span><small>${res.times[k].toFixed(2).replace('.', ',')} s</small></button>`).join('');
    for (const [k] of PHASES) {
      await seekTo(res.times[k]);
      const c = $('thumbs').querySelector(`[data-k="${k}"] canvas`);
      const ctx = c.getContext('2d');
      ctx.drawImage(vid, 0, 0, tw, th);
      drawPose(ctx, res, res.phases[k], 0, 0, tw / res.W, tw / 360);
    }
    $('thumbs').querySelectorAll('.thumb').forEach((b) => b.addEventListener('click', () => {
      vid.pause(); vid.currentTime = res.times[b.dataset.k];
      $('stage').scrollIntoView({ block: 'center' });
    }));

    // Flaggor på tidslinjen
    $('flags').innerHTML = PHASES.map(([k, name]) => `<i style="left:${(res.times[k] / vid.duration) * 100}%" title="${name}"></i>`).join('');

    // Scorekort: varje mått är ett hål med par 4
    const strokes = { good: 0, ok: 1, bad: 2 };
    const over = res.metrics.reduce((s, m) => s + (strokes[m.status] ?? 0), 0);
    const count = (st) => res.metrics.filter((m) => m.status === st).length;
    const viewTxt = res.view === 'front' ? 'framifrån' : 'bakifrån';
    const handTxt = res.hand === 'R' ? 'högerhänt' : 'vänsterhänt';
    $('totalScore').textContent = over ? `+${over}` : '±0';
    $('totalTxt').textContent = `på ${res.metrics.length} hål`;
    $('parShare').textContent = `${count('good')} av ${res.metrics.length} hål på par (${Math.round((count('good') / res.metrics.length) * 100)} %)`;
    $('boardTitle').textContent = over ? `${over} över par` : 'Par på alla hål';
    const parts = [[count('good'), 'par'], [count('ok'), 'bogey'], [count('bad'), 'dubbelbogey']].filter(([c]) => c).map(([c, w]) => `${c} ${w}`);
    const slowTxt = res.slow > 1 ? `, slow motion ${res.slow}x${$('speed').value === 'auto' ? ' (avkänt)' : ''}` : '';
    $('metaLine').textContent = `${parts.join(', ')}. Filmad ${viewTxt}${$('viewA').checked ? ' (avkänt)' : ''}${slowTxt}, ${handTxt}, ${$('height').value} cm lång.`;

    const first = res.metrics.find((m) => m.status !== 'good');
    const flagIcon = '<svg viewBox="0 0 36 36" aria-hidden="true"><path d="M11 32V5" stroke="#fff" stroke-width="3"/><path d="M12 5l17 6-17 6z" fill="#ffd23f"/><ellipse cx="11" cy="32" rx="7" ry="2" fill="#ffffff70"/></svg>';
    $('focus').innerHTML = `<div class="badge">${flagIcon}</div><div>
      <h3>Caddiens råd</h3>
      ${first ? `<h2>Börja med ${esc(first.name.toLowerCase())}</h2><p>${esc(first.summary)}</p>${first.drill ? `<div class="range"><b>På rangen</b>${esc(first.drill)}</div>` : ''}`
        : `<h2>Snyggt, inga tydliga fel</h2><p>Alla mått ligger där de brukar för bra slag. Filma gärna från den andra vinkeln också, så ser du fler delar av svingen.</p>`}
    </div>`;
    $('warn').hidden = !res.warnings.length;
    $('warn').innerHTML = res.warnings.map((w) => `<p>${esc(w)}</p>`).join('');

    const outcome = $('outcome').value;
    const linkTxt = { slice: 'din slice', hook: 'din hook', topp: 'toppade slag', duff: 'duffen', kort: 'korta slag' }[outcome];
    const SYM = { good: 'par', ok: 'bogey', bad: 'dbl' };
    const LABEL = { good: 'Par', ok: 'Bogey', bad: 'Dubbelbogey' };
    const fmt = (v) => String(r1(v)).replace('.', ',');
    const r1 = (v) => Math.round(v * 10) / 10;
    const unitTxt = (u) => (u === ':1' ? '' : u === '°' || u === '%' ? u : ' ' + u);
    const val = (v, m) => (m.unit === ':1' ? `${fmt(v)} : 1` : m.unit === '%' ? `${fmt(v)} %` : `${fmt(v)}${unitTxt(m.unit)}`);
    // Värde med riktningsord, till exempel "4 cm mot målet"
    const wd = (v, m) => {
      if (!m.words) return val(v, m);
      const [p, n] = m.words, w = v >= 0 ? p : n;
      return `${fmt(Math.abs(v))}${w.startsWith('°') ? '' : ' '}${w}`;
    };
    // "Bra är ..." i klartext utifrån fairwayns gränser
    const goodTxt = (m) => {
      const sc = m.scale;
      if (sc.goodMin <= sc.min || sc.goodMin <= -29) return `högst ${wd(sc.goodMax, m)}`;
      if (sc.goodMax >= sc.max) return `minst ${wd(sc.goodMin, m)}`;
      if (m.words && sc.goodMin < 0 && sc.goodMax > 0) return `högst ${wd(sc.goodMin, m)} eller ${wd(sc.goodMax, m)}`;
      return `${wd(sc.goodMin, m)} till ${wd(sc.goodMax, m)}`;
    };
    const missTxt = (m) => {
      if (m.status === 'good') return 'på fairway';
      const sc = m.scale, d = m.value < sc.goodMin ? sc.goodMin - m.value : m.value - sc.goodMax;
      return `${val(d, m).replace(' : 1', '')} utanför fairway`;
    };
    const gauge = (m, cls = '') => {
      const sc = m.scale, span = sc.max - sc.min;
      const pos = (v) => Math.max(0, Math.min(100, ((v - sc.min) / span) * 100));
      const oMin = sc.okMin ?? sc.goodMin, oMax = sc.okMax ?? sc.goodMax;
      return `<div class="gauge ${cls}" aria-hidden="true"><span class="ruff" style="left:${pos(oMin)}%;width:${pos(oMax) - pos(oMin)}%"></span><span class="zone" style="left:${pos(sc.goodMin)}%;width:${pos(sc.goodMax) - pos(sc.goodMin)}%"></span><span class="mark ${SYM[m.status]}" style="left:${pos(m.value)}%"></span></div>`;
    };
    $('how').open = !localStorage.getItem('golfsving-how');
    $('how').ontoggle = () => { if (!$('how').open) localStorage.setItem('golfsving-how', '1'); };
    $('cards').innerHTML = `<div class="head"><span>Hål</span><span>Mått</span><span>Ditt värde</span><span>Score</span></div>` +
      res.metrics.map((m, idx) => {
        const sc = m.scale;
        const label = `${LABEL[m.status]}: ${m.name}, ${m.display}. Bra är ${goodTxt(m)}.`;
        return `<details${m.status === 'bad' ? ' open' : ''}>
          <summary aria-label="${esc(label)}"><span class="no">${idx + 1}</span><span class="nm">${esc(m.name)}<span class="good">Bra är ${esc(goodTxt(m))}. <b class="${SYM[m.status]}">${esc(missTxt(m))}</b></span>${m.linked && linkTxt ? `<small>Kan förklara ${linkTxt}</small>` : ''}</span><span class="vl">${esc(m.display)}</span><span class="sym ${SYM[m.status]}" title="${LABEL[m.status]}">${4 + strokes[m.status]}</span>${gauge(m, 'mini')}</summary>
          <div class="more">
            <div>${gauge(m)}
            <div class="gscale"><span>${esc(wd(sc.min, m))}</span><span>${esc(wd(sc.max, m))}</span></div></div>
            <p class="det">${esc(m.detail)}</p>
            <p>${esc(m.summary)}</p>
            ${m.drill ? `<div class="range"><b>På rangen</b>${esc(m.drill)}</div>` : ''}
          </div>
        </details>`;
      }).join('');
    $('results').hidden = false;
  }
}
