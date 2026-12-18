/* The Covers tab = a list of his songs (#/covers); a click opens that song's practice sheet (#/covers/<id>).
   One practice sheet per song (17 Dec 2026). He approved the cheat sheet (site/frame-cover3.html), then asked for:
   no empty space, HIS cover video instead of the record, and a loop on any part.
   Left: the whole song. Right: the video, the player, the shapes. Top: the order to learn it in. Bottom: theory.
   - Tap a line = loop it. Drag over chords = loop just those. Tap a section name = loop the section. Esc = whole song. Space = play / stop.
   - Three sounds: his cover video (clips of each piece), the original record, and a band (drums + soft chords) that loops without a gap.
   - The whole sheet is scaled to fill the window (fit()).
   Data: window.COVERS (site/covers.js, built by tools/build_covers.py from covers/*.json; format in covers/SPEC.md).
   Saved in progress.json → "covers" → <song id>: { plays, at, steps: {"1": date} }. */
(() => {
const M = window.MJ, esc = M.esc, C = (window.COVERS || {covers: []}).covers;
const $ = s => M.app.querySelector(s), $$ = s => [...M.app.querySelectorAll(s)];
let c = null, rows = [], cells = [], easy = false;  // what the cover really plays is the standard; easy is his choice
let sel = null, src = "cover", rate = 1, climb = false, step = -1, hide = false, loops = 0, on = false, want = null;
try{ easy = localStorage.getItem("crEasy") === "1"; }catch(_){}

const ch = k => c.chords[k], nm = k => ch(k).name || k;
const piece = id => c.pieces.find(p => p.id === id);
const video = k => (c.videos || []).find(v => v.key === k);
const bold = t => esc(t).replace(/\*\*(.+?)\*\*/g, "<b>$1</b>").replace(/\n/g, "<br>");
const NUM = {i: 1, ii: 2, iii: 3, iv: 4, v: 5, vi: 6, vii: 7};  // "iv" → "4m", "bVII" → "♭7"
function num(r){ const m = /^([b#]?)([ivIV]+)(.*)$/.exec(r || ""); if(!m || !NUM[m[2].toLowerCase()]) return r || "";
  return (m[1] === "b" ? "♭" : m[1]) + NUM[m[2].toLowerCase()] + (m[2] === m[2].toLowerCase() ? "m" : "") + m[3]; }
const mine = () => { const S = M.S(), A = S.covers || (S.covers = {}); return A[c.id] || (A[c.id] = {}); };
const seen = () => ((M.S().covers || {})[c.id] || {});
const today = () => new Date().toLocaleDateString("en-CA");
function log(){ const x = mine(); if(x.at === today()) return; x.at = today(); x.plays = (x.plays || 0) + 1; M.touch(); }

/* ---------- the song as rows of chords ---------- */
function layout(){ rows = []; cells = [];
  c.sections.forEach((s, si) => { const P = s.pieces.map(piece), bars = P.reduce((a, p) => a + ((p.bars || []).length || p.len || 4), 0), len = (s.t1 - s.t0) / bars; let t = s.t0, first = true;
    P.forEach(p => { const B = p.bars || []; let pi = 0;
      const row = extra => { rows.push({sec: si, name: first ? s.name : "", p, from: cells.length, bars: [], ...extra}); first = false; return rows[rows.length - 1]; };
      if(!B.length){ const r = row({note: p.note || ""}), L = p.len || 4; cells.push({k: null, t, end: t += len * L, row: rows.length - 1, p, pi: 0, beat: 0, beats: 4 * L}); r.to = cells.length - 1; return; }
      for(let b = 0; b < B.length; b += 4){ const r = row({});
        B.slice(b, b + 4).forEach(bar => { const n = bar.length; r.bars.push(bar.map((k, j) => { cells.push({k, t: t + len * j / n, end: t + len * (j + 1) / n, row: rows.length - 1, p, pi: pi++, beat: 4 * j / n, beats: 4 / n}); return cells.length - 1; })); t += len; });
        r.to = cells.length - 1; } }); }); }
const clipAt = x => { const k = video("cover") && (video("cover").clips || {})[x.p.id]; return k && k.length > x.pi + 1 ? {t: k[x.pi], end: k[x.pi + 1]} : null; };
/* What to play: a list of stretches of the current video, each with the chords in it. null = just let the video run. */
function spans(){ const [a, b] = sel || [0, cells.length - 1], out = [];
  if(src === "cover" && !sel) return null;
  for(let i = a; i <= b; i++){ const x = cells[i], q = src === "cover" ? clipAt(x) : x; if(!q) return null;
    const l = out[out.length - 1]; if(l && Math.abs(l.end - q.t) < .02){ l.end = q.end; l.c.push([q.t, i]); } else out.push({t: q.t, end: q.end, c: [[q.t, i]]}); }
  return out; }

/* ---------- sound: plucked chords and drums ---------- */
let AC = null, OUT = null, noise = null; const PL = {}, OPEN = [40, 45, 50, 55, 59, 64];
function audio(){ if(!AC){ AC = new (window.AudioContext || window.webkitAudioContext)(); OUT = AC.createDynamicsCompressor(); OUT.connect(AC.destination);
    noise = AC.createBuffer(1, AC.sampleRate * .4, AC.sampleRate); const d = noise.getChannelData(0); for(let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; }
  if(AC.state === "suspended") AC.resume(); }
function pluck(m){ if(PL[m]) return PL[m]; const sr = AC.sampleRate, N = Math.round(sr / (440 * 2 ** ((m - 69) / 12))), len = Math.round(sr * 2.2), b = AC.createBuffer(1, len, sr), d = b.getChannelData(0);
  for(let j = 0; j < N; j++) d[j] = Math.random() * 2 - 1; for(let j = 1; j < N; j++) d[j] = (d[j] + d[j - 1]) / 2;
  for(let j = N; j < len; j++) d[j] = .498 * (d[j - N] + d[j - N + 1]); return PL[m] = b; }
function strum(k, t, dur, vol){ shape(k).forEach((f, i) => { if(f === "x") return; const s = AC.createBufferSource(), g = AC.createGain(), a = t + i * .022;
  s.buffer = pluck(OPEN[i] + (c.capo || 0) + +f); g.gain.setValueAtTime(vol, a); g.gain.setValueAtTime(vol, t + dur * .92); g.gain.linearRampToValueAtTime(0.0001, t + dur + .04); s.connect(g); g.connect(band.bus || OUT); s.start(a); s.stop(t + dur + .06); }); }
function drum(kind, t){ const g = AC.createGain(); g.connect(band.bus);
  if(kind === "kick" || kind === "click"){ const o = AC.createOscillator(); o.connect(g);
    if(kind === "kick"){ o.frequency.setValueAtTime(120, t); o.frequency.exponentialRampToValueAtTime(45, t + .11); g.gain.setValueAtTime(.75, t); g.gain.exponentialRampToValueAtTime(.001, t + .24); o.start(t); o.stop(t + .26); }
    else { o.frequency.value = 1150; g.gain.setValueAtTime(.2, t); g.gain.exponentialRampToValueAtTime(.001, t + .06); o.start(t); o.stop(t + .07); } return; }
  const s = AC.createBufferSource(), f = AC.createBiquadFilter(), sn = kind === "snare"; s.buffer = noise; f.type = sn ? "bandpass" : "highpass"; f.frequency.value = sn ? 1900 : 8200; if(sn) f.Q.value = .7;
  g.gain.setValueAtTime(sn ? .34 : kind === "hat" ? .09 : .05, t); g.gain.exponentialRampToValueAtTime(.001, t + (sn ? .17 : .05)); s.connect(f); f.connect(g); s.start(t); s.stop(t + .2); }
/* One hit of his picking, with the notes of the full shape. Each string rings until it is hit again or the chord ends. */
function play1(x, P, k, t, d){ const f = shape(P[k].k || x.k), S = P[k].up ? [...P[k].s].reverse() : P[k].s;
  S.forEach((n, j) => { const fr = f[6 - n]; if(fr === "x") return; let e = k + 1; while(e < P.length && !P[e].s.includes(n)) e++; const a = t + j * .018, z = t + (e - k) * d, s = AC.createBufferSource(), g = AC.createGain();
    s.buffer = pluck(OPEN[6 - n] + (c.capo || 0) + +fr); g.gain.setValueAtTime(P[k].up ? .12 : .24, a); g.gain.setValueAtTime(P[k].up ? .12 : .24, z - .03); g.gain.linearRampToValueAtTime(.0001, z); s.connect(g); g.connect(band.bus); s.start(a); s.stop(z + .02); }); }
const band = {bus: null, timer: 0, next: 0, i: 0, q: []};
function bandStop(){ clearInterval(band.timer); band.timer = 0; band.q = []; if(band.bus){ const b = band.bus; band.bus = null; b.gain.setTargetAtTime(0, AC.currentTime, .015); setTimeout(() => b.disconnect(), 200); } }
function bandStart(){ audio(); bandStop(); band.bus = AC.createGain(); band.bus.connect(OUT); const [a, b] = sel || [0, cells.length - 1], spb = () => 60 / ((c.bpm || 90) * rate);
  band.next = AC.currentTime + .12; band.i = a; for(let k = 0; k < 4; k++){ drum("click", band.next); band.next += spb(); }
  const fill = () => { while(band.next < AC.currentTime + .35){ const x = cells[band.i], q = spb();
      for(let h = 0; h < x.beats * 2; h++){ const p = (x.beat * 2 + h) % 8, t = band.next + h * q / 2; drum(h % 2 ? "hat2" : "hat", t); if(p === 0 || p === 5) drum("kick", t); if(p === 2 || p === 6) drum("snare", t); }
      const P = picks(x);
      if(P){ const d = x.beats * q / P.length; P.forEach((p, k) => { band.q.push([band.next + k * d, band.i, k]); play1(x, P, k, band.next + k * d, d); }); }
      else { if(x.k) strum(x.k, band.next, x.beats * q, .13); band.q.push([band.next, band.i, 0]); }
      band.next += x.beats * q;
      if(++band.i > b){ band.i = a; band.q.push([band.next, "loop"]); looped(); } } };
  fill(); band.timer = setInterval(() => { fill(); while(band.q.length && AC.currentTime >= band.q[0][0] - .02){ const [, i, k] = band.q.shift(); if(i === "loop") count(); else mark(i, k); } }, 25); }

/* ---------- video ---------- */
let yt = null, ready = false, api = null, vid = "", timer = 0, SP = null, si = 0, hop = null, clock = {v: -1, at: 0};
const loadApi = () => api || (api = new Promise((ok, no) => { if(window.YT && YT.Player) return ok(); window.onYouTubeIframeAPIReady = ok;
  const s = document.createElement("script"); s.src = "https://www.youtube.com/iframe_api"; s.onerror = () => { api = null; no(); }; document.head.appendChild(s); }));
/* YouTube only reports its time a few times a second: fill in between. */
function now(){ const v = yt.getCurrentTime(), p = performance.now(); if(v !== clock.v) clock = {v, at: p}; return v + Math.min(.6, (p - clock.at) / 1000 * (yt.getPlaybackRate ? yt.getPlaybackRate() : 1)); }
function seek(t){ hop = {t, at: performance.now()}; yt.seekTo(Math.max(0, t), true); }
const LEAD = .5;  // seconds of run-up before a looped part, so the hand can get there
function tick(){ if(!yt || !ready || yt.getPlayerState() !== 1) return; const t = now();
  if(hop){ if(Math.abs(t - hop.t) > .7 && performance.now() - hop.at < 1500) return; hop = null; }
  if(!SP) { const f = free(t); return mark(f, slot(f, t)); } const s = SP[si]; let i = -1; s.c.forEach(([a, j]) => { if(t >= a - .05) i = j; });
  if(t >= s.end - .03){ if(si < SP.length - 1){ si++; return Math.abs(SP[si].t - t) > .3 ? seek(SP[si].t) : 0; }
    if(!sel){ mark(-1); return; } si = 0; looped(); count(); return seek(SP[0].t - LEAD); }
  mark(i, slot(i, t)); }
const slot = (i, t) => { if(i < 0) return 0; const x = cells[i], P = picks(x), q = src === "cover" && clipAt(x) || x; return P ? Math.max(0, Math.min(P.length - 1, Math.floor((t + .03 - q.t) / (q.end - q.t) * P.length))) : 0; };
/* The lesson running on its own: if he is playing one of the pieces right now, light it up. */
function free(t){ if(src !== "cover") return -1; for(const id in (video("cover").clips || {})){ const k = video("cover").clips[id]; if(t >= k[0] && t < k[k.length - 1]){ const a = cells.findIndex(x => x.p.id === id); let n = 0; k.forEach((x, j) => { if(t >= x) n = j; }); return a + Math.min(n, k.length - 2); } } return -1; }
function fail(){ const v = video(src) || {}; kill(); setOn(false); const b = $("#crV"); if(b) b.innerHTML = `<a class="cr-err" href="https://www.youtube.com/watch?v=${esc(v.vid)}" target="_blank" rel="noopener">This video won't play here.<br>Open it on YouTube →</a>`; }
function kill(){ clearInterval(timer); timer = 0; ready = false; vid = ""; hop = null; if(yt){ try{ yt.destroy(); }catch(_){} yt = null; } }
async function ytStart(at){ const v = video(src); SP = at == null ? spans() : null; si = 0; const t = at != null ? at : SP ? (sel ? SP[0].t - LEAD : 0) : 0, song = c;
  clearInterval(timer); timer = setInterval(tick, 25);
  if(yt && ready){ if(vid !== v.vid){ vid = v.vid; hop = {t, at: performance.now()}; yt.loadVideoById({videoId: vid, startSeconds: t}); } else seek(t); yt.setPlaybackRate(rate); yt.playVideo(); return; }
  if(yt) return; vid = v.vid; $("#crV").classList.add("load");
  try{ await loadApi(); }catch(_){ return fail(); }
  if(c !== song || !$("#crV") || yt) return; const d = document.createElement("div"); $("#crV").replaceChildren(d);
  yt = new YT.Player(d, {videoId: vid, width: "100%", height: "100%", host: "https://www.youtube-nocookie.com", playerVars: {rel: 0, playsinline: 1, start: Math.floor(t)},
    events: {onReady: () => { ready = true; if(want && src !== "band") start(want.at); }, onError: fail,
      onStateChange: e => { if(src === "band") return; if(e.data === 1){ if(!want) want = {}; yt.setPlaybackRate(rate); setOn(true); } if(e.data === 2 || e.data === 0) setOn(false); }}}); }

/* ---------- player ---------- */
function setOn(v){ on = v; const b = $("#crPlay"); if(b){ b.textContent = v ? "Stop" : "Play"; b.classList.toggle("on", v); } if(!v) mark(-1); }
function start(at){ want = {at}; loops = 0; log(); if(src === "cover" && sel && !spans()){ src = video("song") ? "song" : "band"; M.toast("He doesn't play that part through. Here's the original."); }
  if(src === "band"){ if(yt && ready) yt.pauseVideo(); clearInterval(timer); bandStart(); setOn(true); } else { bandStop(); ytStart(at); } bar(); }
function stop(){ want = null; bandStop(); if(yt && ready) yt.pauseVideo(); setOn(false); }
const RATES = () => src === "band" ? [.5, .6, .7, .8, .9, 1] : [.5, .75, 1];
function setRate(r){ rate = r; if(yt && ready && src !== "band") yt.setPlaybackRate(r); const e = $("#crRate"); if(e) e.textContent = Math.round(r * 100) + "%"; }
const nudge = d => { const R = RATES(); setRate(d > 0 ? R.find(x => x > rate + .01) || 1 : [...R].reverse().find(x => x < rate - .01) || R[0]); };
function looped(){ band.n = loops + 1; if(climb && sel && (loops + 1) % 4 === 0 && rate < 1) nudge(1); }
function count(){ loops++; const e = $("#crN"); if(e) e.textContent = loops ? " · " + loops + (loops > 1 ? " times" : " time") : ""; }
let last = -1, lastK = -1;
function mark(i, k = 0){ if(i === last && k === lastK) return; const same = i === last; last = i; lastK = k; lit(i, k);
  const P = i >= 0 && cells[i] && picks(cells[i]); if(P && P.some(p => p.k)){ $$(".cr-shape.hit").forEach(e => e.classList.remove("hit")); box4(P[k].k || cells[i].k, "hit"); }
  if(same) return; $$(".hit").forEach(e => e.classList.remove("hit")); $$(".soon").forEach(e => e.classList.remove("soon")); if(i < 0 || !cells[i]) return;
  const e = $(`.cr-c[data-i="${i}"]`); if(e){ e.classList.add("hit"); if($(".cr.phone")){ const L = e.closest(".cr-ln"), S = $(".cr-song"), a = L.offsetTop - S.offsetTop, z = S.scrollTop; if(a < z || a + L.offsetHeight > z + S.clientHeight) S.scrollTo({top: a - S.clientHeight / 3, behavior: "smooth"}); } } const kk = cells[i].k; if(!(P && P[k].k)) box4(kk, "hit");
  const [a, b] = sel || [0, cells.length - 1], n = cells[i < b ? i + 1 : a]; if(n.k && n.k !== kk) box4(n.k, "soon"); }
const box4 = (k, cl) => { const e = k && $$(".cr-shape").find(x => x.dataset.crk === k); if(e) e.classList.add(cl); };

/* ---------- his picking hand: which strings, when (pieces → picks) ---------- */
const picks = x => { const s = x && x.k && x.p.picks && x.p.picks[x.pi]; return s ? s.trim().split(/\s+/).map(t => { const [h, k] = t.split("@"); let S = [...h].filter(d => d >= "1" && d <= "6").map(Number);
  if(S.length && easy && ch(x.k).easy){ const f = shape(x.k), ok = [6, 5, 4, 3, 2, 1].filter(n => f[6 - n] !== "x"), L = S.filter(n => ok.includes(n)); S = L.length ? L : [ok[0]]; }  // easy shape: a muted bass moves to its lowest string
  return {up: h[0] === "^", s: S, k}; }) : null; };
let shown = "";
/* The bar around chord i, thick low E on top, as his camera shows the strings. */
function pickBar(i, force){ const e = $("#crPick"); if(!e || !cells[i]) return; const r = rows[cells[i].row], B = r.bars.find(b => b.includes(i)), id = B ? B.join() : ""; if(id === shown && !force) return; shown = id;
  if(!B || !B.some(j => picks(cells[j]))){ e.innerHTML = ""; return; }
  const W = 62, L = 30, Y = n => 27 + (6 - n) * 16, cols = []; B.forEach(j => (picks(cells[j]) || []).forEach((p, k) => cols.push({j, k, p}))); const w = L + cols.length * W + 4;
  let s = ""; cols.forEach((o, n) => { s += `<rect class="cr-col" data-j="${o.j}" data-k="${o.k}" x="${L + n * W}" y="19" width="${W}" height="113"/>`; });
  ["e", "B", "G", "D", "A", "E"].forEach((t, n) => { s += `<text x="4" y="${Y(n + 1) + 4.5}" font-family="JetBrains Mono" font-size="13" fill="#8C8A86">${t}</text><line x1="${L - 8}" x2="${w - 4}" y1="${Y(n + 1)}" y2="${Y(n + 1)}" stroke="#58575A" stroke-width="${1 + n * .32}"/>`; });
  cols.forEach((o, n) => { const x = L + n * W + W / 2, S = o.p.s; if(!o.k) s += `<text x="${x}" y="13" text-anchor="middle" font-family="Archivo" font-weight="800" font-size="16" fill="${r.p.color}">${esc(nm(cells[o.j].k))}</text>`;
    if(o.p.k) s += `<text x="${x}" y="13" text-anchor="middle" font-family="Archivo" font-weight="700" font-size="12" fill="#D9D6D0">${esc(nm(o.p.k))}</text>`;
    if(S.length > 1) s += `<line x1="${x}" x2="${x}" y1="${Y(Math.min(...S))}" y2="${Y(Math.max(...S))}" stroke="#EFECE6" stroke-width="3"/>`;
    S.forEach(q => { s += `<circle cx="${x}" cy="${Y(q)}" r="${o.p.up ? 4.5 : 6.8}" fill="${o.p.up ? "#8C8A86" : "#EFECE6"}"/>`; }); if(o.p.up) s += `<text x="${x + 13}" y="${Y(S[0]) + 5}" font-size="14" fill="#D9D6D0">↑</text>`;
    s += `<text x="${x}" y="128" text-anchor="middle" font-family="JetBrains Mono" font-size="13" fill="${n % 2 ? "#8C8A86" : "#EFECE6"}">${n % 2 ? "&amp;" : n / 2 + 1}</text>`; });
  e.innerHTML = `<svg viewBox="0 0 ${w} 133" role="img" aria-label="Which strings he picks in this bar">${s}</svg>`; }
function lit(i, k){ if(i >= 0) pickBar(i); $$(".cr-col.on").forEach(e => e.classList.remove("on")); const e = i >= 0 && $(`.cr-col[data-j="${i}"][data-k="${k}"]`); if(e) e.classList.add("on"); }

/* ---------- drawing ---------- */
const shape = k => (easy && ch(k).easy || ch(k).full).split(/\s+/);
const fing = k => ((easy && ch(k).easy ? ch(k).easyF : ch(k).fullF) || "").split(/\s+/);
function box(k){ const f = shape(k), F = fing(k), used = f.filter(x => x !== "x" && +x > 0).map(Number), hi = Math.max(0, ...used), base = hi <= 4 ? 1 : Math.min(...used), X = i => 18 + i * 16;
  let s = `<text x="58" y="16" text-anchor="middle" fill="currentColor" font-family="Archivo" font-weight="800" font-size="19">${esc(nm(k))}</text>`;
  f.forEach((x, i) => { s += `<line x1="${X(i)}" x2="${X(i)}" y1="36" y2="108" stroke="${x === "x" ? "#34343a" : "#EFECE6"}" stroke-width="1.5"/>`;
    if(x === "x") s += `<text x="${X(i)}" y="31" text-anchor="middle" font-family="Inter" font-weight="700" font-size="11" fill="#FF5A4F">✕</text>`;
    if(x === "0") s += `<circle cx="${X(i)}" cy="27" r="3.6" fill="none" stroke="#EFECE6" stroke-width="1.4"/>`; });
  for(let r = 0; r < 5; r++) s += `<line x1="18" x2="98" y1="${36 + r * 18}" y2="${36 + r * 18}" stroke="${!r && base === 1 ? "#EFECE6" : "#6b6a68"}" stroke-width="${!r && base === 1 ? 3 : 1}"/>`;
  f.forEach((x, i) => { if(x === "x" || !(+x > 0)) return; const y = 36 + (x - base) * 18 + 9; s += `<circle cx="${X(i)}" cy="${y}" r="7.4" fill="#EFECE6"/>` + (+F[i] ? `<text x="${X(i)}" y="${y + 3.8}" text-anchor="middle" font-family="Inter" font-weight="700" font-size="10.5" fill="#0B0B0C">${F[i]}</text>` : ""); });
  if(base > 1) s += `<text x="108" y="49" fill="#EFECE6" font-family="JetBrains Mono" font-size="12">${base}</text>`;
  return `<button class="cr-shape" data-crk="${esc(k)}" title="${ch(k).see && video("cover") ? "Watch him teach it" : "Hear it"}"><svg viewBox="4 0 122 112" role="img" aria-label="${esc(nm(k))}: ${esc(f.join(" "))}">${s}</svg></button>`; }
/* Only the shapes you need: the chords of the looped part, otherwise every chord you don't already know. */
function shapes(){ const want = sel ? [...new Set(cells.slice(sel[0], sel[1] + 1).map(x => x.k).filter(Boolean).flatMap(k => ch(k).with ? [k, ch(k).with] : [k]))] : Object.keys(c.chords).filter(k => !ch(k).known); return want.map(box).join(""); }
function song(){ return rows.map((r, n) => `<div class="cr-ln${r.name && n ? " new" : ""}" style="--c:${r.p.color}" data-row="${n}">${r.name ? `<button class="cr-sec" data-crsec="${r.sec}" title="Loop the whole section">${esc(r.name)}</button>` : "<span></span>"}`
  + (r.bars.length ? r.bars.map(b => `<div>${b.map(i => { const k = cells[i].k, t = nm(k); return `<span class="cr-c" data-i="${i}"><b class="${t.length > 3 ? "l" : ""}">${esc(t)}</b><i class="${ch(k).out ? "out" : ""}">${esc(num(ch(k).roman))}</i></span>`; }).join("")}</div>`).join("") : `<p class="cr-c" data-i="${r.from}">${esc(r.note)}</p>`) + `</div>`).join(""); }
const tg = (key, val, list) => `<span class="cr-tg">${list.map(([v, t, h]) => `<button class="${v === val ? "on" : ""}" data-${key}="${v}"${h ? ` title="${esc(h)}"` : ""}>${t}</button>`).join("")}</span>`;
function name(){ if(!sel) return ""; const [a, b] = sel, ra = rows[cells[a].row], A = c.sections[ra.sec].name, ks = [...cells.slice(a, b + 1)].map(x => x.k ? nm(x.k) : "…"); return `${esc(A)}: <b>${esc(ks.length > 9 ? ks.slice(0, 8).join(" ") + " …" : ks.join(" "))}</b>`; }
function bar(){ const b = $("#crBar"); if(!b) return; const S = c.steps || [];
  b.innerHTML = `<div class="cr-b1"><button class="btn red cr-play${on ? " on" : ""}" id="crPlay">${on ? "Stop" : "Play"}</button>
    ${tg("crsrc", src, [...(video("cover") ? [["cover", "Your cover", "The video you follow"]] : []), ...(video("song") ? [["song", "Original", "The record"]] : []), ["band", "Drums", "Drums plus his picking. No gap when it loops."]])}
    <span class="cr-rate"><button data-crrate="-1" aria-label="Slower">−</button><b id="crRate">${Math.round(rate * 100)}%</b><button data-crrate="1" aria-label="Faster">+</button></span>
    <button class="cr-opt${climb ? " on" : ""}" data-crclimb title="While looping: a bit faster every 4 times">Speed up</button>
    <button class="cr-opt${hide ? " on" : ""}" data-crhide title="Play it from memory. Tap a chord to peek.">Hide chords</button></div>
  <div class="cr-b2">${sel ? `<span class="cr-loop">↻ ${name()}<span id="crN">${loops ? " · " + loops + " times" : ""}</span></span><button data-crclear>Whole song</button>${step >= 0 ? `<button class="cr-got" data-crgot>${seen().steps && seen().steps[step + 1] ? "Not yet" : "Got it ✓"}</button>` : ""}` : `<span>Tap a line to loop it. Drag over chords to loop just those.</span>`}</div>`;
  const o = $(".cr-opts"); if(o) o.innerHTML = `<button class="cr-opt${climb ? " on" : ""}" data-crclimb>Speed up</button><p>While a part loops: a bit faster every 4 times, up to full speed.</p>
    <button class="cr-opt${hide ? " on" : ""}" data-crhide>Hide chords</button><p>Play it from memory. Tap a chord to peek.</p>
    ${Object.values(c.chords).some(d => d.easy) ? `${tg("creasy", easy ? "1" : "0", [["0", "Full"], ["1", "Easy"]])}<p>Full = the shapes he plays. Easy = fewer strings, same sound.</p>` : ""}
    <button class="cr-opt" data-crfs>Full screen</button><p>Hides the browser bars. Best: add this page to your home screen, it then opens like an app.</p>${window.APPV ? `<span></span><p class="cr-ver">Version ${esc(window.APPV)}</p>` : ""}`;
  const d = seen().steps || {}, nx = S.findIndex((_, i) => !d[i + 1]);
  $$(".cr-st").forEach((e, i) => { e.classList.toggle("done", !!d[i + 1]); e.classList.toggle("now", i === (step >= 0 ? step : nx)); e.querySelector("i").textContent = d[i + 1] ? "✓" : i + 1; });
  $$(".cr-c").forEach(e => { const i = +e.dataset.i; e.classList.toggle("in", !!sel && i >= sel[0] && i <= sel[1]); });
  $(".cr-song").classList.toggle("some", !!sel); $(".cr").classList.toggle("hidden", hide); }
function pick(a, b, st = -1){ sel = a == null ? null : [a, b]; step = st; mark(-1); $(".cr-shapes").innerHTML = shapes(); pickBar(sel ? sel[0] : 0, true); const was = on;
  if(sel) start(); else { bar(); if(was){ if(src === "band") start(); else if(src === "song"){ SP = spans(); si = 0; } else SP = null; } } }
function go(i){ const s = c.steps[i]; if(s.src) src = s.src; else if(video("cover")) src = "cover"; climb = !s.all && !s.rate; setRate(s.rate || (s.all ? 1 : .5)); if(s.all){ src = video("song") ? "song" : src; pick(null, null, i); start(); } else { const r = rows[s.line]; pick(r.from + (s.from || 0), s.to == null ? r.to : r.from + s.to, i); } }

/* Scale the sheet so it fills the window exactly, on any screen. */
function fit(){ const e = $(".cr.sheet"); if(!e) return; const W = document.documentElement.clientWidth, H = innerHeight - (document.querySelector(".top") || {offsetHeight: 0}).offsetHeight - 3;
  e.style.zoom = 1; e.style.width = ""; e.style.height = ""; const ph = innerHeight < 560 && W > innerHeight;  // a phone held sideways: its own layout
  e.classList.toggle("phone", ph); document.documentElement.classList.toggle("crph", ph); e.classList.toggle("narrow", W < 1000 && !ph);
  if(ph){ const b = getComputedStyle(document.body), px = k => parseFloat(b[k]) || 0, w = W - px("paddingLeft") - px("paddingRight"), h = H - px("paddingTop") - px("paddingBottom");  // minus the notch / rounded corners
    const z = Math.min(w / 800, h / 372); e.style.width = w / z + "px"; e.style.height = h / z + "px"; e.style.zoom = z; window.scrollTo(0, 0); return; }
  if(W < 1000) return;
  let lo = .6, hi = 3; for(let k = 0; k < 11; k++){ const z = (lo + hi) / 2; e.style.width = W / z + "px"; (e.offsetHeight * z <= H && W / z >= 1180) ? lo = z : hi = z; }
  e.style.width = W / lo + "px"; e.style.zoom = lo; }

/* All his songs, the current one first. */
function list(){ c = null; const A = M.S().covers || {};
  M.app.innerHTML = `<div class="cr-list"><h1>Covers</h1><div class="cr-cards">${C.map((x, i) => { const n = (x.steps || []).length, d = Object.keys((A[x.id] || {}).steps || {}).length, v = (x.videos || []).find(v => v.key === "cover") || (x.videos || [])[0];
    return `<a class="cr-card" href="#/covers/${esc(x.id)}"><span class="cr-pic" style="background-image:url(https://i.ytimg.com/vi/${esc(v.vid)}/hqdefault.jpg)"></span><b>${esc(x.title)}</b><span>${esc(x.artist)}</span>
      ${n ? `<span class="cr-prog" role="img" aria-label="${d} of ${n} steps done">${x.steps.map((_, k) => `<i class="${((A[x.id] || {}).steps || {})[k + 1] ? "f" : ""}"></i>`).join("")}</span><small>${d >= n ? "Learned" : d ? d + " of " + n + " steps" : "Not started"}</small>` : ""}</a>`; }).join("")}</div></div>`; }

function view(){ bandStop(); kill(); on = false; const id = location.hash.replace(/^#\/?covers\/?/, "");
  if(!C.length){ M.app.innerHTML = `<div class="cr"><h1>Covers</h1><p>No song is ready yet. Add one from the panel and your tutor will prep it.</p></div>`; return; }
  if(!C.some(x => x.id === id)) return list();
  c = C.find(x => x.id === id); layout(); sel = null; step = -1; on = false; rate = 1; climb = false; hide = false; loops = 0; last = -1; src = video("cover") ? "cover" : video("song") ? "song" : "band";
  const pv = video(src) || video("song");
  M.app.innerHTML = `<div class="cr sheet">
    <div class="cr-t"><a class="cr-home" href="#/covers" aria-label="All songs">‹</a><h1>${esc(c.title)}</h1><nav class="cr-tabs">${[["song", "Song"], ["sts", "Steps"], ["th", "Theory"], ["opt", "Options"]].map(([k, t], n) => `<button class="${n ? "" : "on"}" data-crtab="${k}">${t}</button>`).join("")}</nav><button class="cr-fs" data-crfs aria-label="Full screen" title="Full screen">⛶</button><span>${esc(c.facts || c.artist)}</span><p>${esc(c.count || "")}</p></div>
    ${(c.steps || []).length ? `<div class="cr-sts">${c.steps.map((s, i) => `<button class="cr-st" data-crstep="${i}"><i>${i + 1}</i><span><b>${esc(s.t)}</b><small>${esc(s.s || "")}</small></span></button>`).join("")}</div>` : ""}
    <section class="cr-left"><div class="cr-song">${song()}</div><div class="cr-low">${c.pieces.some(p => p.picks) ? `<div class="cr-pickw"><h3>Picking hand${c.pickNote ? ` <small>${esc(c.pickNote)}</small>` : ""}</h3><div id="crPick"></div></div>` : ""}
      ${(c.tips || []).length ? `<ul class="cr-tips">${c.tips.map(([a, b]) => `<li><i>${esc(a)}</i> ${esc(b)}</li>`).join("")}</ul>` : ""}</div></section>
    <section class="cr-side"><div class="cr-v" id="crV">${pv ? `<button id="crPoster" aria-label="Play" style="background-image:url(https://i.ytimg.com/vi/${esc(pv.vid)}/hqdefault.jpg)"></button>` : ""}</div>
      <div class="cr-bar" id="crBar"></div>
      <div class="cr-sh"><div class="cr-shapes">${shapes()}</div>${Object.values(c.chords).some(d => d.easy) ? tg("creasy", easy ? "1" : "0", [["0", "Full"], ["1", "Easy"]]) : ""}</div></section>
    <section class="cr-opts"></section>
    ${(c.theory || []).length ? `<section class="cr-th">${c.theory.map(x => `<div><h3>${esc(x.h)}</h3><p>${bold(x.t)}</p></div>`).join("")}${(c.tips || []).length ? `<ul class="cr-tips cr-tips2">${c.tips.map(([a, b]) => `<li><i>${esc(a)}</i> ${esc(b)}</li>`).join("")}</ul>` : ""}</section>` : ""}
  </div>`; bar(); shown = ""; pickBar(0, true); fit(); if(document.fonts) document.fonts.ready.then(fit); }

/* ---------- input ---------- */
const here = () => c && location.hash.startsWith("#/covers") && $(".cr.sheet");
let drag = null;
const cellAt = e => { const t = document.elementFromPoint(e.clientX, e.clientY), x = t && t.closest(".cr-c"); return x ? +x.dataset.i : -1; };
const paint = () => { const a = Math.min(drag.a, drag.b), b = Math.max(drag.a, drag.b); $$(".cr-c").forEach(x => x.classList.toggle("drag", drag.a !== drag.b && +x.dataset.i >= a && +x.dataset.i <= b)); };
document.addEventListener("pointerdown", e => { if(!here() || e.button || !e.target.closest(".cr-song")) return; const i = cellAt(e); if(i >= 0){ drag = {a: i, b: i}; e.preventDefault(); } });
document.addEventListener("pointermove", e => { if(!drag) return; const i = cellAt(e); if(i >= 0 && i !== drag.b){ drag.b = i; paint(); } });
document.addEventListener("pointerup", e => { if(!drag) return; const {a, b} = drag; drag = null; $$(".drag").forEach(x => x.classList.remove("drag")); if(!here()) return;
  if(a !== b) return pick(Math.min(a, b), Math.max(a, b));
  if(hide){ const x = $(`.cr-c[data-i="${a}"]`); if(x && !x.classList.contains("peek")){ x.classList.add("peek"); setTimeout(() => x.classList.remove("peek"), 1500); return; } }
  const r = rows[cells[a].row]; if(sel && sel[0] === r.from && sel[1] === r.to && on) pick(null); else pick(r.from, r.to); });
document.addEventListener("pointerover", e => { if(on || drag || !here()) return; const x = e.target.closest(".cr-song .cr-c"); if(x) pickBar(+x.dataset.i); });
document.addEventListener("pointercancel", () => { drag = null; });
const tab = k => { const e = $(".cr.sheet"); if(!e) return; e.dataset.tab = k; $$("[data-crtab]").forEach(b => b.classList.toggle("on", b.dataset.crtab === k)); };
document.addEventListener("click", e => { if(!here() || !e.target.closest(".cr")) return; const q = s => e.target.closest(`[data-${s}]`); let x;
  if(x = q("crtab")) return tab(x.dataset.crtab);
  if(q("crfs")){ const d = document.documentElement; (document.fullscreenElement ? document.exitFullscreen() : d.requestFullscreen ? d.requestFullscreen() : Promise.reject()).then(() => screen.orientation && screen.orientation.lock && screen.orientation.lock("landscape").catch(() => {})).catch(() => {}); return; }
  if(q("crstep") && $(".cr.phone")) tab("song");
  if(e.target.closest("#crPlay")) return on ? stop() : start();
  if(e.target.closest("#crPoster")) return start();
  if(x = q("crstep")) return go(+x.dataset.crstep);
  if(x = q("crsec")){ const R = rows.filter(r => r.sec === +x.dataset.crsec); return pick(R[0].from, R[R.length - 1].to); }
  if(x = q("crsrc")){ const was = on || sel; stop(); src = x.dataset.crsrc; if(!RATES().includes(rate)) setRate(RATES().find(r => r >= rate) || 1); bar(); return was ? start() : undefined; }
  if(x = q("crrate")) return nudge(+x.dataset.crrate);
  if(q("crclimb")){ climb = !climb; return bar(); }
  if(q("crhide")){ hide = !hide; return bar(); }
  if(q("crclear")) return pick(null);
  if(q("crgot")){ const m = mine(), d = m.steps || (m.steps = {}); if(d[step + 1]) delete d[step + 1]; else { d[step + 1] = today(); stop(); step = c.steps.findIndex((_, i) => !d[i + 1]); M.toast(step < 0 ? "You own this song. Now make it yours." : "Next: " + c.steps[step].t); step = -1; sel = null; climb = false; setRate(1); $(".cr-shapes").innerHTML = shapes(); } M.touch(); return bar(); }
  if(x = q("creasy")){ easy = x.dataset.creasy === "1"; try{ localStorage.setItem("crEasy", easy ? "1" : "0"); }catch(_){} $(".cr-shapes").innerHTML = shapes(); $$("[data-creasy]").forEach(b => b.classList.toggle("on", b === x)); pickBar(last >= 0 ? last : sel ? sel[0] : 0, true); if(last >= 0) lit(last, lastK); return; }
  if(x = q("crk")){ const k = x.dataset.crk; if(ch(k).see != null && video("cover")){ src = "cover"; sel = null; step = -1; setRate(1); const keep = $(".cr-shapes").innerHTML; start(ch(k).see); $(".cr-shapes").innerHTML = keep; } else { stop(); audio(); strum(k, AC.currentTime + .03, 2, .22); } } });
document.addEventListener("keydown", e => { if(!here() || (e.target.matches && e.target.matches("input,textarea"))) return;
  if(e.key === " "){ e.preventDefault(); if(document.activeElement && document.activeElement.blur) document.activeElement.blur(); on ? stop() : start(); } if(e.key === "Escape" && sel) pick(null); });
window.addEventListener("hashchange", () => { if(!location.hash.startsWith("#/covers")){ bandStop(); kill(); on = false; } });
window.addEventListener("resize", () => { if(here()) fit(); });
window.COVERVIEW = view;
// app.js may route before this file has loaded: draw now if we are already here.
if(location.hash.startsWith("#/covers") && document.querySelector("[data-nav=covers].on")) view();
})();
