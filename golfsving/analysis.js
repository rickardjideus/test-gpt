// Svinganalys: räknar ut faser och mått från kroppspunkter per bildruta.
// Filen har inga beroenden och kan testas i Node (se test/analysis.test.mjs).
//
// Indata: frames = [{ t: sekunder, lm: [33 punkter {x, y, visibility}] | null }]
// där x och y är normerade (0..1) mot videons bredd och höjd, som MediaPipe ger dem.

export const P = {
  nose: 0, lEar: 7, rEar: 8, lSh: 11, rSh: 12, lEl: 13, rEl: 14, lWr: 15, rWr: 16,
  lHip: 23, rHip: 24, lKn: 25, rKn: 26, lAn: 27, rAn: 28,
};
const USED = Object.values(P);

// Linjer mellan punkter när skelettet ritas
export const BONES = [
  [P.lSh, P.rSh], [P.lSh, P.lEl], [P.lEl, P.lWr], [P.rSh, P.rEl], [P.rEl, P.rWr],
  [P.lSh, P.lHip], [P.rSh, P.rHip], [P.lHip, P.rHip],
  [P.lHip, P.lKn], [P.lKn, P.lAn], [P.rHip, P.rKn], [P.rKn, P.rAn],
];

// Andel av kroppslängden från axelled till fotled (antropometriskt medelvärde)
const CHAIN_SHARE = 0.78;

const mid = (a, b) => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });
const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const deg = (r) => (r * 180) / Math.PI;
const sign = (v) => (v > 0 ? 1 : v < 0 ? -1 : 0);
const median = (arr) => {
  const s = arr.filter(Number.isFinite).sort((a, b) => a - b);
  return s.length ? s[Math.floor(s.length / 2)] : NaN;
};

export function angleAt(a, b, c) {
  const v1 = { x: a.x - b.x, y: a.y - b.y };
  const v2 = { x: c.x - b.x, y: c.y - b.y };
  const cos = (v1.x * v2.x + v1.y * v2.y) / (Math.hypot(v1.x, v1.y) * Math.hypot(v2.x, v2.y) || 1);
  return deg(Math.acos(clamp(cos, -1, 1)));
}

// Gör om till pixlar, fyller luckor och jämnar ut skakningar.
export function prepare(frames, W, H, fps) {
  const n = frames.length;
  const found = frames.filter((f) => f.lm).length;
  const pts = {};
  for (const id of USED) {
    const xs = new Array(n), ys = new Array(n), vs = new Array(n);
    for (let i = 0; i < n; i++) {
      const p = frames[i].lm?.[id];
      xs[i] = p ? p.x * W : NaN;
      ys[i] = p ? p.y * H : NaN;
      vs[i] = p ? (p.visibility ?? 1) : 0;
    }
    fill(xs); fill(ys);
    const w = fps >= 45 ? 2 : 1;
    const sx = smooth(xs, w), sy = smooth(ys, w);
    pts[id] = sx.map((x, i) => ({ x, y: sy[i], v: vs[i] }));
  }
  return { pts, n, found };
}

function fill(a) {
  const n = a.length;
  let last = -1;
  for (let i = 0; i < n; i++) {
    if (Number.isFinite(a[i])) {
      if (last === -1) for (let j = 0; j < i; j++) a[j] = a[i];
      else for (let j = last + 1; j < i; j++) a[j] = a[last] + ((a[i] - a[last]) * (j - last)) / (i - last);
      last = i;
    }
  }
  if (last >= 0) for (let j = last + 1; j < n; j++) a[j] = a[last];
}

function smooth(a, w) {
  return a.map((_, i) => {
    let s = 0, c = 0;
    for (let k = -w; k <= w; k++) {
      const v = a[i + k];
      if (Number.isFinite(v)) { s += v; c++; }
    }
    return c ? s / c : a[i];
  });
}

// Hjälpare som läser ut kroppsdelar i en viss bildruta
function body(pts) {
  const g = (id, i) => pts[id][i];
  return {
    g,
    head(i) {
      const cand = [g(P.nose, i), g(P.lEar, i), g(P.rEar, i)].filter((p) => p.v >= 0.3);
      const use = cand.length ? cand : [g(P.nose, i), g(P.lEar, i), g(P.rEar, i)];
      return { x: use.reduce((s, p) => s + p.x, 0) / use.length, y: use.reduce((s, p) => s + p.y, 0) / use.length };
    },
    hands: (i) => mid(g(P.lWr, i), g(P.rWr, i)),
    hip: (i) => mid(g(P.lHip, i), g(P.rHip, i)),
    sh: (i) => mid(g(P.lSh, i), g(P.rSh, i)),
    chain(i) {
      const l = dist(g(P.lSh, i), g(P.lHip, i)) + dist(g(P.lHip, i), g(P.lKn, i)) + dist(g(P.lKn, i), g(P.lAn, i));
      const r = dist(g(P.rSh, i), g(P.rHip, i)) + dist(g(P.rHip, i), g(P.rKn, i)) + dist(g(P.rKn, i), g(P.rAn, i));
      return Math.max(l, r);
    },
  };
}

// Hittar uppställning, toppen av baksvingen, träff och avslut från händernas bana.
export function findPhases(pts, n, fps) {
  const b = body(pts);
  const dt = 1 / fps;
  const S = median(Array.from({ length: n }, (_, i) => b.chain(i)));
  const hx = [], hy = [];
  for (let i = 0; i < n; i++) { const h = b.hands(i); hx.push(h.x); hy.push(h.y); }
  const speed = hx.map((_, i) => {
    const a = Math.max(0, i - 1), c = Math.min(n - 1, i + 1);
    if (a === c) return 0;
    return Math.hypot(hx[c] - hx[a], hy[c] - hy[a]) / ((c - a) * dt) / S;
  });

  let peak = 0;
  for (let i = 1; i < n; i++) if (speed[i] > speed[peak]) peak = i;
  let top = 0;
  for (let i = 1; i <= peak; i++) if (hy[i] < hy[top]) top = i;
  // Toppen är en kort paus: ta sista bildrutan innan händerna börjar falla
  for (let i = top + 1; i <= peak && hy[i] <= hy[top] + 0.01 * S; i++) top = i;
  if (top < 2 || peak - top < 1) return { error: 'Hittade ingen hel sving i klippet. Se till att hela svingen, från uppställning till avslut, finns med.' };

  let addrY = -Infinity;
  for (let i = 0; i <= top; i++) addrY = Math.max(addrY, hy[i]);
  let address = 0;
  for (let i = top; i >= 0; i--) if (hy[i] >= addrY - 0.04 * S) { address = i; break; }
  // Gå bakåt till där händerna står still: starten på baksvingen är långsam
  let backMax = 0;
  for (let i = address; i <= top; i++) backMax = Math.max(backMax, speed[i]);
  while (address > 0 && speed[address] > 0.06 * backMax) address--;

  let impact = -1;
  for (let i = top + 1; i < n; i++) {
    if (hy[i] >= addrY - 0.06 * S) {
      impact = i;
      const lim = Math.min(n - 1, i + Math.round(0.04 * fps));
      for (let j = i; j <= lim; j++) if (hy[j] > hy[impact]) impact = j;
      break;
    }
  }
  if (impact < 0) {
    const lim = Math.min(n - 1, top + Math.round(0.7 * fps));
    impact = top + 1;
    for (let i = top + 1; i <= lim; i++) if (hy[i] > hy[impact]) impact = i;
  }

  let finish = impact;
  const flim = Math.min(n - 1, impact + Math.round(1.5 * fps));
  for (let i = impact + 1; i <= flim; i++) if (hy[i] < hy[finish]) finish = i;
  if (finish === impact) finish = n - 1;

  const warnings = [];
  const swingHeight = (addrY - hy[top]) / S;
  if (swingHeight < 0.3) warnings.push('Svingen ser kort ut (händerna når inte högt). Måtten passar bäst för en hel sving.');
  if (finish >= n - 2 && impact >= n - Math.round(0.3 * fps)) warnings.push('Klippet slutar nära träffen. Ta med hela avslutet nästa gång.');

  return { address, top, impact, finish, S, speed, hx, hy, warnings };
}

// Grov sökning: hittar var i ett längre klipp svingen sker, från glest tagna bildrutor.
// fps och tider är videons egna. slow är slow motion-faktorn (1, 4, 8) eller 'auto'.
// Returnerar { start, end, peak, slow, down } i videons sekunder, eller null om ingen sving hittas.
export function findSwingWindow(frames, W, H, fps, duration, slow = 1) {
  const { pts, n, found } = prepare(frames, W, H, fps);
  if (n < 4 || found / n < 0.4) return null;
  const b = body(pts);
  const S = median(Array.from({ length: n }, (_, i) => b.chain(i)));
  const v = new Array(n).fill(0);
  for (let i = 1; i < n - 1; i++) {
    if (!frames[i].lm) continue;
    const h0 = b.hands(i - 1), h1 = b.hands(i + 1);
    v[i] = Math.hypot(h1.x - h0.x, h1.y - h0.y) / (2 / fps) / S;
  }
  const look = Math.round(3 * fps);
  let best = -1, bestScore = 0;
  for (let i = 1; i < n - 1; i++) {
    // Svingen: snabba händer som strax innan varit ovanför axlarna
    let above = false;
    for (let k = Math.max(0, i - look); k < i; k++) if (b.hands(k).y < b.sh(k).y) { above = true; break; }
    const score = v[i] * (above ? 1 : 0.5);
    if (score > bestScore) { bestScore = score; best = i; }
  }
  // Händerna måste röra sig klart snabbare än skakningar i punkterna (även i 8x slow motion)
  if (best < 0 || v[best] < 0.25) return null;
  const tPeak = frames[best].t;

  // Nedsvingens längd i videotid: från högsta handläget före toppfarten
  let top = best;
  for (let i = best; i >= Math.max(0, best - Math.round(20 * fps)); i--) {
    if (b.hands(i).y < b.hands(top).y) top = i;
    // sluta när händerna är nere vid uppställningen igen
    if (i < top && b.hands(i).y > b.hands(best).y) break;
  }
  const down = tPeak - frames[top].t;
  let k = slow;
  if (slow === 'auto') k = down < 0.6 ? 1 : down < 1.6 ? 4 : 8;
  const start = Math.max(0, tPeak - 2.4 * k), end = Math.min(duration, tPeak + 1.8 * k);
  return { start, end, peak: tPeak, slow: k, down };
}

const STATUS_RANK = { bad: 0, ok: 1, good: 2, info: 3 };

// Kopplingar mellan slagets utfall och de mått som oftast förklarar det
export const OUTCOMES = {
  slice: { label: 'Slice', links: ['overTop', 'earlyExt', 'hipsToBall', 'reversePivot', 'headImpact', 'weightImpact', 'rotation'] },
  hook: { label: 'Hook', links: ['weightImpact', 'tempo', 'sway', 'hipsToBall', 'headBack'] },
  topp: { label: 'Toppat slag', links: ['headHeight', 'earlyExt', 'hipsToBall', 'weightImpact', 'trailKnee'] },
  duff: { label: 'Duff', links: ['headHeight', 'sway', 'weightImpact', 'weightFinish', 'headBack'] },
  kort: { label: 'Kort eller svagt slag', links: ['rotation', 'leadArm', 'tempo', 'weightFinish', 'trailKnee', 'earlyExt'] },
};

function grade(v, goodMin, goodMax, okMin, okMax) {
  if (v >= goodMin && v <= goodMax) return 'good';
  if (v >= okMin && v <= okMax) return 'ok';
  return 'bad';
}

const r0 = (v) => Math.round(v);
const r1 = (v) => Math.round(v * 10) / 10;

/**
 * Huvudfunktion.
 * opts: { W, H, fps, hand: 'R'|'L', view: 'auto'|'front'|'back', heightCm, outcome }
 */
export function analyzeSwing(frames, opts) {
  const { W, H, fps } = opts;
  const hand = opts.hand === 'L' ? 'L' : 'R';
  const heightCm = clamp(Number(opts.heightCm) || 178, 120, 220);
  const { pts, n, found } = prepare(frames, W, H, fps);

  if (n < fps * 0.8) return { ok: false, error: 'Klippet är för kort. Det behöver vara minst ett par sekunder.' };
  if (found / n < 0.6) return { ok: false, error: 'Appen hittade ingen person i stora delar av klippet. Se till att hela kroppen syns, från huvud till fötter, och att ljuset är bra.' };

  const ph = findPhases(pts, n, fps);
  if (ph.error) return { ok: false, error: ph.error };
  const { address: a, top, impact: imp, finish: fin } = ph;
  const b = body(pts);
  const g = b.g;
  const warnings = [...ph.warnings];

  // Skala: pixlar till centimeter, från kroppens längd vid uppställningen
  const chainA = median([0, 1, 2, 3].map((k) => b.chain(Math.max(0, a - k))));
  const cm = (heightCm * CHAIN_SHARE) / chainA;

  // Kameravinkel: bred axellinje i förhållande till bålen betyder framifrån
  const shW = dist(g(P.lSh, a), g(P.rSh, a));
  const torso = dist(b.sh(a), b.hip(a));
  const ratio = shW / (torso || 1);
  const viewDetected = ratio > 0.45 ? 'front' : 'back';
  const view = opts.view === 'front' || opts.view === 'back' ? opts.view : viewDetected;
  if (opts.view && opts.view !== 'auto' && opts.view !== viewDetected) {
    warnings.push(`Du valde ${view === 'front' ? 'framifrån' : 'bakifrån'}, men videon ser ut att vara filmad ${viewDetected === 'front' ? 'framifrån' : 'bakifrån'}. Kontrollera valet om måtten verkar konstiga.`);
  }

  const lead = hand === 'R' ? { sh: P.lSh, el: P.lEl, wr: P.lWr, hip: P.lHip, kn: P.lKn, an: P.lAn } : { sh: P.rSh, el: P.rEl, wr: P.rWr, hip: P.rHip, kn: P.rKn, an: P.rAn };
  const trail = hand === 'R' ? { sh: P.rSh, el: P.rEl, wr: P.rWr, hip: P.rHip, kn: P.rKn, an: P.rAn } : { sh: P.lSh, el: P.lEl, wr: P.lWr, hip: P.lHip, kn: P.lKn, an: P.lAn };
  const leadName = hand === 'R' ? 'vänster' : 'höger';
  const trailName = hand === 'R' ? 'höger' : 'vänster';

  // Riktningar i bilden
  let dirT = 0, dirF = 0;
  if (view === 'front') {
    // Händerna går bort från målet i baksvingen
    dirT = -sign(ph.hx[top] - ph.hx[a]) || (hand === 'R' ? 1 : -1);
    const leadOnTargetSide = (g(lead.sh, a).x - g(trail.sh, a).x) * dirT > 0;
    if (!leadOnTargetSide) warnings.push(`Kroppens läge stämmer inte med en ${hand === 'R' ? 'högerhänt' : 'vänsterhänt'} spelare. Kontrollera valet av hand, och att videon inte är spegelvänd (filma med bakre kameran).`);
  } else {
    dirF = sign(b.head(a).x - b.hip(a).x) || (hand === 'R' ? 1 : -1);
    const expected = hand === 'R' ? 1 : -1;
    if (dirF !== expected) warnings.push(`Du verkar stå vänd åt andra hållet än en ${hand === 'R' ? 'högerhänt' : 'vänsterhänt'} spelare filmad bakifrån. Kontrollera valet av hand, eller att kameran står bakom dig längs slaglinjen.`);
  }

  const dt = 1 / fps;
  const metrics = [];
  const add = (m) => metrics.push(m);

  // Tempo (båda vinklarna)
  {
    const back = (top - a) * dt, down = (imp - top) * dt;
    const ratioT = back / Math.max(down, dt);
    if (down > 0.6) {
      warnings.push('Nedsvingen ser ovanligt långsam ut. Är videon i slow motion? Tempot går då inte att bedöma.');
    } else {
      const status = grade(ratioT, 2.5, 3.6, 2.0, 4.3);
      const precise = fps >= 45 ? '' : ' Filma i 60 bilder per sekund för säkrare tempo.';
      add({
        id: 'tempo', name: 'Tempo', value: r1(ratioT), unit: ':1', display: `${r1(ratioT).toFixed(1).replace('.', ',')} : 1`,
        detail: `Baksving ${back.toFixed(2).replace('.', ',')} s, nedsving ${down.toFixed(2).replace('.', ',')} s`,
        status, scale: { min: 1, max: 5, goodMin: 2.5, goodMax: 3.6, okMin: 2, okMax: 4.3 },
        summary: status === 'good' ? 'Bra rytm. Baksvingen tar ungefär tre gånger så lång tid som nedsvingen, som hos de flesta bra spelare.' + precise
          : ratioT < 2.5 ? 'Baksvingen är kort i förhållande till nedsvingen. Det tyder på att du stressar upp klubban och börjar nedsvingen för tidigt.' + precise
            : 'Baksvingen är lång i förhållande till nedsvingen, eller så stannar du upp i toppen. Det kan ge en tveksam och kraftlös nedsving.' + precise,
        drill: status === 'good' ? '' : 'Säg tyst "ett, två, tre" under baksvingen och "fyra" i träffen. Eller träna med en metronom-app: tre slag upp, ett ner.',
      });
    }
  }

  // Huvudets höjd (båda vinklarna)
  {
    const hA = b.head(a);
    const rise = (hA.y - b.head(imp).y) * cm; // positivt = högre vid träff
    let dip = 0;
    for (let i = top; i <= imp; i++) dip = Math.max(dip, (b.head(i).y - hA.y) * cm);
    const v = Math.abs(rise) >= dip ? rise : -dip;
    const status = grade(Math.abs(v), 0, 3.5, 0, 6.5);
    add({
      id: 'headHeight', name: 'Huvudets höjd', value: r1(v), unit: 'cm',
      display: v >= 0 ? `${r0(v)} cm upp` : `${r0(-v)} cm ner`, words: ['cm upp', 'cm ner'],
      detail: 'Skillnad mellan uppställning och träff (eller lägsta punkt i nedsvingen)',
      status, scale: { min: -12, max: 12, goodMin: -3.5, goodMax: 3.5, okMin: -6.5, okMax: 6.5 },
      summary: status === 'good' ? 'Huvudet håller samma höjd genom svingen. Det ger en jämn träffpunkt.'
        : v > 0 ? `Huvudet åker upp ${r0(v)} cm till träffen. Du reser dig, och då lyfter klubban också. Vanlig orsak till toppade slag.`
          : `Huvudet sjunker ${r0(-v)} cm i nedsvingen. Klubban hamnar då lägre, och det ger lätt slag i marken före bollen.`,
      drill: status === 'good' ? '' : v > 0 ? 'Sväng med en handduk under armhålorna och fokusera på att hålla höftböjningen tills bollen är träffad. Tänk "bröstet mot bollen" i träffen.'
        : 'Ställ dig med huvudet lätt mot en vägg eller kompis hand (utan klubba) och gör långsamma svingar utan att trycka ner huvudet.',
    });
  }

  if (view === 'front') {
    const away = -dirT; // riktning bort från målet

    // Huvudet i baksvingen
    {
      const v = (b.head(top).x - b.head(a).x) * away * cm;
      const status = grade(v, -3, 8, -6, 12);
      add({
        id: 'headBack', name: 'Huvudet i baksvingen', value: r1(v), unit: 'cm',
        display: v >= 0 ? `${r0(v)} cm bakåt` : `${r0(-v)} cm mot målet`, words: ['cm bakåt', 'cm mot målet'],
        detail: 'Sidledsrörelse från uppställning till toppen',
        status, scale: { min: -12, max: 20, goodMin: -3, goodMax: 8, okMin: -6, okMax: 12 },
        summary: status === 'good' ? 'Huvudet rör sig lite eller inte alls i sidled i baksvingen. Bra centrerad rotation.'
          : v > 0 ? `Huvudet glider ${r0(v)} cm bakåt. Du skjuter kroppen åt sidan i stället för att rotera, och måste sedan hinna tillbaka till bollen.`
            : `Huvudet rör sig ${r0(-v)} cm mot målet i baksvingen. Det är en del av en omvänd pivot, där vikten hamnar på fel fot i toppen.`,
        drill: status === 'good' ? '' : 'Ställ en klubba lodrätt i marken precis utanför ditt bakre öra (sett framifrån). Gör baksvingar utan att huvudet rör klubban.',
      });
    }

    // Huvudet vid träff
    {
      const v = (b.head(imp).x - b.head(a).x) * dirT * cm;
      const status = grade(v, -10, 3, -14, 7);
      add({
        id: 'headImpact', name: 'Huvudet vid träff', value: r1(v), unit: 'cm',
        display: v >= 0 ? `${r0(v)} cm mot målet` : `${r0(-v)} cm bakom`, words: ['cm mot målet', 'cm bakom'],
        detail: 'Huvudets läge vid träff jämfört med uppställningen',
        status, scale: { min: -16, max: 14, goodMin: -10, goodMax: 3, okMin: -14, okMax: 7 },
        summary: status === 'good' ? 'Huvudet är kvar bakom bollen i träffen. Det ger plats för armarna och ett rakare slag.'
          : v > 0 ? `Huvudet glider ${r0(v)} cm före bollen i träffen. Det gör ofta att klubban kommer in för brant och utifrån, med slice eller pull som följd.`
            : `Huvudet hänger kvar ${r0(-v)} cm bakom. Lite bakom är bra, men så mycket betyder ofta att vikten stannar på bakre foten.`,
        drill: status === 'good' ? '' : v > 0 ? 'Lägg en boll eller ett mynt framför din vanliga boll och titta på bakkanten av bollen genom träffen. Låt huvudet stanna tills bollen är iväg.'
          : 'Avsluta varje sving med att stå i balans på främre foten i tre sekunder, med bakre foten på tå.',
      });
    }

    // Höftsväng (sway)
    {
      const v = (b.hip(top).x - b.hip(a).x) * away * cm;
      const status = grade(v, -4, 5, -8, 10);
      add({
        id: 'sway', name: 'Höfterna i baksvingen', value: r1(v), unit: 'cm',
        display: v >= 0 ? `${r0(v)} cm bakåt` : `${r0(-v)} cm mot målet`, words: ['cm bakåt', 'cm mot målet'],
        detail: 'Höfternas sidledsrörelse från uppställning till toppen',
        status, scale: { min: -12, max: 20, goodMin: -4, goodMax: 5, okMin: -8, okMax: 10 },
        summary: status === 'good' ? 'Höfterna roterar på stället utan att glida åt sidan. Det håller dig centrerad.'
          : v > 0 ? `Höfterna glider ${r0(v)} cm bort från målet (sway). Då är det svårt att komma tillbaka i tid, och träffen blir ojämn.`
            : `Höfterna rör sig ${r0(-v)} cm mot målet i baksvingen. Vikten hamnar på främre foten i toppen, vilket brukar ge svaga slag.`,
        drill: status === 'good' ? '' : 'Ställ en stol eller väska precis utanför bakre höften. Gör baksvingar där höften vrider sig utan att trycka i stolen.',
      });
    }

    // Omvänd pivot: ryggens lutning i toppen
    {
      const vec = { x: b.sh(top).x - b.hip(top).x, y: b.sh(top).y - b.hip(top).y };
      const tilt = deg(Math.atan2(vec.x * away, -vec.y)); // positivt = överkroppen lutar bort från målet
      const status = grade(tilt, 2, 45, -3, 45);
      add({
        id: 'reversePivot', name: 'Överkroppen i toppen', value: r0(tilt), unit: '°',
        display: tilt >= 0 ? `${r0(tilt)}° bort från målet` : `${r0(-tilt)}° mot målet`, words: ['° bort från målet', '° mot målet'],
        detail: 'Ryggens lutning i sidled i toppen av baksvingen',
        status, scale: { min: -15, max: 25, goodMin: 2, goodMax: 25, okMin: -3, okMax: 45 },
        summary: status === 'good' ? 'Överkroppen lutar lätt bort från målet i toppen. Det betyder att vikten ligger på bakre benet, som den ska.'
          : `Överkroppen lutar mot målet i toppen (omvänd pivot). Vikten hamnar då på bakre foten i träffen, vilket ofta ger slice, toppade slag och dålig längd.`,
        drill: status === 'good' ? '' : 'Tänk att bakre axeln går bakåt och upp i baksvingen, och att bröstet pekar bakom bollen i toppen. Träna långsamt framför en spegel.',
      });
    }

    // Viktförflyttning vid träff
    {
      const v = (b.hip(imp).x - b.hip(a).x) * dirT * cm;
      const status = grade(v, 4, 30, 0, 30);
      add({
        id: 'weightImpact', name: 'Viktförflyttning vid träff', value: r1(v), unit: 'cm',
        display: v >= 0 ? `${r0(v)} cm mot målet` : `${r0(-v)} cm bakåt`, words: ['cm mot målet', 'cm bakåt'],
        detail: 'Höfternas läge vid träff jämfört med uppställningen',
        status, scale: { min: -10, max: 20, goodMin: 4, goodMax: 20, okMin: 0, okMax: 30 },
        summary: status === 'good' ? `Höfterna har flyttat ${r0(v)} cm mot målet i träffen. Vikten är på väg över till främre foten.`
          : v >= 0 ? 'Höfterna flyttar sig bara lite mot målet. Mer viktförflyttning ger bättre bollträff och längd.'
            : 'Höfterna är kvar bakom uppställningsläget i träffen. Du hänger kvar på bakre foten, vilket ofta ger duff, toppade slag eller hook.',
        drill: status === 'good' ? '' : 'Steg-övningen: ställ fötterna ihop, ta ett litet kliv mot målet med främre foten när baksvingen är klar, och svinga. Det tvingar fram viktförflyttningen.',
      });
    }

    // Vikt i avslutet
    {
      const tA = g(trail.an, a).x, lA = g(lead.an, a).x;
      const span = lA - tA;
      if (Math.abs(span) * cm > 8) {
        const f = (b.hip(fin).x - tA) / span;
        const pct = r0(clamp(f, -0.5, 1.5) * 100);
        const status = grade(f, 0.8, 2, 0.6, 2);
        add({
          id: 'weightFinish', name: 'Vikt i avslutet', value: pct, unit: '%', display: `${pct} % över främre foten`,
          detail: 'Höfternas läge mellan bakre (0 %) och främre fot (100 %) i avslutet',
          status, scale: { min: 0, max: 120, goodMin: 80, goodMax: 120, okMin: 60, okMax: 200 },
          summary: status === 'good' ? 'Du avslutar med vikten över främre foten. Bra fullföljd.'
            : 'Höfterna är inte hela vägen över främre foten i avslutet. Vikten stannar delvis bak, vilket kostar längd och jämnhet.',
          drill: status === 'good' ? '' : 'Håll avslutet i tre sekunder efter varje slag: bältesspännet mot målet, bakre foten på tå och all vikt på främre foten.',
        });
      }
    }

    // Främre armen i toppen
    {
      const ang = angleAt(g(lead.sh, top), g(lead.el, top), g(lead.wr, top));
      const status = grade(ang, 158, 180, 140, 180);
      add({
        id: 'leadArm', name: `${leadName[0].toUpperCase() + leadName.slice(1)} arm i toppen`, value: r0(ang), unit: '°', display: `${r0(ang)}°`,
        detail: 'Vinkeln i armbågen (180° är helt rak). Mätningen är ungefärlig från video.',
        status, scale: { min: 110, max: 180, goodMin: 158, goodMax: 180, okMin: 140, okMax: 180 },
        summary: status === 'good' ? `${leadName[0].toUpperCase() + leadName.slice(1)} arm är nästan rak i toppen. Det ger en bred båge och jämn träff.`
          : `${leadName[0].toUpperCase() + leadName.slice(1)} arm böjs mycket i toppen. Bågen blir kortare, och det blir svårare att träffa på samma ställe varje gång.`,
        drill: status === 'good' ? '' : 'Gör baksvingar med bara vänster arm (höger arm för vänsterhänta) och en kort klubba. Sväng bara så långt armen kan vara rak.',
      });
    }

    // Rotation (ungefärlig, från axlarnas och höfternas bredd)
    {
      const turn = (i1, i2) => deg(Math.acos(clamp(dist(g(i1, top), g(i2, top)) / (dist(g(i1, a), g(i2, a)) || 1), 0, 1)));
      const shT = turn(P.lSh, P.rSh), hipT = turn(P.lHip, P.rHip);
      const status = grade(shT, 75, 95, 60, 95);
      add({
        id: 'rotation', name: 'Rotation i toppen', value: r0(shT), unit: '°',
        display: `Axlar ca ${r0(shT)}°, höfter ca ${r0(hipT)}°`,
        detail: 'Uppskattad vridning från axlarnas och höfternas bredd i bilden',
        status, scale: { min: 30, max: 100, goodMin: 75, goodMax: 95, okMin: 60, okMax: 95 },
        summary: status === 'good' ? `Bra axelvridning. Axlarna vrider sig ungefär dubbelt så mycket som höfterna${hipT > 60 ? ', men höfterna vrider sig mycket, vilket kan minska spänsten i svingen' : ''}.`
          : 'Axlarna vrider sig för lite i baksvingen. Svingen blir då armstyrd, med mindre kraft och ofta en bana utifrån och in.',
        drill: status === 'good' ? '' : 'Lägg en klubba över axlarna och vrid tills den pekar på bollen (eller bakom den) i toppen. Låt bakre höften vrida sig bakåt, utan att glida åt sidan.',
      });
    }
  } else {
    // Bakifrån
    const fwd = dirF; // riktning mot bollen

    // Ryggvinkel
    const spine = (i) => {
      const v = { x: b.sh(i).x - b.hip(i).x, y: b.sh(i).y - b.hip(i).y };
      return deg(Math.atan2(v.x * fwd, -v.y));
    };
    {
      const sA = spine(a), sI = spine(imp);
      const v = sA - sI; // positivt = mer upprätt vid träff
      const status = grade(v, -4, 5, -8, 10);
      add({
        id: 'earlyExt', name: 'Ryggvinkel vid träff', value: r0(v), unit: '°',
        display: v >= 0 ? `${r0(v)}° mer upprätt` : `${r0(-v)}° mer framåtböjd`, words: ['° mer upprätt', '° mer framåtböjd'],
        detail: `Uppställning ${r0(sA)}°, träff ${r0(sI)}° (lutning framåt från lodrätt)`,
        status, scale: { min: -12, max: 20, goodMin: -4, goodMax: 5, okMin: -8, okMax: 10 },
        summary: status === 'good' ? 'Du håller ryggvinkeln från uppställningen genom träffen. Det ger en stabil svingbana.'
          : v > 0 ? `Du reser dig ${r0(v)}° i nedsvingen (early extension). Armarna får för lite plats, och det ger ofta slice, shank eller toppade slag.`
            : `Du böjer dig ${r0(-v)}° längre fram i nedsvingen. Det kan ge slag i marken och en brant bana.`,
        drill: status === 'good' ? '' : 'Ställ dig med baken lätt mot en stol eller vägg i uppställningen. Gör svingar där baken är kvar mot väggen genom träffen.',
      });
    }

    // Höfterna mot bollen
    {
      const v = (b.hip(imp).x - b.hip(a).x) * fwd * cm;
      const status = grade(v, -10, 4, -14, 8);
      add({
        id: 'hipsToBall', name: 'Höfterna mot bollen', value: r1(v), unit: 'cm',
        display: v >= 0 ? `${r0(v)} cm mot bollen` : `${r0(-v)} cm bort från bollen`, words: ['cm mot bollen', 'cm bort från bollen'],
        detail: 'Höfternas läge vid träff jämfört med uppställningen',
        status, scale: { min: -12, max: 16, goodMin: -10, goodMax: 4, okMin: -14, okMax: 8 },
        summary: status === 'good' ? 'Höfterna stannar kvar och roterar i stället för att trycka fram mot bollen.'
          : `Höfterna trycks ${r0(v)} cm fram mot bollen i träffen. Armarna blir trånga, och du måste parera med händerna.`,
        drill: status === 'good' ? '' : 'Samma stolövning: håll baken mot stolen eller väggen genom träffen och känn att höfterna roterar bakåt.',
      });
    }

    // Huvudet mot bollen
    {
      const v = (b.head(imp).x - b.head(a).x) * fwd * cm;
      const status = grade(v, -6, 4, -10, 8);
      add({
        id: 'headBack', name: 'Huvudet mot bollen', value: r1(v), unit: 'cm',
        display: v >= 0 ? `${r0(v)} cm mot bollen` : `${r0(-v)} cm bort från bollen`, words: ['cm mot bollen', 'cm bort från bollen'],
        detail: 'Huvudets rörelse framåt eller bakåt från uppställning till träff',
        status, scale: { min: -12, max: 14, goodMin: -6, goodMax: 4, okMin: -10, okMax: 8 },
        summary: status === 'good' ? 'Huvudet håller avståndet till bollen. Bra balans.'
          : v > 0 ? `Huvudet rör sig ${r0(v)} cm mot bollen. Vikten hamnar på tårna, och träffen blir ojämn.`
            : `Huvudet drar sig ${r0(-v)} cm bort från bollen. Vikten går mot hälarna, och klubban hamnar lätt längre in.`,
        drill: status === 'good' ? '' : 'Tänk på att ha vikten mitt under fötterna, varken på tå eller häl. Svinga långsamt och känn att du står kvar i balans i avslutet.',
      });
    }

    // Bakre knät
    {
      const kA = angleAt(g(trail.hip, a), g(trail.kn, a), g(trail.an, a));
      const kT = angleAt(g(trail.hip, top), g(trail.kn, top), g(trail.an, top));
      const v = kT - kA; // positivt = rakare i toppen
      const status = grade(v, -10, 10, -15, 20);
      add({
        id: 'trailKnee', name: `${trailName[0].toUpperCase() + trailName.slice(1)} knä i baksvingen`, value: r0(v), unit: '°',
        display: v >= 0 ? `${r0(v)}° rakare` : `${r0(-v)}° mer böjt`, words: ['° rakare', '° mer böjt'],
        detail: `Knävinkel ${r0(kA)}° i uppställningen, ${r0(kT)}° i toppen`,
        status, scale: { min: -15, max: 35, goodMin: -10, goodMax: 10, okMin: -15, okMax: 20 },
        summary: status === 'good' ? `${trailName[0].toUpperCase() + trailName.slice(1)} knä behåller böjningen i baksvingen. Det ger en stabil bas att rotera mot.`
          : v > 0 ? `${trailName[0].toUpperCase() + trailName.slice(1)} knä sträcks ut ${r0(v)}° i baksvingen. Då tappar du hållningen och höjden, och det blir svårt att träffa rent.`
            : `${trailName[0].toUpperCase() + trailName.slice(1)} knä böjs mer i baksvingen. Du sjunker ihop, vilket kan ge duff.`,
        drill: status === 'good' ? '' : 'Lägg en boll under utsidan av bakre foten. Gör baksvingar där knät behåller sin böjning och vikten ligger på insidan av foten.',
      });
    }

    // Händernas väg i nedsvingen (över toppen)
    {
      const topY = ph.hy[top], addrY = ph.hy[a];
      const crossX = (from, to, step, y) => {
        for (let i = from; i !== to; i += step) {
          const y1 = ph.hy[i], y2 = ph.hy[i + step];
          if ((y1 - y) * (y2 - y) <= 0 && y1 !== y2) return ph.hx[i] + ((ph.hx[i + step] - ph.hx[i]) * (y - y1)) / (y2 - y1);
        }
        return NaN;
      };
      const diffs = [];
      for (let k = 0; k < 8; k++) {
        const y = topY + (0.15 + (0.45 * k) / 7) * (addrY - topY);
        const xb = crossX(top, a, -1, y), xd = crossX(top, imp, 1, y);
        if (Number.isFinite(xb) && Number.isFinite(xd)) diffs.push((xd - xb) * fwd * cm);
      }
      if (diffs.length >= 3) {
        const v = diffs.reduce((s, d) => s + d, 0) / diffs.length;
        const status = grade(v, -30, 2, -30, 7);
        add({
          id: 'overTop', name: 'Händernas väg i nedsvingen', value: r1(v), unit: 'cm',
          display: v >= 0 ? `${r0(v)} cm utanför baksvingen` : `${r0(-v)} cm innanför baksvingen`, words: ['cm utanför baksvingen', 'cm innanför baksvingen'],
          detail: 'Händernas läge i början av nedsvingen jämfört med baksvingen på samma höjd',
          status, scale: { min: -15, max: 15, goodMin: -15, goodMax: 2, okMin: -30, okMax: 7 },
          summary: status === 'good' ? 'Händerna kommer ner innanför eller på samma bana som i baksvingen. Det ger en bana inifrån som gör det lättare att slå rakt eller med draw.'
            : `Händerna går utåt mot bollen i början av nedsvingen (över toppen). Klubban kommer då utifrån och in, vilket är den vanligaste orsaken till slice och pull.`,
          drill: status === 'good' ? '' : 'Starta nedsvingen med att låta händerna falla rakt ner mot bakre fickan innan axlarna vrider. Lägg en headcover strax utanför bollen och slå utan att träffa den.',
        });
      }
    }
  }

  // Sortering: utfallets kopplingar först, sedan status
  const links = OUTCOMES[opts.outcome]?.links || [];
  for (const m of metrics) m.linked = links.includes(m.id) && m.status !== 'good';
  metrics.sort((x, y) => (STATUS_RANK[x.status] - STATUS_RANK[y.status]) || (Number(y.linked) - Number(x.linked)));

  const phases = { address: a, top, impact: imp, finish: fin };
  const times = Object.fromEntries(Object.entries(phases).map(([k, i]) => [k, frames[i].t]));

  // Referenser för att rita: huvudets och ryggens läge vid uppställningen
  const ref = { head: b.head(a), hip: b.hip(a), sh: b.sh(a), headR: Math.max(dist(g(P.lEar, a), g(P.rEar, a)), chainA * 0.05) };

  return {
    ok: true, view, viewDetected, hand, phases, times, metrics, warnings,
    pts, n, W, H, ref, cmPerPx: cm,
  };
}
