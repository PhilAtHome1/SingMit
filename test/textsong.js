// Prüfungen für Lieder ohne Noten
import assert from 'node:assert/strict';
import { parseTextSong, syllableCount, refToPos, posToRef } from '../src/textsong.js';
import { makeSequence, locate, lineSyllables } from '../src/song.js';
import { extractLyrics } from '../src/importer.js';

assert.equal(syllableCount('Entchen'), 2);
assert.equal(syllableCount('Schwänzchen'), 2);
assert.equal(syllableCount('Haus'), 1);
const s = parseTextSong('T: Testlied\nAlle meine Entchen\nschwimmen auf dem See\n\nKöpfchen in das Wasser,\nSchwänzchen in die Höh.\n');
assert.equal(s.title, 'Testlied');
assert.equal(s.lines.length, 4);
assert.equal(s.blocks.length, 2);
assert.equal(s.lines[2].block, 1);
assert.deepEqual(lineSyllables(s, 1, 0).map(x => x.text), ['schwimmen', 'auf', 'dem', 'See']);
const seq = makeSequence(s, null);
assert.equal(seq.lineStarts.length, 4);
assert.equal(locate(s, seq, s.lines[3].start + 0.1).line, 3);
const ref = { lineTimes: [2, 5, 8, 11], end: 14 };
for (let k = 0; k < 4; k++) {
  assert.equal(posToRef(s, ref, s.lines[k].start), ref.lineTimes[k]);
  assert.equal(locate(s, seq, refToPos(s, ref, ref.lineTimes[k] + 1)).line, k);
}
assert.throws(() => parseTextSong('   \n\n'));
assert.equal(extractLyrics('Gern!\n```\nT: X\nHallo\n```'), 'T: X\nHallo\n');
console.log('textsong: ok');
import { EXAMPLE_SONGS } from '../src/songs.js';
for (const ex of EXAMPLE_SONGS.filter(e => e.type === 'text')) { const t = parseTextSong(ex.text, ex.title); console.log(`✔ ${t.title} (nur Text, ${t.lines.length} Zeilen, ${t.blocks.length} Teile)`); }
// Noten-Lied mit Leerzeilen (auch zwischen Noten und Text) wird vollständig gelesen
import { parseSong } from '../src/song.js';
const withBlanks = parseSong(`X:1\nT:Leer\n\nM:4/4\nL:1/4\nK:C\n\n"C"C D E F | G4 |\n\nw: Eins zwei drei vier fünf\n   \n"G"G F E D | C4 |]\nw: sechs sie-ben acht neun\n\n`);
assert.equal(withBlanks.lines.length, 2);
assert.equal(lineSyllables(withBlanks, 1, 0).length, 5);
console.log('Leerzeilen in Noten: ok');
