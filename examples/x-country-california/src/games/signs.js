/** The second half of the roadside check: signs, and what they mean. The one who asks has a card with them on it. */
const S = {
  diamond: (inside) => `<path d="M80 6L154 80 80 154 6 80z" fill="#fff" stroke="#000" stroke-width="6"/>${inside}`,
  board: (inside) => `<rect x="14" y="20" width="132" height="120" rx="8" fill="#fff" stroke="#000" stroke-width="6"/>${inside}`,
};
const words = (lines, y = 70, size = 26) => lines.map((l, i) => `<text x="80" y="${y + i * (size + 2)}" text-anchor="middle" font-size="${size}">${l}</text>`).join('');
export const SIGNS = Object.freeze([
  { draw: S.diamond('<path d="M36 104L118 62v42z" fill="#000"/><path d="M52 82l36 -19v-13l16 0 8 10-52 30z" fill="#fff" stroke="#000" stroke-width="3"/>' + words(['6%'], 128, 22)), ask: 'What does this one tell you?', right: 'Steep hill. Low gear, engine brake', wrong: ['Growth is slowing', 'The truck is falling off the road, artistically'] },
  { draw: S.board(words(['CHAINS', 'REQUIRED', '1 MILE'], 64)), ask: 'And this?', right: 'Put the chains on, or turn back', wrong: ['Formal dress', 'A supply chain is needed. I can do slides'] },
  { draw: S.board(words(['WEIGH', 'STATION', 'OPEN'], 64)), ask: 'And this one?', right: 'All trucks have to pull in', wrong: ['Optional, like the all-hands', 'They are open to feedback'] },
  { draw: S.diamond(words(['LANE', 'ENDS'], 72, 30) + '<path d="M58 116h44M92 106l12 10-12 10" stroke="#000" stroke-width="4" fill="none"/>'), ask: 'Last one.', right: 'Merge while there is still a lane', wrong: ['It is a metaphor', 'Speed up, it will not end if I am in it'] },
]);

export async function play({ ui, sound, begin, log }) {
  const { el } = ui;
  await begin('The sign test', ['Officer Reyes holds up a card. You say what it means.', 'It is a real test. People have lost real jobs on it. You have a degree in communications.']);
  let right = 0;
  for (const [i, s] of SIGNS.entries()) {
    const all = [s.right, ...s.wrong].map((w, j) => [(j + i * 2 + 1) % 3, w]).sort((a, b) => a[0] - b[0]).map((p) => p[1]), page = el('div', { className: 'job pen low-down', innerHTML: `<svg viewBox="0 0 160 160" style="width:11em" font-family="Patrick Hand">${s.draw}</svg>` }, el('p', { textContent: s.ask })), list = all.map((w) => el('button', { className: 'pen', textContent: w }));
    page.append(el('div', { className: 'row' }, ...list));
    ui.show(page);
    const ok = all[await ui.pickOne(list)] === s.right;
    page.remove();
    if (ok) { right++; sound.good(); } else { sound.bad(); ui.toast('She writes that down'); }
  }
  log('english');
  return { right, of: SIGNS.length };
}
