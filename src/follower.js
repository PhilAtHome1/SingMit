// Partiturverfolgung: Partikelfilter über (Position, Tempo, Transposition)
import { buildTemplates, CELL } from './song.js';
import { centerNorm } from './chroma.js';

function gauss() { let u = 0, v = 0; while (u === 0) u = Math.random(); v = Math.random(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v); }

export class Follower {
  // Vorlage: entweder aus Noten (song) oder aus einer eingelernten Aufführung (opts.model)
  constructor(song, seq, opts = {}) {
    let m = opts.model;
    if (!m) {
      const { n, tpl } = buildTemplates(song);
      m = { tpl, nCells: n, cell: CELL, songLen: song.total, total: seq.total, lineStarts: seq.lineStarts, profile: song.profile, bpm: opts.bpm || song.bpm };
    }
    this.songLen = m.songLen; this.total = m.total; this.lineStarts = m.lineStarts; this.profile = m.profile; this.cell = m.cell;
    this.bpm = m.bpm;
    this.fixedT = opts.fixedT ?? null; // Transposition fest vorgegeben (Halbtöne) oder null = automatisch
    this.preferT = opts.preferT ?? null; // zuletzt erkannte Transposition (Vorwissen)
    this.beta = opts.beta || +(globalThis.process?.env?.BETA || 4);
    this.N = opts.particles || 1800;
    this.nCells = m.nCells; this.tpl = m.tpl;
    this.R = new Float32Array(12 * m.nCells); // Korrelation je Transposition und Zelle
    this.pos = new Float64Array(this.N);
    this.tf = new Float64Array(this.N);
    this.T = new Int8Array(this.N);
    this.w = new Float64Array(this.N);
    this.preAcc = new Float32Array(12);
    this.preFrames = 0;
    this.started = false;
    this.estimate = 0; this.tempo = 1; this.keyT = this.fixedT ?? 0; this.confidence = 0;
    this.floor = 0.002; this.silent = false;
  }

  // Vorspiel: nur zuhören (Tonart sammeln)
  listenPrelude(chroma, rms) {
    this._trackFloor(rms);
    if (this.silent) return;
    for (let i = 0; i < 12; i++) this.preAcc[i] += chroma[i];
    this.preFrames++;
    this.keyT = this.fixedT ?? this._keyPrior().best;
  }

  _keyPrior() {
    const prior = new Float64Array(12);
    if (this.fixedT != null) { prior[((this.fixedT % 12) + 12) % 12] = 1; return { prior, best: this.fixedT }; }
    const acc = this.preFrames > 10 ? centerNorm(this.preAcc) : null;
    const prof = centerNorm(this.profile);
    let best = this.preferT ?? 0, bestS = -9;
    for (let T = 0; T < 12; T++) {
      let s = 0;
      if (acc && prof) for (let i = 0; i < 12; i++) s += acc[(i + T) % 12] * prof[i];
      prior[T] = Math.exp(8 * s);
      if (this.preferT != null && ((this.preferT % 12) + 12) % 12 === T) prior[T] *= 3;
      if (prior[T] > bestS) { bestS = prior[T]; best = T; }
    }
    let sum = 0; for (let T = 0; T < 12; T++) sum += prior[T];
    for (let T = 0; T < 12; T++) prior[T] = 0.85 * prior[T] / sum + 0.15 / 12;
    return { prior, best: best > 6 ? best - 12 : best };
  }

  // Einsatz: ab Position startPos (globale Beats) verfolgen
  start(startPos = 0, spread = 0.4) {
    const { prior } = this._keyPrior();
    const cdf = []; let c = 0; for (let T = 0; T < 12; T++) { c += prior[T]; cdf.push(c); }
    for (let i = 0; i < this.N; i++) {
      this.pos[i] = startPos + Math.abs(gauss()) * spread;
      this.tf[i] = Math.exp(gauss() * 0.12);
      const r = Math.random() * c; let T = 0; while (cdf[T] < r) T++;
      this.T[i] = T;
      this.w[i] = 1 / this.N;
    }
    this.started = true;
    this.estimate = startPos;
    this._estimate();
  }

  // Springen (Lehrkraft tippt Zeile an): Tempo + Tonart behalten
  jump(pos) {
    const T = ((this.keyT % 12) + 12) % 12, tf = this.tempo;
    for (let i = 0; i < this.N; i++) {
      this.pos[i] = pos + Math.abs(gauss()) * 0.3;
      this.tf[i] = tf * Math.exp(gauss() * 0.05);
      this.T[i] = this.fixedT != null ? T : (Math.random() < 0.9 ? T : Math.floor(Math.random() * 12));
      this.w[i] = 1 / this.N;
    }
    this.estimate = pos;
  }

  _trackFloor(rms) {
    // langsamer Minimum-Tracker als Rauschboden
    if (rms < this.floor) this.floor = 0.7 * this.floor + 0.3 * rms;
    else this.floor *= 1.0015;
    this.floor = Math.max(this.floor, 1e-5);
    this.silent = rms < Math.max(this.floor * 2.5, 3e-4);
  }

  // ein Analyse-Schritt (dt Sekunden seit letztem Schritt)
  step(chroma, rms, dt) {
    if (!this.started) { this.listenPrelude(chroma, rms); return; }
    this._trackFloor(rms);
    if (this.silent) return; // Pause: nichts bewegen
    const N = this.N, total = this.total, songLen = this.songLen;
    const adv = dt * this.bpm / 60;
    // Vorhersage
    const lineStarts = this.lineStarts;
    let cur = 0; while (cur < lineStarts.length - 1 && lineStarts[cur + 1].pos <= this.estimate) cur++;
    const near = [cur, cur + 1].filter(k => k >= 0 && k < lineStarts.length).map(k => lineStarts[k].pos);
    for (let i = 0; i < N; i++) {
      this.tf[i] = Math.min(1.8, Math.max(0.55, this.tf[i] * Math.exp(gauss() * 0.012)));
      this.pos[i] += adv * this.tf[i] + gauss() * 0.02;
      if (Math.random() < 0.001 && near.length) { // selten: Zeile davor/danach testen (falls verloren)
        this.pos[i] = near[Math.floor(Math.random() * near.length)];
      }
      if (this.pos[i] < 0) this.pos[i] = 0;
      if (this.pos[i] > total) this.pos[i] = total;
    }
    // Messung: Korrelation je Transposition und Zelle
    const obs = centerNorm(chroma);
    if (!obs) return;
    const R = this.R, tpl = this.tpl, nC = this.nCells;
    const Ts = this.fixedT != null ? [((this.fixedT % 12) + 12) % 12] : null;
    const rot = new Float32Array(12);
    for (let T = 0; T < 12; T++) {
      if (Ts && T !== Ts[0]) continue;
      for (let i = 0; i < 12; i++) rot[i] = obs[(i + T) % 12];
      for (let c = 0; c < nC; c++) {
        let s = 0; const o = c * 12;
        for (let i = 0; i < 12; i++) s += rot[i] * tpl[o + i];
        R[T * nC + c] = s;
      }
    }
    // Gewichte
    let sum = 0;
    for (let i = 0; i < N; i++) {
      const local = this.pos[i] % songLen;
      const c = Math.min(nC - 1, Math.round(local / this.cell));
      const T = Ts ? Ts[0] : this.T[i];
      const like = Math.exp(this.beta * R[T * nC + c]);
      this.w[i] *= like;
      sum += this.w[i];
    }
    if (!(sum > 0)) { for (let i = 0; i < N; i++) this.w[i] = 1 / N; sum = 1; }
    let ess = 0;
    for (let i = 0; i < N; i++) { this.w[i] /= sum; ess += this.w[i] * this.w[i]; }
    ess = 1 / ess;
    this._estimate();
    if (ess < N * 0.5) this._resample();
  }

  _resample() {
    const N = this.N, pos = new Float64Array(N), tf = new Float64Array(N), T = new Int8Array(N);
    let u = Math.random() / N, c = this.w[0], j = 0;
    for (let i = 0; i < N; i++) {
      const target = u + i / N;
      while (target > c && j < N - 1) { j++; c += this.w[j]; }
      pos[i] = this.pos[j]; tf[i] = this.tf[j]; T[i] = this.T[j];
    }
    this.pos = pos; this.tf = tf; this.T = T;
    this.w.fill(1 / N);
  }

  _estimate() {
    // Modus: Histogramm in Halb-Beat-Fächern, geglättet
    const N = this.N, bins = Math.ceil(this.total / 0.5) + 2;
    const h = new Float64Array(bins);
    for (let i = 0; i < N; i++) h[Math.min(bins - 1, Math.max(0, Math.floor(this.pos[i] / 0.5)))] += this.w[i];
    let best = 0, bestV = -1;
    for (let b = 0; b < bins; b++) {
      let v = h[b] + 0.6 * ((h[b - 1] || 0) + (h[b + 1] || 0)) + 0.3 * ((h[b - 2] || 0) + (h[b + 2] || 0));
      // Kontinuität: Sprünge weg von der bisherigen Position brauchen deutlich mehr Gewicht
      if (Math.abs((b + 0.5) * 0.5 - this.estimate) > 2.5) v *= 0.4;
      if (v > bestV) { bestV = v; best = b; }
    }
    const center = (best + 0.5) * 0.5;
    let sw = 0, sp = 0, stf = 0;
    const tw = new Float64Array(12);
    for (let i = 0; i < N; i++) {
      if (Math.abs(this.pos[i] - center) <= 1.25) { sw += this.w[i]; sp += this.w[i] * this.pos[i]; stf += this.w[i] * this.tf[i]; }
      tw[this.T[i]] += this.w[i];
    }
    if (sw > 0) { this.estimate = sp / sw; this.tempo = stf / sw; }
    this.confidence = sw;
    if (this.fixedT == null) {
      let bt = 0; for (let T = 1; T < 12; T++) if (tw[T] > tw[bt]) bt = T;
      this.keyT = bt > 6 ? bt - 12 : bt;
    }
  }
}
