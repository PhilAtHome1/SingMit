// Versteckte Sing-Monster (eigene Figuren) – zum Suchen und Antippen
const eyes = (x1, x2, y, r = 7) => `
  <ellipse cx="${x1}" cy="${y}" rx="${r}" ry="${r * 1.15}" fill="#fff"/><circle cx="${x1 + 1.5}" cy="${y + 1}" r="${r * 0.55}" fill="#241b3d"/><circle cx="${x1 + 3}" cy="${y - 2}" r="${r * 0.2}" fill="#fff"/>
  <ellipse cx="${x2}" cy="${y}" rx="${r}" ry="${r * 1.15}" fill="#fff"/><circle cx="${x2 + 1.5}" cy="${y + 1}" r="${r * 0.55}" fill="#241b3d"/><circle cx="${x2 + 3}" cy="${y - 2}" r="${r * 0.2}" fill="#fff"/>`;

export const CRITTERS = {
  muemmel: {
    name: 'Mümmel',
    svg: `<svg viewBox="0 0 100 100"><path d="M40 34 Q32 16 26 9" stroke="#6b4bb8" stroke-width="3.5" fill="none" stroke-linecap="round"/><path d="M60 34 Q68 16 76 9" stroke="#6b4bb8" stroke-width="3.5" fill="none" stroke-linecap="round"/>
      <ellipse cx="23" cy="10" rx="7" ry="5" fill="#6b4bb8" transform="rotate(-20 23 10)"/><ellipse cx="79" cy="10" rx="7" ry="5" fill="#6b4bb8" transform="rotate(20 79 10)"/>
      <path d="M8 104 C8 48 28 30 50 30 C72 30 92 48 92 104Z" fill="#ffb347"/><path d="M22 104 C22 70 34 60 50 60 C66 60 78 70 78 104Z" fill="#ffd98a"/>
      ${eyes(38, 62, 50)}<circle cx="27" cy="62" r="5" fill="#ff7b7b" opacity=".55"/><circle cx="73" cy="62" r="5" fill="#ff7b7b" opacity=".55"/>
      <path d="M43 64 Q50 71 57 64" stroke="#7a3b00" stroke-width="3" fill="none" stroke-linecap="round"/></svg>`,
  },
  flocki: {
    name: 'Flocki',
    svg: `<svg viewBox="0 0 100 100"><path d="M30 34 L25 18 L39 29Z M70 34 L75 18 L61 29Z" fill="#f2e6ff"/>
      <g fill="#8fd3ff"><circle cx="50" cy="52" r="30"/><circle cx="24" cy="66" r="18"/><circle cx="76" cy="66" r="18"/><circle cx="34" cy="40" r="16"/><circle cx="66" cy="40" r="16"/><rect x="10" y="66" width="80" height="40" rx="10"/></g>
      <path d="M33 52 Q38 46 43 52 M57 52 Q62 46 67 52" stroke="#1d3d6e" stroke-width="3.5" fill="none" stroke-linecap="round"/>
      <circle cx="30" cy="61" r="5" fill="#ff8fb1" opacity=".6"/><circle cx="70" cy="61" r="5" fill="#ff8fb1" opacity=".6"/>
      <ellipse cx="50" cy="64" rx="6" ry="7" fill="#1d3d6e"/><ellipse cx="50" cy="67" rx="3.5" ry="3" fill="#ff8fb1"/></svg>`,
  },
  zirpi: {
    name: 'Zirpi',
    svg: `<svg viewBox="0 0 100 100"><path d="M50 30 Q44 10 58 4 Q62 20 50 30Z" fill="#3fbf6f"/><path d="M50 30 Q56 16 58 4" stroke="#2a8a4d" stroke-width="2" fill="none"/>
      <path d="M12 104 C12 50 30 30 50 30 C70 30 88 50 88 104Z" fill="#7ee08a"/><ellipse cx="50" cy="88" rx="24" ry="20" fill="#c9f5cf"/>
      ${eyes(37, 63, 52, 8)}<path d="M40 68 Q50 78 60 68Z" fill="#2a6b3a"/><rect x="46" y="68" width="8" height="5" rx="1.5" fill="#fff"/>
      <circle cx="25" cy="64" r="5" fill="#ffb3c7" opacity=".6"/><circle cx="75" cy="64" r="5" fill="#ffb3c7" opacity=".6"/></svg>`,
  },
  gloeckli: {
    name: 'Glöckli',
    svg: `<svg viewBox="0 0 100 100"><path d="M22 40 L16 14 L40 30Z M78 40 L84 14 L60 30Z" fill="#b48cff"/><path d="M24 36 L21 22 L34 31Z M76 36 L79 22 L66 31Z" fill="#ffc6e6"/>
      <path d="M10 104 C10 50 28 28 50 28 C72 28 90 50 90 104Z" fill="#b48cff"/>
      <path d="M50 34 L53 41 L60 41 L54 45 L56 52 L50 48 L44 52 L46 45 L40 41 L47 41Z" fill="#ffd23f"/>
      ${eyes(37, 63, 60, 7)}<path d="M44 74 Q47 78 50 74 Q53 78 56 74" stroke="#4a2a7a" stroke-width="3" fill="none" stroke-linecap="round"/>
      <circle cx="26" cy="71" r="5" fill="#ff8fb1" opacity=".55"/><circle cx="74" cy="71" r="5" fill="#ff8fb1" opacity=".55"/></svg>`,
  },
};
export const CRITTER_IDS = Object.keys(CRITTERS);

const SAYINGS = ['La-la-la! 🎵', 'Psst … ich bin versteckt!', 'Sing mit! 🎶', 'Do-Re-Mi!', 'Juhu!', 'Noch ein Lied? 🙂', 'Lauter! 🎤', 'Hihi, gefunden!'];

export function foundCritters() { try { return JSON.parse(localStorage.getItem('singmit.found') || '[]'); } catch (e) { return []; } }

// ein Monster-Element; cls bestimmt, wo es hervorlugt
export function critter(id, cls = '') {
  const c = CRITTERS[id];
  const el = document.createElement('div');
  el.className = 'critter ' + cls;
  el.innerHTML = c.svg;
  el.title = c.name;
  el.addEventListener('click', e => {
    e.stopPropagation();
    el.classList.remove('wiggle'); void el.offsetWidth; el.classList.add('wiggle');
    const found = foundCritters();
    const isNew = !found.includes(id);
    if (isNew) { found.push(id); localStorage.setItem('singmit.found', JSON.stringify(found)); }
    const b = document.createElement('div');
    b.className = 'bubble';
    b.textContent = isNew ? `Ich bin ${c.name}! (${found.length}/${CRITTER_IDS.length} gefunden)` : SAYINGS[Math.floor(Math.random() * SAYINGS.length)];
    el.append(b);
    setTimeout(() => b.remove(), 2200);
  });
  return el;
}

// Monster passend zum Lied (immer dasselbe für ein Lied)
export function critterFor(key) {
  let h = 0; for (const ch of String(key)) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return CRITTER_IDS[h % CRITTER_IDS.length];
}
