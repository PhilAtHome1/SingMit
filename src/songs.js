// Beispiellieder (traditionell, gemeinfrei). Format: ABC-Notation.
// Jede Notenzeile = eine Karaoke-Zeile, darunter je eine w:-Zeile pro Strophe.
export const EXAMPLE_SONGS = [
  {
    id: 'bsp-entchen', icon: '🦆', builtin: true,
    abc: `X:1
T:Alle meine Entchen
M:4/4
L:1/4
Q:1/4=104
K:C
"C"C D E F | G2 G2 |
w: Al-le mei-ne Ent-chen
w: Al-le mei-ne Täub-chen
w: Al-le mei-ne Hüh-ner
"F"A A A A | "C"G4 |
w: schwim-men auf dem See,
w: gur-ren auf dem Dach,
w: schar-ren in dem Stroh,
"F"A A A A | "C"G4 |
w: schwim-men auf dem See,
w: gur-ren auf dem Dach,
w: schar-ren in dem Stroh,
"G7"F F F F | "C"E2 E2 |
w: Köpf-chen in das Was-ser,
w: fliegt eins in die Lüf-te,
w: fin-den sie ein Körn-chen,
"G7"D D D D | "C"C4 |]
w: Schwänz-chen in die Höh.
w: flie-gen al-le nach.
w: sind sie al-le froh.
`},
  {
    id: 'bsp-haenschen', icon: '🎒', builtin: true,
    abc: `X:2
T:Hänschen klein
M:4/4
L:1/4
Q:1/4=108
K:C
"C"G E E2 | "G7"F D D2 |
w: Häns-chen klein ging al-lein
w: Sie-ben Jahr, trüb und klar,
"C"C D E F | G G G2 |
w: in die wei-te Welt hin-ein.
w: Häns-chen in der Frem-de war.
"C"G E E2 | "G7"F D D2 |
w: Stock und Hut steht ihm gut,
w: Da be-sinnt sich das Kind,
"C"C E "G7"G G | "C"C4 |
w: ist gar wohl-ge-mut.
w: ei-let heim ge-schwind.
"G7"D D D D | D E F2 |
w: A-ber Mut-ter wei-net sehr,
w: Doch nun ist's kein Häns-chen mehr,
"C"E E E E | E F G2 |
w: hat ja nun kein Häns-chen mehr.
w: nein, ein gro-ßer Hans ist er.
"C"G E E2 | "G7"F D D2 |
w: Wünsch dir Glück! sagt ihr Blick,
w: Braun-ge-brannt Stirn und Hand,
"C"C E "G7"G G | "C"C4 |]
w: kehr nur bald zu-rück!
w: wird er wohl er-kannt?
`},
  {
    id: 'bsp-jakob', icon: '🔔', builtin: true,
    abc: `X:3
T:Bruder Jakob
M:4/4
L:1/4
Q:1/4=100
K:C
"C"C D E C | C D E C |
w: Bru-der Ja-kob, Bru-der Ja-kob,
"C"E F G2 | E F G2 |
w: schläfst du noch? Schläfst du noch?
"C"G/A/G/F/ E C | G/A/G/F/ E C |
w: Hörst du nicht die Glo-cken? Hörst du nicht die Glo-cken?
"C"C "G"G, "C"C2 | C "G"G, "C"C2 |]
w: Ding, dang, dong! Ding, dang, dong!
`},
  {
    id: 'bsp-fuchs', icon: '🦊', builtin: true,
    abc: `X:4
T:Fuchs, du hast die Gans gestohlen
M:4/4
L:1/4
Q:1/4=104
K:C
"C"C D E F | G G G G |
w: Fuchs, du hast die Gans ge-stoh-len,
w: Lie-bes Füchs-lein, lass dir ra-ten,
"F"A F c A | "C"G2 z2 |
w: gib sie wie-der her,
w: sei doch nur kein Dieb,
"F"A F c A | "C"G2 z2 |
w: gib sie wie-der her!
w: sei doch nur kein Dieb!
"G7"G F F F | F "C"E E E |
w: Sonst wird dich der Jä-ger ho-len
w: Nimm, du brauchst nicht Gän-se-bra-ten,
"G7"E D E D | "C"C2 z2 |]
w: mit dem Schieß-ge-wehr.
w: mit der Maus vor-lieb.
`},
  {
    // Gebet, ökumenische Fassung – nur Text (ohne Noten): Weitertippen oder einmal Einlernen
    id: 'bsp-vaterunser', icon: '🙏', builtin: true, type: 'text', title: 'Vater unser',
    text: `Vater unser im Himmel,
geheiligt werde dein Name.
Dein Reich komme.
Dein Wille geschehe,
wie im Himmel, so auf Erden.

Unser tägliches Brot gib uns heute.
Und vergib uns unsere Schuld,
wie auch wir vergeben unsern Schuldigern.
Und führe uns nicht in Versuchung,
sondern erlöse uns von dem Bösen.

Denn dein ist das Reich
und die Kraft und die Herrlichkeit
in Ewigkeit.
Amen.
`},
  {
    id: 'bsp-stillenacht', icon: '🌟', builtin: true,
    abc: `X:6
T:Stille Nacht, heilige Nacht
M:6/8
L:1/8
Q:3/8=50
K:C
"C"G>A G E3 | G>A G E3 |
w: Stil-_ le Nacht, hei-li-ge Nacht,
w: Stil-_ le Nacht, hei-li-ge Nacht,
w: Stil-_ le Nacht, hei-li-ge Nacht,
"G7"d2 d B3 | "C"c2 c G3 |
w: al-les schläft, ein-sam wacht
w: Hir-ten erst kund-ge-macht
w: Got-tes Sohn, o wie lacht
"F"A2 A c>B A | "C"G>A G E3 |
w: nur das trau-te hoch-hei-li-ge Paar.
w: durch der En-gel Hal-le-_ lu-ja,
w: Lieb aus dei-nem gött-li-_ chen Mund,
"F"A2 A c>B A | "C"G>A G E3 |
w: Hol-der Kna-be im lo-cki-gen Haar,
w: tönt es laut_ von fern_ und nah:
w: da uns schlägt die ret-ten-_ de Stund.
"G7"d2 d f>d B | "C"c3
w: schlaf in himm-li-scher Ruh,
w: Christ, der Ret-ter, ist da!
w: Christ, in dei-ner Ge-burt!
e3 | c>G E "G7"G>F D | "C"C6 |]
w: schlaf in himm-li-scher_ _ Ruh.
w: Christ, der Ret-ter, ist_ _ da!
w: Christ, in dei-ner Ge-_ _ burt!
`},
  {
    // Melodie (O sanctissima) noch ohne Noten – Weitertippen oder einmal Einlernen
    id: 'bsp-odufroehliche', icon: '🎄', builtin: true, type: 'text', title: 'O du fröhliche',
    text: `O du fröhliche, o du selige,
gnadenbringende Weihnachtszeit!
Welt ging verloren, Christ ist geboren:
Freue, freue dich, o Christenheit!

O du fröhliche, o du selige,
gnadenbringende Weihnachtszeit!
Christ ist erschienen, uns zu versühnen:
Freue, freue dich, o Christenheit!

O du fröhliche, o du selige,
gnadenbringende Weihnachtszeit!
Himmlische Heere jauchzen dir Ehre:
Freue, freue dich, o Christenheit!
`},
];

