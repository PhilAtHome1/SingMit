// Lieder nur mit Text (ohne Noten) + "Einlernen" (Klang-Fingerabdruck statt Noten)
import { centerNorm } from './chroma.js';

// grobe Silbenzahl eines deutschen Wortes (Vokalgruppen)
export function syllableCount(word) {
  const m = word.toLowerCase().match(/(au|äu|eu|ei|ie|ai|[aeiouyäöü])+/g);
  return Math.max(1, m ? m.length : 1);
}

// Text -> Lied-Modell (gleiche Form wie bei Noten-Liedern: notes = Wörter, lines = Zeilen)
// Leerzeilen trennen Strophen/Abschnitte. Eine Zeile "T: Titel" am Anfang ist erlaubt.
export function parseTextSong(text, fallbackTitle = 'Ohne Titel') {
  let title = fallbackTitle;
  const rawLines = String(text || '').replace(/\r/g, '').split('\n');
  const notes = [], lines = [], blocks = [];
  let t = 0, block = -1, prevBlank = true;
  for (let raw of rawLines) {
    const tm = /^\s*T:\s*(.+)$/.exec(raw);
    if (tm && !lines.length) { title = tm[1].trim(); continue; }
    const line = raw.trim();
    if (!line) { prevBlank = true; continue; }
    if (prevBlank) { block++; blocks.push({ first: lines.length }); prevBlank = false; }
    const words = line.split(/\s+/).filter(Boolean);
    const L = { index: lines.length, start: t, first: notes.length, block };
    for (const w of words) {
      const d = syllableCount(w);
      notes.push({ t, d, midi: null, rest: false, chord: null, line: L.index, lyric: [{ text: w, hyphen: false }] });
      t += d;
    }
    t += 1; // kleine Atempause am Zeilenende
    L.end = t; L.last = notes.length - 1;
    lines.push(L);
  }
  if (!lines.length) throw new Error('Kein Text gefunden');
  return { title, textOnly: true, bpm: 120, beatsPerBar: 4, notes, lines, verses: 1, total: t, keyRoot: 0, blocks, profile: new Float32Array(12) };
}

// ---------- Einlernen: Chroma-Frames + Zeitpunkte der Zeilenwechsel ----------
export const REF_DT = 0.1; // Sekunden pro gespeichertem Frame

export class RefRecorder {
  constructor() { this.frames = []; this.acc = new Float32Array(12); this.accT = 0; this.time = 0; this.marks = []; this.started = false; }
  // wird mit jedem Analyse-Frame aufgerufen
  push(chroma, rms, dt) {
    this.time += dt;
    if (!this.started) return;
    for (let i = 0; i < 12; i++) this.acc[i] += chroma[i] * (rms > 1e-4 ? 1 : 0);
    this.accT += dt;
    while (this.accT >= REF_DT) {
      this.frames.push(Array.from(this.acc));
      this.acc.fill(0); this.accT -= REF_DT;
    }
  }
  // Zeile k beginnt jetzt
  mark() {
    if (!this.started) { this.started = true; this.t0 = this.time; }
    this.marks.push(this.frames.length * REF_DT + this.accT);
  }
  finish() {
    const end = this.frames.length * REF_DT;
    return encodeRef({ frames: this.frames, lineTimes: this.marks, end });
  }
}

// kompakt speichern (Bytes statt Zahlen; keine Tonaufnahme, nur 12 Werte je Zehntelsekunde)
export function encodeRef({ frames, lineTimes, end }) {
  const bytes = new Uint8Array(frames.length * 12);
  frames.forEach((f, k) => {
    let mx = 0; for (const v of f) mx = Math.max(mx, v);
    for (let i = 0; i < 12; i++) bytes[k * 12 + i] = mx > 0 ? Math.round(255 * f[i] / mx) : 0;
  });
  let bin = ''; for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
  return { v: 1, dt: REF_DT, data: btoa(bin), lineTimes: lineTimes.map(x => +x.toFixed(2)), end: +end.toFixed(2), learned: new Date().toISOString() };
}

export function decodeRef(ref) {
  const bin = atob(ref.data);
  const n = Math.floor(bin.length / 12);
  const frames = new Float32Array(n * 12);
  for (let i = 0; i < n * 12; i++) frames[i] = bin.charCodeAt(i) / 255;
  return { n, frames };
}

// Modell für den Follower (Einheit: Sekunden der eingelernten Aufführung)
export function refModel(ref) {
  const { n, frames } = decodeRef(ref);
  const tpl = new Float32Array(n * 12);
  const profile = new Float32Array(12);
  for (let k = 0; k < n; k++) {
    // leicht glätten (3 Frames)
    const v = new Float32Array(12);
    for (let j = -1; j <= 1; j++) { const kk = Math.min(n - 1, Math.max(0, k + j)); for (let i = 0; i < 12; i++) v[i] += frames[kk * 12 + i] * (j === 0 ? 2 : 1); }
    for (let i = 0; i < 12; i++) profile[i] += v[i];
    const c = centerNorm(v);
    if (c) tpl.set(c, k * 12);
  }
  const total = n * ref.dt;
  return { tpl, nCells: n, cell: ref.dt, songLen: total + 1e-6, total, lineStarts: ref.lineTimes.map(pos => ({ pos })), profile, bpm: 60 };
}

// Zeit in der eingelernten Aufführung -> Position im Text-Modell (Wort-genau geschätzt)
export function refToPos(song, ref, r) {
  const lt = ref.lineTimes;
  let k = 0; while (k < lt.length - 1 && lt[k + 1] <= r) k++;
  const a = lt[k], b = k + 1 < lt.length ? lt[k + 1] : ref.end;
  const f = Math.max(0, Math.min(1, (r - a) / Math.max(0.1, b - a)));
  const L = song.lines[Math.min(k, song.lines.length - 1)];
  return L.start + f * (L.end - L.start - 0.6);
}
export function posToRef(song, ref, pos) {
  let k = 0; while (k < song.lines.length - 1 && song.lines[k + 1].start <= pos) k++;
  return ref.lineTimes[Math.min(k, ref.lineTimes.length - 1)] || 0;
}
