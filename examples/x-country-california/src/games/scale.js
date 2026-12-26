/**
 * The scale: a trailer's rear axles slide along a rail with holes in it, and each hole moves 400 pounds between them and the drive axles.
 * It is legal when no pair is over 34,000 and the axles are no more than 40 feet behind the kingpin.
 */
export const RULES = Object.freeze({ steer: 11800, drive: 35900, trailer: 31300, hole: 400, length: 41.5, step: 0.5, tandem: 34000, reach: 40 });
/** What the scale says with the axles slid `n` holes forward of where they started. */
export function weigh(n) {
  const { steer, drive, trailer, hole, length, step, tandem, reach } = RULES;
  const now = { steer, drive: drive - n * hole, trailer: trailer + n * hole, length: length - n * step };
  return { ...now, legal: now.drive <= tandem && now.trailer <= tandem && now.length <= reach };
}

export async function play({ ui, sound, begin, log }) {
  const { el } = ui, page = el('div', { className: 'job pen low-down', innerHTML: '<h2>Slide the axles</h2><svg viewBox="0 0 640 230"></svg><p class="says"></p><div class="row"></div>' }), svg = page.querySelector('svg'), says = page.querySelector('.says'), row = page.querySelector('.row');
  let n = 0, tries = 0;
  const pounds = (v) => v.toLocaleString('en-US');
  function draw() {
    const w = weigh(n), at = 128 + n * 7, over = (v, most) => (v > most ? 'fill="#000"' : 'fill="#fff"'), ink = (v, most) => (v > most ? '#fff' : '#000');
    const plate = (x, name, v, most) => `<rect x="${x - 58}" y="160" width="116" height="52" rx="6" ${over(v, most)} stroke="#000" stroke-width="3"/><text x="${x}" y="182" text-anchor="middle" font-size="17" fill="${ink(v, most)}">${name}</text><text x="${x}" y="204" text-anchor="middle" font-size="22" fill="${ink(v, most)}">${pounds(v)}</text>`;
    const tire = (x) => `<circle cx="${x}" cy="138" r="14" fill="#000"/><circle cx="${x}" cy="138" r="6" fill="#fff"/>`;
    svg.innerHTML = `<g font-family="Patrick Hand">
      <rect x="62" y="24" width="360" height="86" fill="#fff" stroke="#000" stroke-width="3.5"/><text x="242" y="76" text-anchor="middle" font-size="30">X COUNTRY</text>
      <path d="M430 112V52q0 -12 16 -12h42l26 34 44 8v30z" fill="#fff" stroke="#000" stroke-width="3.5"/><path d="M482 48l22 28h-26z" fill="#000"/><path d="M380 116h180" stroke="#000" stroke-width="6"/>
      ${Array.from({ length: 12 }, (_, i) => `<circle cx="${96 + i * 12}" cy="116" r="3" fill="#000"/>`).join('')}
      <path d="M${at - 30} 120h60" stroke="#000" stroke-width="7"/>${tire(at - 16)}${tire(at + 16)}${tire(400)}${tire(432)}${tire(540)}
      <path d="M${at} 14V6H404V20" fill="none" stroke="#000" stroke-width="2"/><rect x="${(at + 404) / 2 - 92}" y="-4" width="184" height="21" fill="${w.length > RULES.reach ? '#000' : '#fff'}"/><text x="${(at + 404) / 2}" y="13" text-anchor="middle" font-size="17" fill="${w.length > RULES.reach ? '#fff' : '#000'}">${w.length.toFixed(1)} ft (40 at most)</text>
      ${plate(Math.max(66, at), 'trailer', w.trailer, RULES.tandem)}${plate(416, 'drive', w.drive, RULES.tandem)}${plate(552, 'steer', w.steer, 20000)}</g>`;
    says.textContent = w.legal ? 'That looks legal. It is a nice feeling. You do not recognize it.' : [w.drive > RULES.tandem && 'Drive axles too heavy.', w.trailer > RULES.tandem && 'Trailer axles too heavy.', w.length > RULES.reach && 'Axles too far back for California.'].filter(Boolean).join(' ');
  }
  draw();
  await begin('The scale', ['34,000 pounds at most on each pair of axles, and the rear pair no more than 40 feet from the kingpin. Black means over.', 'Pull the pin and slide the rear axles, hole by hole. Weight moves with them. It always goes somewhere. It is like blame.']);
  ui.show(page);
  const back = el('button', { className: 'pen', textContent: '◀ one hole back' }), fore = el('button', { className: 'pen', textContent: 'one hole forward ▶' }), drop = el('button', { className: 'pen', textContent: 'Drop the pin' });
  row.append(back, fore, drop);
  for (let at = 1; ;) {
    at = await ui.pickOne([back, fore, drop], { start: at });
    if (at === 2) { tries++; if (weigh(n).legal) break; sound.beep(); sound.bad(); says.textContent = tries > 1 ? 'Officer Reyes says "hm" in a way that has numbers in it. Slide it forward until nothing is black.' : 'The light stays red. Something is still over.'; } else { n = Math.max(0, Math.min(11, n + (at ? 1 : -1))); sound.slam(); draw(); }
  }
  page.remove();
  log('weight');
  return { tries, holes: n };
}
