// Schnelltest: alle Beispiellieder lesbar + Mithören in einer kurzen Simulation
import assert from 'node:assert';
import { parseSong, makeSequence, locate, lineSyllables } from '../src/song.js';
import { EXAMPLE_SONGS as ALL_SONGS } from '../src/songs.js';
const EXAMPLE_SONGS = ALL_SONGS.filter(s => s.abc);
import { ChromaExtractor } from '../src/chroma.js';
import { Follower } from '../src/follower.js';
import { renderPerformance } from '../src/perf.js';

for (const ex of EXAMPLE_SONGS) {
  const s = parseSong(ex.abc);
  for (let v = 0; v < s.verses; v++) for (let li = 0; li < s.lines.length; li++) {
    const notes = s.notes.slice(s.lines[li].first, s.lines[li].last + 1).filter(n => !n.rest).length;
    // Silben dürfen über mehrere Noten gezogen werden (_), aber nie mehr Silben als Noten
    const syl = lineSyllables(s, li, v).length;
    assert.ok(syl <= notes && syl >= notes * 0.6, `${s.title} Strophe ${v + 1} Zeile ${li + 1}: ${syl} Silben für ${notes} Noten`);
  }
  console.log('✔', s.title, `(${s.verses} Strophen, ${s.lines.length} Zeilen)`);
}

const song = parseSong(EXAMPLE_SONGS[0].abc), seq = makeSequence(song, [0, 1]);
const perf = renderPerformance(song, seq, { T: 2, tempoScale: 1.1, seed: 3 });
const ce = new ChromaExtractor(perf.sr), f = new Follower(song, seq, {});
let ok = 0, n = 0, started = false;
for (let t = ce.n / perf.sr; t < perf.duration; t += 0.05) {
  const e = Math.floor(t * perf.sr), { chroma, rms } = ce.compute(perf.audio.subarray(e - ce.n, e));
  if (!started && t >= perf.einsatzTime) { f.start(0); started = true; }
  f.step(chroma, rms, 0.05);
  const truth = perf.beatAt(t - ce.n / perf.sr / 2);
  if (!started || truth < 0.5 || truth > seq.total - 0.5) continue;
  const a = locate(song, seq, f.estimate), b = locate(song, seq, truth);
  n++; if (a.line === b.line && a.pass === b.pass) ok++;
}
console.log(`Mithören (Demo in D-Dur, schneller): ${(100 * ok / n).toFixed(1)}% Zeilen richtig, Tonart ${f.keyT}`);
assert.ok(ok / n > 0.9, 'Mithören zu ungenau');
assert.equal(f.keyT, 2, 'Tonart falsch erkannt');
