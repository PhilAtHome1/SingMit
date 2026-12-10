# 🎤 SingMit – Karaoke für die Volksschule

SingMit zeigt den Liedtext groß am Beamer und markiert Silbe für Silbe, wo gerade gesungen wird.
Die Musik kommt **live von Musikern** (Gitarre, Flöte, Klavier, …): Das iPad hört über das Mikrofon zu
und erkennt selbst, an welcher Stelle des Liedes ihr seid – auch wenn schneller, langsamer oder in
einer anderen Tonart gespielt wird.

Läuft im Browser auf **iPad (Safari)**, **Windows-Laptop (Edge/Chrome)** und jedem anderen Gerät – auch offline.

## So wird gesungen

1. Lied antippen.
2. **▶** drücken – SingMit hört zu, während die Musiker das **Vorspiel** spielen (und erkennt dabei die Tonart).
3. Wenn die Kinder anfangen zu singen: **„🎤 Einsatz!“** tippen. Ab dann läuft die Markierung von selbst mit.
4. Springen: **⏪ ⏩** (eine Zeile) oder **☰ Zeilen** (direkt zu einer Zeile tippen). **⏹** = Stopp, zurück zum Anfang.
5. **⚙️** im Lied: Strophen und ihre Reihenfolge, Tempo, Tonart fest einstellen, Schriftgröße, helles Design.
6. **👁** blendet die Steuerleiste für den Beamer aus (antippen holt sie zurück).

Tastatur oder Presenter-Fernbedienung: Leertaste = Start/Einsatz, ← → bzw. Bild↑ Bild↓ = Zeile, Esc = Stopp, F = Vollbild.

**🎧 Demo:** Spielt eine künstliche Aufführung (Gitarre, Flöte, Kinderstimmen, in einer zufälligen Tonart) ab –
zum Ausprobieren ohne Musiker.

**Ohne Mikrofon:** In den Lied-Einstellungen „⏱ Festes Tempo“ wählen – dann läuft die Markierung im eingestellten Tempo.

## Playlists (mehrere Lieder hintereinander)

Auf der Startseite unter **🎶 Playlists → „➕ Neue Playlist“**: Namen geben (z.B. „Morgenkreis“), Lieder antippen,
mit ↑ ↓ sortieren, **💾 Speichern**. Die Playlist-Karte antippen startet das erste Lied – alle Lieder sind dabei
schon vorgeladen.

- Unten rechts steht immer das **nächste Lied** (⏭). Ein Klick darauf springt sofort weiter.
- Ist ein Lied fertig, erscheint „Als Nächstes: …“ und der Knopf blinkt. Auch Leertaste, → oder der
  Presenter (Bild↓) springen dann zum nächsten Lied; **N** springt jederzeit weiter.
- Oben links zeigt **🎶 2/5**, wo man in der Playlist ist – antippen, um direkt zu einem anderen Lied zu springen.
- Playlists werden beim „Liederbuch sichern“ mitgespeichert.

## 🔍 Versteckte Sing-Monster

In SingMit verstecken sich vier kleine, selbst gezeichnete Sing-Monster (Mümmel, Flocki, Zirpi und Glöckli).
Wer eines antippt, hört einen Spruch – unter ⚙️ Einstellungen steht, wie viele schon gefunden wurden.
Im Lied schaut ein Monster unten links über die Steuerleiste und tanzt, wenn das Lied geschafft ist.

## Neue Lieder hinzufügen

**Am zuverlässigsten: MusicXML.** Ein Notenblatt-Programm wandelt PDF/Foto in eine MusicXML-Datei
(`.musicxml` oder `.mxl`) um, dort kann man Erkennungsfehler direkt in den Noten korrigieren. In SingMit:
„➕ Lied hinzufügen“ → „🎼 Noten + Text“ → „📷 Datei wählen“ → MusicXML-Datei. Sie wird sofort, kostenlos und
ohne Internet übernommen (Melodie, Text aller Strophen, Akkorde, Tonart, Takt, Tempo, Zeilen; Wiederholungen
werden ausgeschrieben). Programme, die MusicXML liefern:

- **MuseScore** (kostenlos, Windows/Mac/Linux): Noten bearbeiten, „Datei → Exportieren → MusicXML“.
  PDF-Import über musescore.com („PDF importieren“, kostenloses Konto).
- **Audiveris** (kostenlos, Open Source, Windows/Mac/Linux): Noten-Erkennung aus sauberen PDFs.
- **PlayScore 2**, **ScanScore**, **Newzik** u.a. (Apps, z.T. kostenpflichtig): Notenblatt mit dem iPad/Handy fotografieren.
- Viele Lieder gibt es schon fertig als MusicXML oder ABC (z.B. auf abcnotation.com).

Andere Wege:

„➕ Lied hinzufügen“ → Notenblatt als **PDF oder Foto** wählen. Zwei Wege:

- **🆓 Kostenlos über claude.ai:** Der Knopf kopiert einen fertigen Auftrag. Bei claude.ai das Notenblatt anhängen,
  den Text einfügen, senden – die Antwort in das Notenfeld von SingMit einfügen.
- **✨ Automatisch:** Mit einem eigenen Claude-API-Schlüssel (in den Einstellungen) erledigt SingMit das selbst
  (wenige Cent pro Lied).

Danach immer kurz **prüfen** (Vorschau mit Noten und Text je Strophe, „🔊 Probe hören“) und **💾 Speichern**.
Die Lieder werden in [ABC-Notation](https://abcnotation.com/) gespeichert: eine Notenzeile = eine Karaoke-Zeile,
darunter je Strophe eine `w:`-Zeile mit Sil-ben. Akkorde (`"G7"`) helfen der Erkennung sehr.

### Nur Liedtext, keine Noten? Auch gut!

Im Editor **„📝 Nur Text (ohne Noten)“** wählen. Den Text einfach eintippen oder einfügen
(eine Zeile = eine Zeile am Beamer, Leerzeile = neue Strophe/Refrain). Eine Textdatei (.txt) wird direkt übernommen;
Fotos/PDFs vom Liedtext erkennt Claude – kostenlos über claude.ai oder automatisch mit API-Schlüssel.

Im Lied gibt es dann drei Modi (⚙️):

- **👆 Weitertippen:** Du tippst zur nächsten Zeile – ⏩, Leertaste, Presenter oder einfach auf den Text.
- **🎓 Einlernen (einmalig):** Die Musiker spielen das Lied, du tippst „Einsatz!“ und bei jeder neuen Zeile ⏩,
  am Liedende noch einmal ⏩. SingMit merkt sich dabei nur einen **Klang-Fingerabdruck** (12 Zahlen pro Zehntelsekunde,
  ca. 10 KB pro Lied) – **keine Tonaufnahme**.
- **🎤 Mithören:** Danach folgt SingMit bei diesem Lied von selbst – auch wenn schneller, langsamer oder in einer
  anderen Tonart gespielt wird.

**Refrain:** Steht vor einem Abschnitt „Refrain“ (oder `% Refrain`, „Kehrvers“), wiederholt SingMit ihn automatisch
nach jeder Strophe. Steht im Text nur „Refrain“ als Verweis, wird genau dort wiederholt. Die Reihenfolge der Teile
lässt sich im Lied unter ⚙️ frei einstellen. Auch Liedtext mit Akkorden im ABC-Stil (`"C" Ein Stern …`, `% Strophe 1`)
wird verstanden – am Beamer erscheint nur der Text.

Ändert man später die Zeilen, muss das Lied neu eingelernt werden. Das gilt auch, wenn man die Reihenfolge der Teile ändert. Das Eingelernte wird mit dem Liederbuch gesichert.

## Vertretung / zweites Gerät

Die Lieder liegen **nur auf dem jeweiligen Gerät**. Für die Kollegin am Windows-Laptop:
⚙️ Einstellungen → **„⬇️ Liederbuch sichern“** → die Datei per Mail/USB weitergeben →
dort dieselbe Webadresse öffnen → **„⬆️ Liederbuch öffnen“**. Kein Konto, kein Passwort nötig.

## Datenschutz

- Das Mikrofon wird **nur auf dem Gerät** ausgewertet (Tonhöhen-Analyse im Browser). Es wird **nichts aufgenommen,
  gespeichert oder verschickt**.
- Beim „Einlernen“ von Liedern ohne Noten wird nur ein Klang-Fingerabdruck (Tonhöhen-Verteilung, aus dem man weder
  Stimmen noch Musik zurückgewinnen kann) auf dem Gerät gespeichert.
- Es gibt keinen eigenen Server, keine Konten, kein Tracking. Die Webseite wird nur als Dateien ausgeliefert.
- Nur beim *automatischen* Liedimport wird das Notenblatt (nicht Ton, keine Kinderdaten) an Claude (Anthropic) geschickt.

## Kostenlos veröffentlichen (Hosting)

SingMit braucht keinen Server – nur kostenloses „statisches Hosting“ mit https (nötig für das Mikrofon).

**Empfohlen: GitHub Pages (schon eingerichtet).** Bei jedem Update auf `main` baut GitHub die App automatisch.
Einmalig einschalten: im Repository auf GitHub **Settings → Pages → Build and deployment → Source: „GitHub Actions“**.
Danach ist SingMit erreichbar unter: **https://philathome1.github.io/SingMit/**

Alternativen (ebenfalls gratis): **Cloudflare Pages** („Direct Upload“) oder **Netlify** („Deploy manually“) –
dort einfach den Ordner `dist` hochladen.

**Auf dem iPad als App:** Adresse in Safari öffnen → Teilen-Knopf → **„Zum Home-Bildschirm“**. Danach startet SingMit
im Vollbild und funktioniert auch, wenn das WLAN kurz weg ist. Beamer per Adapter/AirPlay anschließen (Bildschirm spiegeln).

## Für Entwickler

```bash
npm install
npm test        # Lieder prüfen + kurze Mithör-Simulation
npm run sim     # ausführliche Simulation (Tonarten, Tempo, Rauschen)
npm run build   # baut die App nach dist/
```

Aufbau: `src/song.js` (ABC → Noten/Silben/Zeilen), `src/chroma.js` (Tonklassen-Analyse),
`src/follower.js` (Partikelfilter über Position, Tempo und Tonart), `src/perf.js` (synthetische Aufführung
für Demo und Tests), `src/app.js` (Oberfläche), `src/importer.js` (Notenblatt-Import mit Claude).
Beispiellieder in `src/songs.js` (traditionell, gemeinfrei).
