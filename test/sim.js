import { parseSong, makeSequence, locate } from '../src/song.js';
import { EXAMPLE_SONGS as ALL_SONGS } from '../src/songs.js';
const EXAMPLE_SONGS = ALL_SONGS.filter(s => s.abc);
import { ChromaExtractor } from '../src/chroma.js';
import { Follower } from '../src/follower.js';
import { renderPerformance } from '../src/perf.js';

const scen = [
  { name: 'normal', T: 0, tempoScale: 1 },
  { name: '+2 (D), schneller', T: 2, tempoScale: 1.12 },
  { name: '-3 (A), langsamer', T: -3, tempoScale: 0.88 },
  { name: '+5 (F), viel Wackeln', T: 5, tempoScale: 1, tempoWobble: 0.12 },
  { name: '+7 (G), ohne Flöte', T: 7, tempoScale: 1.05, flute: false },
  { name: '-2 laut/rauschig', T: -2, tempoScale: 0.95, noise: 0.06 },
];
const only = process.argv[2];
let allLine = [], allErr = [];
for (const ex of EXAMPLE_SONGS) {
  const song = parseSong(ex.abc);
  const seq = makeSequence(song, null);
  for (const [si, sc] of scen.entries()) {
    if (only && !sc.name.startsWith(only)) continue;
    const perf = renderPerformance(song, seq, { ...sc, seed: 11 + si });
    const ce = new ChromaExtractor(perf.sr);
    const f = new Follower(song, seq, {});
    const hop = 0.05, react = (Math.random() - 0.3) * 0.6;
    let started = false, errs = [], lineOk = 0, lineN = 0, keyOk = 0;
    for (let t = ce.n / perf.sr; t < perf.duration; t += hop) {
      const end = Math.floor(t * perf.sr);
      const frame = perf.audio.subarray(end - ce.n, end);
      const { chroma, rms } = ce.compute(frame);
      if (!started && t >= perf.einsatzTime + react) { f.start(0); started = true; }
      f.step(chroma, rms, hop);
      if (!started) continue;
      // Schätzung bezieht sich auf Fenstermitte (~Latenz) -> vergleiche mit Wahrheit zur Fenstermitte
      const truth = perf.beatAt(t - ce.n / perf.sr / 2);
      if (truth < 0.5 || truth > seq.total - 0.5) continue;
      errs.push(f.estimate - truth);
      const a = locate(song, seq, f.estimate + 0.0), b = locate(song, seq, truth);
      lineN++; if (a.line === b.line && a.pass === b.pass) lineOk++;
      if (((f.keyT - sc.T) % 12 + 12) % 12 === 0) keyOk++;
    }
    const abs = errs.map(Math.abs).sort((x, y) => x - y);
    const med = abs[Math.floor(abs.length / 2)], p90 = abs[Math.floor(abs.length * 0.9)], mx = abs[abs.length - 1];
    allLine.push(lineOk / lineN); allErr.push(p90);
    console.log(`${song.title.padEnd(32)} ${sc.name.padEnd(24)} Fehler med ${med.toFixed(2)} p90 ${p90.toFixed(2)} max ${mx.toFixed(1)} Beats | Zeile richtig ${(100 * lineOk / lineN).toFixed(0)}% | Tonart ${(100 * keyOk / lineN).toFixed(0)}% (${f.keyT})`);
  }
}
console.log('Mittel Zeile richtig', (100 * allLine.reduce((a, b) => a + b) / allLine.length).toFixed(1) + '%');
