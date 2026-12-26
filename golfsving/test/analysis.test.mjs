// Tester med syntetiska svingar. Kör: node golfsving/test/analysis.test.mjs
import assert from 'node:assert/strict';
import { analyzeSwing, findSwingWindow, P } from '../analysis.js';

const FPS = 60;
const W = 1080, H = 1920;
const LR = [[P.lEar, P.rEar], [P.lSh, P.rSh], [P.lEl, P.rEl], [P.lWr, P.rWr], [P.lHip, P.rHip], [P.lKn, P.rKn], [P.lAn, P.rAn]];

// Tidslinje: uppställning 0,6 s, baksving 0,9 s, nedsving 0,3 s, genomsving 0,6 s, avslut 0,6 s
function phaseAt(t, back = 0.9, down = 0.3) {
  const t0 = 0.6, t1 = t0 + back, t2 = t1 + down, t3 = t2 + 0.6;
  const ease = (u) => 0.5 - 0.5 * Math.cos(Math.PI * Math.min(1, Math.max(0, u)));
  if (t < t0) return { s: 'addr', u: 0 };
  if (t < t1) return { s: 'back', u: ease((t - t0) / back) };
  if (t < t2) return { s: 'down', u: (t - t1) / down };
  if (t < t3) return { s: 'thru', u: ease((t - t2) / 0.6) };
  return { s: 'fin', u: 1 };
}

// Kroppspunkter i enheter av kroppslängd. x positivt = åt höger i bilden.
function frontPose(t, f) {
  const { s, u } = phaseAt(t, f.back, f.down);
  // svingvinkel för händerna (0 = rakt ner, positivt = bort från målet, målet till höger i bilden)
  let th, turn, hipShift = 0, headShift = 0, tilt = 0;
  if (s === 'addr') { th = 0; turn = 0; }
  else if (s === 'back') { th = 150 * u; turn = 85 * u; hipShift = -f.sway * u; headShift = -f.headSway * u; tilt = f.topTilt * u; }
  else if (s === 'down') { th = 150 * (1 - u); turn = 85 * (1 - u) - 25 * u; hipShift = -f.sway * (1 - u) + f.bump * u; headShift = -f.headSway * (1 - u) + f.headImpact * u; tilt = f.topTilt * (1 - u); }
  else if (s === 'thru') { th = -160 * u; turn = -25 - 80 * u; hipShift = f.bump + (0.12 - f.bump) * u * f.finishShift; headShift = f.headImpact; }
  else { th = -160; turn = -105; hipShift = f.bump + (0.12 - f.bump) * f.finishShift; headShift = f.headImpact; }
  const cx = 0.5, ty = (tilt * Math.PI) / 180;
  const hip = { x: cx + hipShift, y: 0.55 };
  const shMid = { x: hip.x - Math.sin(ty) * 0.22, y: hip.y - Math.cos(ty) * 0.22 };
  const c = Math.abs(Math.cos((turn * Math.PI) / 180));
  const sw = 0.1 * c, hw = 0.075 * Math.abs(Math.cos((turn * 0.5 * Math.PI) / 180));
  const r = 0.3, a = (th * Math.PI) / 180;
  const hands = { x: shMid.x - r * Math.sin(a) + 0.01, y: shMid.y + r * Math.cos(a) };
  const head = { x: cx + headShift + (shMid.x - hip.x) * 1.0, y: shMid.y - 0.1 - f.headRise * (s === 'down' ? u : s === 'thru' || s === 'fin' ? 1 : 0) };
  const pts = {};
  pts[P.nose] = head;
  pts[P.lEar] = { x: head.x + 0.03, y: head.y - 0.005 };
  pts[P.rEar] = { x: head.x - 0.03, y: head.y - 0.005 };
  pts[P.lSh] = { x: shMid.x + sw, y: shMid.y };
  pts[P.rSh] = { x: shMid.x - sw, y: shMid.y };
  pts[P.lWr] = { x: hands.x + 0.01, y: hands.y };
  pts[P.rWr] = { x: hands.x - 0.01, y: hands.y };
  pts[P.lEl] = { x: (pts[P.lSh].x + pts[P.lWr].x) / 2 + f.elbowBend, y: (pts[P.lSh].y + pts[P.lWr].y) / 2 };
  pts[P.rEl] = { x: (pts[P.rSh].x + pts[P.rWr].x) / 2 - 0.03, y: (pts[P.rSh].y + pts[P.rWr].y) / 2 + 0.02 };
  pts[P.lHip] = { x: hip.x + hw, y: hip.y };
  pts[P.rHip] = { x: hip.x - hw, y: hip.y };
  pts[P.lKn] = { x: cx + 0.1, y: 0.76 };
  pts[P.rKn] = { x: cx - 0.1, y: 0.76 };
  pts[P.lAn] = { x: cx + 0.12, y: 0.97 };
  pts[P.rAn] = { x: cx - 0.12, y: 0.97 };
  return pts;
}

function backPose(t, f) {
  // Högerhänt bakifrån: spelaren är vänd åt höger i bilden (mot bollen)
  const { s, u } = phaseAt(t, f.back, f.down);
  const hip0 = { x: 0.42, y: 0.55 };
  let hipFwd = 0, spine = 40, k = 0;
  const addrH = { x: 0.66, y: 0.62 }, topH = { x: 0.46, y: 0.16 };
  let hands;
  const lerp = (p, q, v) => ({ x: p.x + (q.x - p.x) * v, y: p.y + (q.y - p.y) * v });
  if (s === 'addr') hands = addrH;
  else if (s === 'back') { hands = lerp(addrH, topH, u); hands.x -= 0.06 * Math.sin(Math.PI * u); k = f.kneeStraight * u; }
  else if (s === 'down') {
    hands = lerp(topH, addrH, u);
    hands.x += f.overTop * Math.sin(Math.PI * u) - 0.06 * Math.sin(Math.PI * u) * (f.overTop ? 0 : 1.4);
    hipFwd = f.earlyHip * u; spine = 40 - f.earlyExt * u; k = f.kneeStraight * (1 - u);
  } else if (s === 'thru') { hands = lerp(addrH, { x: 0.40, y: 0.18 }, u); hipFwd = f.earlyHip; spine = 40 - f.earlyExt - 20 * u; }
  else { hands = { x: 0.40, y: 0.18 }; hipFwd = f.earlyHip; spine = 40 - f.earlyExt - 20; }
  const hip = { x: hip0.x + hipFwd, y: hip0.y };
  const sp = (spine * Math.PI) / 180;
  const sh = { x: hip.x + Math.sin(sp) * 0.3, y: hip.y - Math.cos(sp) * 0.3 };
  const head = { x: sh.x + Math.sin(sp) * 0.09, y: sh.y - Math.cos(sp) * 0.09 - 0.02 };
  const kneeAng = ((145 + k) * Math.PI) / 180;
  const pts = {};
  pts[P.nose] = { x: head.x + 0.03, y: head.y + 0.01 };
  pts[P.lEar] = { x: head.x - 0.005, y: head.y };
  pts[P.rEar] = { x: head.x, y: head.y };
  pts[P.lSh] = { x: sh.x + 0.015, y: sh.y };
  pts[P.rSh] = { x: sh.x - 0.015, y: sh.y + 0.005 };
  pts[P.lWr] = { x: hands.x + 0.005, y: hands.y };
  pts[P.rWr] = { x: hands.x - 0.005, y: hands.y };
  pts[P.lEl] = { x: (sh.x + hands.x) / 2, y: (sh.y + hands.y) / 2 };
  pts[P.rEl] = { x: (sh.x + hands.x) / 2 - 0.02, y: (sh.y + hands.y) / 2 + 0.02 };
  pts[P.lHip] = { x: hip.x + 0.01, y: hip.y };
  pts[P.rHip] = { x: hip.x - 0.01, y: hip.y + 0.005 };
  // Knä framför höften, fotled under; bakre knät (höger) kan sträckas
  const thigh = 0.22, shin = 0.22;
  const ankle = { x: 0.47, y: 0.97 };
  for (const [kn, hp, an, ang] of [[P.lKn, P.lHip, P.lAn, (145 * Math.PI) / 180], [P.rKn, P.rHip, P.rAn, kneeAng]]) {
    // placera knät så att vinkeln höft-knä-fotled blir ang
    const hpP = pts[hp];
    const d = Math.hypot(ankle.x - hpP.x, ankle.y - hpP.y);
    const want = Math.sqrt(thigh ** 2 + shin ** 2 - 2 * thigh * shin * Math.cos(ang));
    const sc = want / d;
    const an2 = { x: hpP.x + (ankle.x - hpP.x) * sc, y: hpP.y + (ankle.y - hpP.y) * sc };
    const m = { x: (hpP.x + an2.x) / 2, y: (hpP.y + an2.y) / 2 };
    const h = Math.sqrt(Math.max(0, thigh ** 2 - (want / 2) ** 2));
    const nx = -(an2.y - hpP.y) / want, ny = (an2.x - hpP.x) / want;
    pts[kn] = { x: m.x - nx * h, y: m.y - ny * h };
    pts[an] = an2;
  }
  return pts;
}

const DEF = { back: 0.9, down: 0.3, sway: 0, headSway: 0, bump: 0.05, headImpact: -0.01, topTilt: 6, finishShift: 1, headRise: 0, elbowBend: 0, earlyHip: 0, earlyExt: 0, kneeStraight: 0, overTop: 0 };

function makeFrames(poseFn, faults, { mirror = false, swap = false, dur = 3.2 } = {}) {
  const f = { ...DEF, ...faults };
  const frames = [];
  const scale = 0.85; // kroppen tar 85 % av bildhöjden
  for (let i = 0; i < dur * FPS; i++) {
    const t = i / FPS;
    const p = poseFn(t, f);
    const lm = Array.from({ length: 33 }, () => ({ x: 0.5, y: 0.5, visibility: 0.1 }));
    for (const [id, q] of Object.entries(p)) {
      let x = 0.5 + (q.x - 0.5) * scale * (H / W), y = 0.08 + q.y * scale;
      if (mirror) x = 1 - x;
      lm[id] = { x, y, visibility: 0.95 };
    }
    if (swap) for (const [l, r] of LR) [lm[l], lm[r]] = [lm[r], lm[l]];
    frames.push({ t, lm });
  }
  return frames;
}

const run = (frames, o) => analyzeSwing(frames, { W, H, fps: FPS, heightCm: 180, view: 'auto', ...o });
const byId = (res) => Object.fromEntries(res.metrics.map((m) => [m.id, m]));
let pass = 0;
const test = (name, fn) => { fn(); pass++; console.log('ok -', name); };

test('framifrån, högerhänt, bra sving', () => {
  const res = run(makeFrames(frontPose, {}), { hand: 'R' });
  assert.ok(res.ok, res.error);
  assert.equal(res.viewDetected, 'front');
  assert.deepEqual(res.warnings, []);
  const m = byId(res);
  assert.ok(Math.abs(m.tempo.value - 3) < 0.5, 'tempo ' + m.tempo.value);
  for (const id of ['tempo', 'headHeight', 'sway', 'headBack', 'reversePivot', 'weightImpact', 'leadArm', 'rotation', 'weightFinish']) assert.equal(m[id].status, 'good', id + ' ' + m[id].display);
  const tTop = res.times.top, tImp = res.times.impact;
  assert.ok(Math.abs(tTop - 1.5) < 0.05, 'top ' + tTop);
  assert.ok(Math.abs(tImp - 1.8) < 0.05, 'impact ' + tImp);
});

test('framifrån, högerhänt, sway + omvänd pivot + snabbt tempo', () => {
  const res = run(makeFrames(frontPose, { sway: 0.08, headSway: 0.12, topTilt: -10, back: 0.5, down: 0.3, bump: -0.03 }), { hand: 'R', outcome: 'duff' });
  const m = byId(res);
  assert.equal(m.sway.status, 'bad', m.sway.display);
  assert.equal(m.headBack.status, 'bad');
  assert.equal(m.reversePivot.status, 'bad', m.reversePivot.display);
  assert.equal(m.tempo.status, 'bad', m.tempo.display);
  assert.equal(m.weightImpact.status, 'bad');
  assert.ok(res.metrics[0].status === 'bad' && res.metrics[0].linked, 'kopplat fel först');
});

test('framifrån, vänsterhänt (spegelvänd kropp)', () => {
  const res = run(makeFrames(frontPose, { sway: 0.08 }, { mirror: true, swap: true }), { hand: 'L' });
  assert.ok(res.ok);
  assert.deepEqual(res.warnings, []);
  const m = byId(res);
  assert.equal(m.sway.status, 'bad');
  assert.equal(m.weightImpact.status, 'good');
  assert.match(m.leadArm.name, /Höger arm/);
});

test('framifrån: fel hand vald ger varning', () => {
  const res = run(makeFrames(frontPose, {}), { hand: 'L' });
  assert.ok(res.warnings.some((w) => /valet av hand/.test(w)));
});

test('huvudet reser sig', () => {
  const m = byId(run(makeFrames(frontPose, { headRise: 0.05 }), { hand: 'R' }));
  assert.equal(m.headHeight.status, 'bad');
  assert.match(m.headHeight.display, /upp/);
});

test('bakifrån, högerhänt, bra sving', () => {
  const res = run(makeFrames(backPose, {}), { hand: 'R' });
  assert.ok(res.ok, res.error);
  assert.equal(res.viewDetected, 'back');
  assert.deepEqual(res.warnings, []);
  const m = byId(res);
  for (const id of ['tempo', 'earlyExt', 'hipsToBall', 'trailKnee', 'overTop', 'headHeight']) assert.equal(m[id].status, 'good', id + ' ' + m[id].display);
});

test('bakifrån, högerhänt, early extension + över toppen + rakt knä', () => {
  const res = run(makeFrames(backPose, { earlyExt: 14, earlyHip: 0.06, overTop: 0.08, kneeStraight: 25 }), { hand: 'R', outcome: 'slice' });
  const m = byId(res);
  assert.equal(m.earlyExt.status, 'bad', m.earlyExt.display);
  assert.equal(m.hipsToBall.status, 'bad', m.hipsToBall.display);
  assert.equal(m.overTop.status, 'bad', m.overTop.display);
  assert.equal(m.trailKnee.status, 'bad', m.trailKnee.display);
  assert.match(m.trailKnee.name, /Höger knä/);
});

test('bakifrån, vänsterhänt', () => {
  const res = run(makeFrames(backPose, { earlyExt: 14 }, { mirror: true, swap: true }), { hand: 'L' });
  assert.deepEqual(res.warnings, []);
  const m = byId(res);
  assert.equal(m.earlyExt.status, 'bad');
  assert.equal(m.overTop.status, 'good', m.overTop.display);
  assert.match(m.trailKnee.name, /Vänster knä/);
});

test('fel vinkel vald ger varning', () => {
  const res = run(makeFrames(backPose, {}), { hand: 'R', view: 'front' });
  assert.ok(res.warnings.some((w) => /filmad bakifrån/.test(w)));
});

test('ingen person', () => {
  const frames = Array.from({ length: 120 }, (_, i) => ({ t: i / FPS, lm: null }));
  const res = run(frames, { hand: 'R' });
  assert.equal(res.ok, false);
});

test('slow motion ger varning och inget tempo', () => {
  const res = run(makeFrames(frontPose, { back: 2.4, down: 0.9 }, { dur: 6 }), { hand: 'R' });
  assert.ok(res.warnings.some((w) => /slow motion/.test(w)));
  assert.ok(!byId(res).tempo);
});

test('30 bilder per sekund fungerar', () => {
  const frames = makeFrames(frontPose, {}).filter((_, i) => i % 2 === 0);
  const res = analyzeSwing(frames, { W, H, fps: 30, heightCm: 180, view: 'auto', hand: 'R' });
  assert.ok(res.ok);
  assert.ok(Math.abs(byId(res).tempo.value - 3) < 0.7);
});

test('tål brus i punkterna', () => {
  let seed = 7;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647 - 0.5);
  for (const pose of [frontPose, backPose]) {
    const frames = makeFrames(pose, {});
    for (const f of frames) for (const p of f.lm) { p.x += rnd() * 0.006; p.y += rnd() * 0.006; }
    const res = run(frames, { hand: 'R' });
    assert.ok(res.ok);
    assert.ok(Math.abs(res.times.top - 1.5) < 0.1 && Math.abs(res.times.impact - 1.8) < 0.07, JSON.stringify(res.times));
    const bad = res.metrics.filter((m) => m.status === 'bad').map((m) => m.id + ' ' + m.display);
    assert.deepEqual(bad, []);
  }
});

test('hittar svingen i ett långt klipp', () => {
  // 5 s stillastående före och 4 s efter svingen, glest tagna bildrutor (8 per sekund)
  const swing = makeFrames(frontPose, {});
  const still0 = swing[0].lm, still1 = swing[swing.length - 1].lm;
  const all = [];
  const pad0 = 5, pad1 = 4;
  for (let i = 0; i < pad0 * FPS; i++) all.push({ t: i / FPS, lm: still0 });
  swing.forEach((f, i) => all.push({ t: pad0 + i / FPS, lm: f.lm }));
  for (let i = 0; i < pad1 * FPS; i++) all.push({ t: pad0 + swing.length / FPS + i / FPS, lm: still1 });
  const sparse = all.filter((_, i) => i % Math.round(FPS / 8) === 0);
  const dur = all[all.length - 1].t;
  const w = findSwingWindow(sparse, W, H, 8, dur);
  assert.ok(w, 'fönster hittat');
  // Svingen: uppställning 5,6 s, topp 6,5 s, träff 6,8 s, avslut ca 7,4 s
  assert.ok(w.start <= 5.6 && w.start >= 3.5, 'start ' + w.start);
  assert.ok(w.end >= 7.4 && w.end <= 9.5, 'slut ' + w.end);
  // Analysen av bara fönstret ger samma faser
  const win = all.filter((f) => f.t >= w.start && f.t <= w.end);
  const res = analyzeSwing(win, { W, H, fps: FPS, heightCm: 180, view: 'auto', hand: 'R' });
  assert.ok(res.ok, res.error);
  assert.ok(Math.abs(res.times.top - 6.5) < 0.07 && Math.abs(res.times.impact - 6.8) < 0.07, JSON.stringify(res.times));
});

test('ingen sving i klippet ger null', () => {
  const still = makeFrames(frontPose, {})[0].lm;
  const frames = Array.from({ length: 40 }, (_, i) => ({ t: i / 8, lm: still }));
  assert.equal(findSwingWindow(frames, W, H, 8, 5), null);
});

test('slow motion: hittar svingen och faktorn', () => {
  for (const k of [4, 8]) {
    // Bakad slow motion: varje verklig bildruta (60/s) visas i k gånger längre tid
    const swing = makeFrames(frontPose, {});
    const all = [];
    const pad = 3; // 3 s stillastående (videotid) före och efter
    for (let i = 0; i < pad * 30; i++) all.push({ t: i / 30, lm: swing[0].lm });
    swing.forEach((f, i) => all.push({ t: pad + (i / FPS) * k, lm: f.lm }));
    const tEnd = all[all.length - 1].t;
    for (let i = 1; i <= pad * 30; i++) all.push({ t: tEnd + i / 30, lm: swing[swing.length - 1].lm });
    const dur = all[all.length - 1].t;
    const sparse = [];
    for (let t = 0; t < dur; t += 1 / 8) {
      let j = 0; while (j < all.length - 1 && all[j + 1].t <= t) j++;
      sparse.push({ t, lm: all[j].lm });
    }
    const w = findSwingWindow(sparse, W, H, 8, dur, 'auto');
    assert.ok(w, 'fönster ' + k);
    assert.equal(w.slow, k, 'faktor ' + JSON.stringify(w));
    // Svingen i videotid: uppställning pad+0,6k, avslut pad+2,4k
    assert.ok(w.start <= pad + 0.6 * k && w.end >= pad + 2.3 * k, JSON.stringify(w));
    // Analys av fönstret med verklig bildfrekvens = videons * k
    const vfps = 120 / k;
    const win = [];
    for (let t = w.start; t <= w.end; t += 1 / vfps) {
      let j = 0; while (j < all.length - 1 && all[j + 1].t <= t) j++;
      win.push({ t, lm: all[j].lm });
    }
    const res = analyzeSwing(win, { W, H, fps: vfps * k, heightCm: 180, view: 'auto', hand: 'R' });
    assert.ok(res.ok, res.error);
    const tempo = res.metrics.find((m) => m.id === 'tempo');
    assert.ok(tempo && Math.abs(tempo.value - 3) < 0.6, 'tempo ' + (tempo && tempo.value) + ' ' + res.warnings);
  }
});

test('normal hastighet känns av som 1', () => {
  const swing = makeFrames(frontPose, {});
  const sparse = swing.filter((_, i) => i % 8 === 0).map((f) => ({ t: f.t, lm: f.lm }));
  const w = findSwingWindow(sparse, W, H, 7.5, 3.2, 'auto');
  assert.ok(w);
  assert.equal(w.slow, 1, JSON.stringify(w));
});

console.log(`\n${pass} tester godkända`);
