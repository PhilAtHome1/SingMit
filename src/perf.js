// Synthetische "Aufführung" eines Liedes (Gitarre, Flöte, Kinderstimmen) für Demo und Tests
const mtof = m => 440 * Math.pow(2, (m - 69) / 12);

function rng(seed) { let s = seed >>> 0 || 1; return () => { s ^= s << 13; s >>>= 0; s ^= s >> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; }; }

export function renderPerformance(song, seq, opts = {}) {
  const sr = opts.sr || 22050;
  const T = opts.T || 0;
  const rnd = rng(opts.seed || 7);
  const baseBpm = song.bpm * (opts.tempoScale || 1);
  const wob = opts.tempoWobble ?? 0.06;
  const bpb = song.beatsPerBar;
  // Vorspiel: letzte zwei Zeilen (Flöte + Gitarre) oder nur Akkorde
  const preLines = opts.prelude === 'none' ? [] : song.lines.slice(-Math.min(2, song.lines.length));
  const preLen = preLines.length ? (song.total - preLines[0].start) : 0;
  const preStart = -preLen - (opts.countIn ?? bpb);
  // Beat -> Zeit (Tempo schwankt langsam)
  const step = 1 / 32, b0 = preStart, b1 = seq.total + bpb;
  const nSteps = Math.ceil((b1 - b0) / step) + 1;
  const times = new Float64Array(nSteps);
  let t = 0.5;
  for (let i = 0; i < nSteps; i++) {
    times[i] = t;
    const f = 1 + wob * Math.sin(2 * Math.PI * t / 17) + wob * 0.5 * Math.sin(2 * Math.PI * t / 7.3);
    t += step * 60 / (baseBpm * f);
  }
  const timeAt = b => { const x = (b - b0) / step; const i = Math.max(0, Math.min(nSteps - 2, Math.floor(x))); return times[i] + (times[i + 1] - times[i]) * (x - i); };
  const beatAt = time => { let lo = 0, hi = nSteps - 1; while (lo < hi - 1) { const m = (lo + hi) >> 1; if (times[m] <= time) lo = m; else hi = m; } return b0 + (lo + (time - times[lo]) / (times[lo + 1] - times[lo])) * step; };
  const dur = timeAt(b1) + 1;
  const buf = new Float32Array(Math.ceil(dur * sr));

  function tone(t0, len, freq, amps, env, vib = 0, vibRate = 5, gain = 1, det = 0) {
    const s0 = Math.floor(t0 * sr), n = Math.floor(len * sr);
    const ph = new Float64Array(amps.length).map(() => rnd() * 6.28);
    for (let i = 0; i < n && s0 + i < buf.length; i++) {
      const tt = i / sr;
      const e = env(tt, len);
      if (e < 1e-4 && tt > 0.1) continue;
      const fm = freq * (1 + det + vib * Math.sin(2 * Math.PI * vibRate * tt));
      let v = 0;
      for (let h = 0; h < amps.length; h++) {
        ph[h] += 2 * Math.PI * fm * (h + 1) / sr;
        if (amps[h]) v += amps[h] * Math.sin(ph[h]);
      }
      buf[s0 + i] += v * e * gain;
    }
  }
  const pluckEnv = k => (tt) => Math.min(1, tt * 400) * Math.exp(-tt * k);
  const sustEnv = (att, rel) => (tt, len) => Math.min(1, tt / att) * Math.min(1, Math.max(0, (len - tt) / rel));

  // Noten-Ereignisse
  const melody = [];
  preLines.forEach(l => { for (let i = l.first; i <= l.last; i++) { const n = song.notes[i]; melody.push({ b: n.t - song.total, d: n.d, n, pre: true }); } });
  seq.order.forEach((v, k) => song.notes.forEach(n => melody.push({ b: k * song.total + n.t, d: n.d, n, pre: false, verse: v })));
  const flute = opts.flute !== false, kids = opts.kids !== false, guitar = opts.guitar !== false;

  for (const ev of melody) {
    const n = ev.n; if (n.rest || n.midi == null) continue;
    const ts = timeAt(ev.b), te = timeAt(ev.b + ev.d), len = Math.max(0.08, te - ts);
    const m = n.midi + T;
    if (flute) tone(ts, len * 0.95, mtof(m + 12), [1, 0.22, 0.06], sustEnv(0.04, 0.05), 0.003, 5, 0.18);
    if (kids && !ev.pre) {
      for (let k = 0; k < 4; k++) {
        const det = (rnd() - 0.5) * 0.03 + (rnd() < 0.05 ? (rnd() < 0.5 ? -0.06 : 0.06) : 0);
        const late = rnd() * 0.08;
        tone(ts + late, Math.max(0.06, len * 0.92 - late), mtof(m), [0.6, 1, 0.7, 0.45, 0.3, 0.2, 0.12, 0.08], sustEnv(0.07, 0.06), 0.008, 5 + rnd(), 0.09, det);
      }
    }
  }
  if (guitar) {
    const noteAt = local => { let idx = 0; for (let i = 0; i < song.notes.length; i++) if (song.notes[i].t <= local + 1e-6) idx = i; return song.notes[idx]; };
    for (let b = Math.ceil(preStart); b < seq.total; b++) {
      const local = ((b % song.total) + song.total) % song.total;
      const n = noteAt(local);
      const ch = n.chord; if (!ch) continue;
      const ts = timeAt(b) + rnd() * 0.02;
      const accent = (((b % bpb) + bpb) % bpb) === 0 ? 1 : 0.6;
      const bass = 40 + ((ch.root + T + 12 - 4) % 12); // E2..D#3
      const voices = [bass];
      for (const pc of [...ch.pcs, ...ch.ext]) { let mm = 52 + (((pc + T) - 4 + 24) % 12); voices.push(mm); }
      voices.forEach((mm, k) => tone(ts + k * 0.012, 1.4, mtof(mm), [1, 0.6, 0.35, 0.2, 0.12, 0.08], pluckEnv(2.5 + k * 0.2), 0, 5, 0.12 * accent));
    }
  }
  // Raumrauschen + Geräusche
  const noise = opts.noise ?? 0.01;
  let lp = 0;
  for (let i = 0; i < buf.length; i++) { lp = 0.9 * lp + 0.1 * (rnd() * 2 - 1); buf[i] += lp * noise * 3; }
  for (let k = 0; k < dur / 3; k++) { const s = Math.floor(rnd() * buf.length); for (let i = 0; i < 800 && s + i < buf.length; i++) buf[s + i] += (rnd() * 2 - 1) * 0.15 * Math.exp(-i / 150); }
  let mx = 0; for (let i = 0; i < buf.length; i++) mx = Math.max(mx, Math.abs(buf[i]));
  if (mx > 0) for (let i = 0; i < buf.length; i++) buf[i] *= 0.8 / mx;
  return { audio: buf, sr, einsatzTime: timeAt(0), timeAt, beatAt, duration: dur, T };
}
