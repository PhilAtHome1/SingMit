// Liedimport aus PDF / Foto: Claude liest Noten + Text und schreibt ABC-Notation
import Anthropic from '@anthropic-ai/sdk';

export const IMPORT_PROMPT = `Du bekommst ein Notenblatt eines Kinderliedes (PDF oder Foto). Schreibe es für eine Karaoke-App in ABC-Notation ab.

Regeln:
- Kopf: X:1, T:Titel, M:Takt, L:1/4, Q:1/4=Tempo (wenn keins angegeben ist, schätze ein passendes Tempo), K:Tonart wie im Notenblatt.
- Nur die Gesangsmelodie (eine Stimme). Akkordsymbole aus dem Blatt in Anführungszeichen vor die Note setzen, z.B. "G7"D. Wenn keine Akkorde da sind, ergänze einfache passende Gitarrenakkorde.
- Eine Notenzeile = eine Karaoke-Zeile: 2 bis 4 Takte, möglichst an Satz- oder Sinngrenzen umbrechen.
- Keine Wiederholungszeichen, keine Volta-Klammern: alles so ausschreiben, wie es gesungen wird.
- Direkt nach jeder Notenzeile folgt für jede Strophe eine eigene w:-Zeile (Strophe 1, dann 2, ...). Strophen, die nur unter dem Notensystem als Text abgedruckt sind, ebenfalls auf die Melodie verteilen.
- Silben nach deutscher Silbentrennung mit - trennen, genau eine Silbe pro Note. Wird eine Silbe über mehrere Noten gezogen, verwende _ für die weiteren Noten.
- Text in normaler Rechtschreibung mit Satzzeichen.
- Unsichere Stellen als Kommentar mit % am Anfang der Zeile ganz oben vermerken (auf Deutsch, kurz).

Antworte nur mit dem ABC-Code in einem Codeblock (\`\`\`abc ... \`\`\`).`;

export const LYRICS_PROMPT = `Du bekommst ein Foto oder PDF mit dem Text eines Kinderliedes (manchmal auch mit Noten). Schreibe nur den Liedtext für eine Karaoke-App ab.

Regeln:
- Erste Zeile: T: Titel des Liedes
- Danach der Text genau in der Reihenfolge, in der gesungen wird. Eine Zeile = eine Karaoke-Zeile: kurze Zeilen (höchstens etwa 8 Wörter), an Vers- oder Sinngrenzen umbrechen.
- Vor jedem Abschnitt eine eigene Zeile „% Refrain“ bzw. „% Strophe 1“, „% Strophe 2“ … (bei Liedern ohne Refrain reicht eine Leerzeile zwischen den Strophen).
- Den Refrain nur einmal ausschreiben – die App wiederholt ihn automatisch nach jeder Strophe. Andere Wiederholungen (Wiederholungszeichen, „2x“) ausschreiben, so oft wie gesungen wird.
- Steht der Text in Silben getrennt unter Noten, die Silben wieder zu ganzen Wörtern zusammensetzen.
- Keine Strophennummern im Text selbst, keine Akkorde.
- Normale Rechtschreibung mit Satzzeichen.

Antworte nur mit dem Liedtext in einem Codeblock (\`\`\` ... \`\`\`).`;

export function extractLyrics(text) {
  const m = /```[a-z]*[ \t]*\n([\s\S]*?)```/.exec(text);
  const t = (m ? m[1] : text).replace(/^```.*$/gm, '').trim();
  if (!t) throw new Error('Die Antwort enthielt keinen Liedtext.');
  return t + '\n';
}

async function fileToBlock(file) {
  if (file.type === 'application/pdf') {
    const data = await toBase64(file);
    return { type: 'document', source: { type: 'base64', media_type: 'application/pdf', data } };
  }
  // Bild verkleinern (spart Kosten und Zeit), JPEG
  const img = await createImageBitmap(file);
  const scale = Math.min(1, 2000 / Math.max(img.width, img.height));
  const c = document.createElement('canvas');
  c.width = Math.round(img.width * scale); c.height = Math.round(img.height * scale);
  c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
  const blob = await new Promise(r => c.toBlob(r, 'image/jpeg', 0.88));
  return { type: 'image', source: { type: 'base64', media_type: 'image/jpeg', data: await toBase64(blob) } };
}

function toBase64(blob) {
  return new Promise((res, rej) => {
    const r = new FileReader();
    r.onload = () => res(String(r.result).split(',')[1]);
    r.onerror = rej;
    r.readAsDataURL(blob);
  });
}

export function extractAbc(text) {
  const m = /```(?:abc)?\s*\n([\s\S]*?)```/.exec(text);
  const abc = (m ? m[1] : text).trim();
  if (!/^X:/m.test(abc) || !/^K:/m.test(abc)) throw new Error('Die Antwort enthielt keine gültigen Noten.');
  return abc.split('\n').filter(l => l.trim()).join('\n') + '\n';
}

export async function importWithClaude(files, apiKey, onStatus, opts = {}) {
  const prompt = opts.prompt || IMPORT_PROMPT, extract = opts.extract || extractAbc;
  const client = new Anthropic({ apiKey, dangerouslyAllowBrowser: true });
  onStatus && onStatus('Bereite Dateien vor …');
  const blocks = [];
  for (const f of files) blocks.push(await fileToBlock(f));
  onStatus && onStatus((opts.what || 'Claude liest die Noten') + ' … (ca. 30–90 Sekunden)');
  const stream = client.beta.messages.stream({
    model: 'claude-opus-5-5',
    max_tokens: 16000,
    betas: ['server-side-fallback-2026-07-01'],
    fallbacks: 'default',
    output_config: { effort: 'high' },
    messages: [{ role: 'user', content: [...blocks, { type: 'text', text: prompt }] }],
  });
  let msg;
  try {
    msg = await stream.finalMessage();
  } catch (e) {
    if (e instanceof Anthropic.AuthenticationError) throw new Error('Der API-Schlüssel ist ungültig.');
    if (e instanceof Anthropic.RateLimitError) throw new Error('Zu viele Anfragen – bitte kurz warten und nochmal versuchen.');
    if (e instanceof Anthropic.APIConnectionError) throw new Error('Keine Internetverbindung zu Claude.');
    if (e instanceof Anthropic.APIError) throw new Error('Claude-Fehler: ' + e.message);
    throw e;
  }
  if (msg.stop_reason === 'refusal') throw new Error('Claude konnte dieses Dokument nicht bearbeiten.');
  const text = msg.content.filter(b => b.type === 'text').map(b => b.text).join('\n');
  return extract(text);
}
