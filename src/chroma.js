// Audio-Merkmale: Chroma (Energie pro Tonklasse C..H) aus einem Zeitfenster
export class ChromaExtractor {
  constructor(sampleRate) {
    this.sr = sampleRate;
    this.n = sampleRate > 30000 ? 8192 : 4096;
    const n = this.n;
    this.win = new Float32Array(n);
    for (let i = 0; i < n; i++) this.win[i] = 0.5 - 0.5 * Math.cos(2 * Math.PI * i / (n - 1));
    this.re = new Float64Array(n);
    this.im = new Float64Array(n);
    // Bit-Umkehr-Tabelle
    this.rev = new Uint32Array(n);
    const bits = Math.log2(n);
    for (let i = 0; i < n; i++) { let r = 0, x = i; for (let b = 0; b < bits; b++) { r = (r << 1) | (x & 1); x >>= 1; } this.rev[i] = r; }
    // Bin -> Tonklasse (nur 110 Hz .. 2600 Hz)
    this.kLo = Math.ceil(110 * n / sampleRate);
    this.kHi = Math.min(n / 2 - 1, Math.floor(2600 * n / sampleRate));
    this.pc = new Int8Array(n / 2);
    this.pw = new Float32Array(n / 2);
    for (let k = this.kLo; k <= this.kHi; k++) {
      const f = k * sampleRate / n;
      const midi = 69 + 12 * Math.log2(f / 440);
      const r = Math.round(midi);
      this.pc[k] = ((r % 12) + 12) % 12;
      // Gewicht: Bins nahe der Halbton-Mitte zählen mehr, hohe Frequenzen etwas weniger
      this.pw[k] = Math.max(0, 1 - 2 * Math.abs(midi - r)) * (f < 1300 ? 1 : 0.6);
    }
    this.mag = new Float32Array(n / 2);
  }

  fft() {
    const { re, im, n, rev } = this;
    for (let i = 0; i < n; i++) { const j = rev[i]; if (j > i) { let t = re[i]; re[i] = re[j]; re[j] = t; t = im[i]; im[i] = im[j]; im[j] = t; } }
    for (let size = 2; size <= n; size <<= 1) {
      const half = size >> 1, step = -2 * Math.PI / size;
      const wr0 = Math.cos(step), wi0 = Math.sin(step);
      for (let s = 0; s < n; s += size) {
        let wr = 1, wi = 0;
        for (let k = 0; k < half; k++) {
          const a = s + k, b = a + half;
          const tr = wr * re[b] - wi * im[b], ti = wr * im[b] + wi * re[b];
          re[b] = re[a] - tr; im[b] = im[a] - ti; re[a] += tr; im[a] += ti;
          const nwr = wr * wr0 - wi * wi0; wi = wr * wi0 + wi * wr0; wr = nwr;
        }
      }
    }
  }

  // frame: Float32Array der Länge n (neueste Samples am Ende)
  compute(frame) {
    const { n, re, im, win, mag } = this;
    let rms = 0;
    const off = frame.length - n;
    for (let i = 0; i < n; i++) { const x = frame[off + i] || 0; rms += x * x; re[i] = x * win[i]; im[i] = 0; }
    rms = Math.sqrt(rms / n);
    this.fft();
    // Betragsspektrum + Spitzen hervorheben (lokales Mittel abziehen = "Whitening")
    for (let k = this.kLo - 4; k <= this.kHi + 4; k++) mag[k] = Math.sqrt(re[k] * re[k] + im[k] * im[k]);
    const chroma = new Float32Array(12);
    for (let k = this.kLo; k <= this.kHi; k++) {
      const m = mag[k];
      if (m < mag[k - 1] || m < mag[k + 1]) continue; // nur lokale Maxima
      let loc = 0; for (let j = -4; j <= 4; j++) loc += mag[k + j]; loc /= 9;
      const v = m - loc;
      if (v > 0) chroma[this.pc[k]] += v * this.pw[k];
    }
    let mx = 0; for (let i = 0; i < 12; i++) mx = Math.max(mx, chroma[i]);
    if (mx > 0) for (let i = 0; i < 12; i++) chroma[i] = Math.log(1 + 20 * chroma[i] / mx);
    return { chroma, rms };
  }
}

// zentriert + normiert (für Korrelation)
export function centerNorm(v) {
  const o = new Float32Array(12);
  let m = 0; for (let i = 0; i < 12; i++) m += v[i]; m /= 12;
  let s = 0; for (let i = 0; i < 12; i++) { o[i] = v[i] - m; s += o[i] * o[i]; }
  s = Math.sqrt(s);
  if (s < 1e-9) return null;
  for (let i = 0; i < 12; i++) o[i] /= s;
  return o;
}
