// Prüfungen für den MusicXML-Import (selbst gebaute Beispiele)
import assert from 'node:assert/strict';
import zlib from 'node:zlib';
import { DOMParser } from '@xmldom/xmldom';
import { parseMusicXml, unzipMusicXml } from '../src/musicxml.js';
import { parseSong, lineSyllables } from '../src/song.js';

const N = (step, oct, dur, o = {}) => `<note>${o.rest ? '<rest/>' : `<pitch><step>${step}</step>${o.alter ? `<alter>${o.alter}</alter>` : ''}<octave>${oct}</octave></pitch>`}<duration>${dur}</duration>${o.tie ? `<tie type="${o.tie}"/>` : ''}<voice>1</voice>${(o.lyr || []).map((l, i) => l ? `<lyric number="${i + 1}"><syllabic>${l[1] || 'single'}</syllabic><text>${l[0]}</text></lyric>` : '').join('')}</note>`;
const H = (step, kind = 'major', alter) => `<harmony><root><root-step>${step}</root-step>${alter ? `<root-alter>${alter}</root-alter>` : ''}</root><kind>${kind}</kind></harmony>`;
const doc = (attrs, measures, extra = '') => `<?xml version="1.0"?><score-partwise version="3.1"><work><work-title>Testlied</work-title></work>${extra}
<part-list><score-part id="P1"><part-name>Gesang</part-name></score-part></part-list><part id="P1">
${measures.map((m, i) => `<measure number="${i + 1}">${i === 0 ? attrs : ''}${m}</measure>`).join('\n')}</part></score-partwise>`;
const conv = xml => parseMusicXml(xml, DOMParser);

// 1) Zwei Strophen, Akkorde, Triolen, Vorzeichen, Haltebogen, Zeilenumbruch, Tempo
const xml1 = doc('<attributes><divisions>6</divisions><key><fifths>1</fifths></key><time><beats>4</beats><beat-type>4</beat-type></time></attributes><direction><sound tempo="96"/></direction>', [
  H('G') + N('G', 4, 6, { lyr: [['Al', 'begin'], ['Al', 'begin']] }) + N('A', 4, 6, { lyr: [['le', 'end'], ['le', 'end']] }) + N('B', 4, 6, { lyr: [['mei', 'begin'], ['mei', 'begin']] }) + N('C', 5, 6, { lyr: [['ne', 'end'], ['ne', 'end']] }),
  N('D', 5, 12, { lyr: [['Ent', 'begin'], ['Täub', 'begin']] }) + N('D', 5, 12, { lyr: [['chen', 'end'], ['chen', 'end']] }),
  '<print new-system="yes"/>' + H('C') + N('E', 5, 6, { lyr: [['schwim', 'begin'], ['gur', 'begin']] }) + N('E', 5, 4, { lyr: [['men', 'end'], ['ren', 'end']] }) + N('E', 5, 4, { lyr: [['auf'], ['auf']] }) + N('E', 5, 4, { lyr: [['dem'], ['dem']] }) + N('C', 5, 6, { alter: 1, lyr: [['See,'], ['Dach,']] }),
  H('D', 'dominant') + N('D', 5, 18, { tie: 'start', lyr: [['la!']] }) + N('D', 5, 6, { tie: 'stop' }),
], '<identification><creator type="composer">Volksgut</creator></identification>');
const abc1 = conv(xml1);
const s1 = parseSong(abc1);
assert.equal(s1.title, 'Testlied');
assert.match(abc1, /^C:Volksgut$/m);
assert.match(abc1, /^K:G$/m);
assert.equal(Math.round(s1.bpm), 96);
assert.equal(s1.lines.length, 2);
assert.equal(s1.verses, 2);
assert.ok(Math.abs(s1.total - 16) < 1e-6);
assert.deepEqual(lineSyllables(s1, 0, 0).map(x => x.text), ['Al', 'le', 'mei', 'ne', 'Ent', 'chen']);
assert.deepEqual(lineSyllables(s1, 1, 1).map(x => x.text), ['gur', 'ren', 'auf', 'dem', 'Dach,']);
assert.deepEqual(lineSyllables(s1, 1, 0).map(x => x.text), ['schwim', 'men', 'auf', 'dem', 'See,', 'la!']);
assert.equal(s1.notes.find(n => n.lyric[0] && n.lyric[0].text === 'See,').midi, 73); // Cis
assert.equal(s1.notes.find(n => n.lyric[0] && n.lyric[0].text === 'auf').d.toFixed(3), '0.667'); // Triole
assert.equal(s1.notes[s1.notes.length - 1].chord.root, 2); // D7
assert.equal(s1.keyRoot, 7);

// 2) Wiederholung mit fortlaufendem Text (1. Durchgang Text 1, 2. Durchgang Text 2)
const xml2 = doc('<attributes><divisions>1</divisions><key><fifths>0</fifths></key><time><beats>2</beats><beat-type>4</beat-type></time></attributes>', [
  '<barline location="left"><repeat direction="forward"/></barline>' + N('C', 4, 1, { lyr: [['a'], ['c']] }) + N('D', 4, 1, { lyr: [['b'], ['d']] }),
  N('E', 4, 1, { lyr: [['e'], ['g']] }) + N('E', 4, 1, { lyr: [['f'], ['h']] }) + '<barline location="right"><repeat direction="backward"/></barline>',
  N('G', 4, 1, { lyr: [['x']] }) + N('G', 4, 1, { lyr: [['y']] }),
]);
const s2 = parseSong(conv(xml2));
assert.equal(s2.verses, 1);
assert.equal(s2.total, 10);
assert.deepEqual(s2.lines.flatMap((l, i) => lineSyllables(s2, i, 0).map(x => x.text)).join(''), 'abefcdghxy');

// 3) 1. und 2. Ende
const xml3 = doc('<attributes><divisions>1</divisions><time><beats>2</beats><beat-type>4</beat-type></time></attributes>', [
  '<barline location="left"><repeat direction="forward"/></barline>' + N('C', 4, 2, { lyr: [['eins']] }),
  '<barline location="left"><ending number="1" type="start"/></barline>' + N('D', 4, 2, { lyr: [['zwei']] }) + '<barline location="right"><ending number="1" type="stop"/><repeat direction="backward"/></barline>',
  '<barline location="left"><ending number="2" type="start"/></barline>' + N('E', 4, 2, { lyr: [['drei']] }) + '<barline location="right"><ending number="2" type="discontinue"/></barline>',
  N('F', 4, 2, { lyr: [['vier']] }),
]);
const s3 = parseSong(conv(xml3));
assert.deepEqual(s3.notes.map(n => n.midi), [60, 62, 60, 64, 65]);

// 4) gepackte .mxl-Datei
function zip(files) {
  const parts = [], central = []; let off = 0;
  for (const [name, text] of Object.entries(files)) {
    const data = zlib.deflateRawSync(Buffer.from(text)), nb = Buffer.from(name);
    const lh = Buffer.alloc(30); lh.writeUInt32LE(0x04034b50, 0); lh.writeUInt16LE(8, 8); lh.writeUInt32LE(data.length, 18); lh.writeUInt32LE(text.length, 22); lh.writeUInt16LE(nb.length, 26);
    const ch = Buffer.alloc(46); ch.writeUInt32LE(0x02014b50, 0); ch.writeUInt16LE(8, 10); ch.writeUInt32LE(data.length, 20); ch.writeUInt32LE(text.length, 24); ch.writeUInt16LE(nb.length, 28); ch.writeUInt32LE(off, 42);
    parts.push(lh, nb, data); central.push(ch, nb); off += 30 + nb.length + data.length;
  }
  const cd = Buffer.concat(central), end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0); end.writeUInt16LE(Object.keys(files).length, 8); end.writeUInt16LE(Object.keys(files).length, 10); end.writeUInt32LE(cd.length, 12); end.writeUInt32LE(off, 16);
  return new Uint8Array(Buffer.concat([...parts, cd, end]));
}
const mxl = zip({ 'META-INF/container.xml': '<container><rootfiles><rootfile full-path="lied.musicxml"/></rootfiles></container>', 'lied.musicxml': xml2 });
assert.equal(await unzipMusicXml(mxl), xml2);

// 5) Fehler verständlich
assert.throws(() => conv('<html></html>'), /keine MusicXML/);
if (process.argv[2] === "show") console.log(abc1);
if (process.argv[2] === "dump") (await import("node:fs")).writeFileSync(process.argv[3], xml1);
console.log("MusicXML-Import: ok");
