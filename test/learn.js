// Simulation: Lied ohne Noten einlernen (Tippen) und danach automatisch mithören
import { parseSong, makeSequence, locate } from '../src/song.js';
import { EXAMPLE_SONGS as ALL_SONGS } from '../src/songs.js';
const EXAMPLE_SONGS = ALL_SONGS.filter(s => s.abc);
import { ChromaExtractor } from '../src/chroma.js';
import { Follower } from '../src/follower.js';
import { renderPerformance } from '../src/perf.js';
import { RefRecorder, refModel } from '../src/textsong.js';

globalThis.btoa ??= s => Buffer.from(s, 'binary').toString('base64');
globalThis.atob ??= s => Buffer.from(s, 'base64').toString('binary');
const HOP = 0.05;
function frames(perf, fn) {
  const ce = new ChromaExtractor(perf.sr);
  for (let t = ce.n / perf.sr; t < perf.duration; t += HOP) {
    const e = Math.floor(t * perf.sr); const { chroma, rms } = ce.compute(perf.audio.subarray(e - ce.n, e));
    fn(t - ce.n / perf.sr / 2, chroma, rms);
  }
}
const results = [];
const cases = process.argv[2] === 'quick' ? [[0, { T: 2, tempoScale: 0.9 }]] : EXAMPLE_SONGS.flatMap((_, i) => [[i, { T: 0, tempoScale: 1.1 }], [i, { T: 3, tempoScale: 0.9, tempoWobble: 0.1 }], [i, { T: -2, tempoScale: 1, flute: false }]]);
for (const [si, sc] of cases) {
  const song = parseSong(EXAMPLE_SONGS[si].abc), seq = makeSequence(song);
  // 1) Einlernen: Lehrkraft tippt jede Zeile (mit 0–0.35 s Verzögerung)
  const A = renderPerformance(song, seq, { T: 0, seed: 100 + si });
  const rec = new RefRecorder();
  const marks = seq.lineStarts.map(l => A.timeAt(l.pos) + 0.05 + Math.random() * 0.3);
  let mi = 0;
  frames(A, (t, c, r) => { while (mi < marks.length && t >= marks[mi]) { rec.mark(); mi++; } rec.push(c, r, HOP); });
  const ref = rec.finish();
  // 2) andere Aufführung mithören
  const B = renderPerformance(song, seq, { ...sc, seed: 200 + si });
  const f = new Follower(null, null, { model: refModel(ref) });
  let ok = 0, n = 0, started = false;
  frames(B, (t, c, r) => {
    if (!started && t >= B.einsatzTime) { f.start(0); started = true; }
    f.step(c, r, HOP);
    if (!started) return;
    const truth = B.beatAt(t);
    if (truth < 0.5 || truth > seq.total - 0.5) return;
    let k = 0; while (k < ref.lineTimes.length - 1 && ref.lineTimes[k + 1] <= f.estimate + 0.15) k++;
    const b = locate(song, seq, truth), g = b.pass * song.lines.length + b.line;
    n++; if (k === g) ok++;
  });
  results.push(ok / n);
  console.log(`${song.title.padEnd(34)} T=${String(sc.T).padStart(2)} Tempo×${sc.tempoScale}${sc.flute === false ? ' ohne Flöte' : ''}: Zeile richtig ${(100 * ok / n).toFixed(1)}%, Tonart ${f.keyT} | Speicher ${(ref.data.length / 1024).toFixed(1)} KB`);
}
const mean = results.reduce((a, b) => a + b) / results.length;
console.log('Mittel:', (100 * mean).toFixed(1) + '%');
if (process.argv[2] === 'quick' && mean < 0.85) { console.error('Einlernen/Mithören zu ungenau'); process.exit(1); }
