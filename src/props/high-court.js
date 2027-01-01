// Decoration for the High Court, in metres. The same paving pattern works
// on other canvases and is independent of the live scene.
const tau = Math.PI * 2;
export function paving(c, n) {
  let seed = 42;
  const rnd = () => (seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 4294967296;
  c.fillStyle = '#1b191c';
  c.fillRect(0, 0, n, n);
  for (let j = 0; j < 24; j++)
    for (let i = -1; i < 16; i++) {
      const w = n / 16,
        h = n / 24,
        x = i * w + ((j % 2) * w) / 2,
        y = j * h;
      const g = c.createLinearGradient(x, y, x + w, y + h);
      const l = 22 + rnd() * 9;
      g.addColorStop(0, 'hsl(216 5% ' + l + '%)');
      g.addColorStop(1, 'hsl(220 7% ' + (l - 8) + '%)');
      c.fillStyle = g;
      c.fillRect(x + 1, y + 1, w - 2, h - 2);
      c.fillStyle = '#ffffff24';
      c.fillRect(x + 1, y + 1, w - 2, 1.5);
    }
  c.save();
  c.translate(n / 2, n / 2);
  c.strokeStyle = '#b69055';
  c.fillStyle = '#a98047';
  for (const r of [210, 220, 300, 540, 552, 598, 608]) {
    c.lineWidth = r === 552 ? 7 : 2;
    c.beginPath();
    c.arc(0, 0, r, 0, tau);
    c.stroke();
  }
  for (let i = 0; i < 64; i++) {
    c.rotate(tau / 64);
    c.beginPath();
    c.moveTo(-22, 574);
    c.lineTo(0, 558);
    c.lineTo(22, 574);
    c.lineTo(0, 591);
    c.closePath();
    c.stroke();
    c.beginPath();
    c.arc(0, 574, 4, 0, tau);
    c.fill();
    if (i % 2 === 0) {
      c.beginPath();
      c.moveTo(-21, 224);
      c.lineTo(0, i % 4 ? 296 : 480);
      c.lineTo(21, 224);
      c.closePath();
      c.stroke();
    }
  }
  c.restore();
  const d = c.getImageData(0, 0, n, n);
  for (let i = 0; i < d.data.length; i += 4) {
    const a = (rnd() - 0.5) * 29;
    for (let k = 0; k < 3; k++) d.data[i + k] += a;
  }
  c.putImageData(d, 0, 0);
}

export function createDais(G, { velvet = '#731527', metal = '#ab854d', stone = '#272934' } = {}) {
  const group = new G.Group();
  const edges = new G.MeshStandardMaterial({ color: metal, metalness: 0.74, roughness: 0.43 });
  const fabric = new G.MeshStandardMaterial({ color: velvet, roughness: 0.9 });
  const mesh = (geometry, material, x, y, z) => {
    const m = new G.Mesh(geometry, material);
    m.position.set(x, y, z);
    m.receiveShadow = true;
    group.add(m);
    return m;
  };
  const stepMat = new G.MeshStandardMaterial({ color: stone, roughness: 0.77 });
  for (let i = 0; i < 4; i++) {
    const step = mesh(new G.BoxGeometry(4.45 - i * 0.39, 0.18, 3.25 - i * 0.39), stepMat, 0, 0.09 + i * 0.18, 0);
    step.receiveShadow = true;
    mesh(new G.BoxGeometry(4.45 - i * 0.39, 0.012, 3.255 - i * 0.39), edges, 0, 0.152 + i * 0.18, 0);
    mesh(new G.BoxGeometry(1.36, 0.185, 3.258 - i * 0.39), fabric, 0, 0.09 + i * 0.18, 0);
    for (const dx of [-0.62, 0.62])
      mesh(new G.BoxGeometry(0.024, 0.186, 3.262 - i * 0.39), edges, dx, 0.09 + i * 0.18, 0);
  }

  return {
    group,
    materials: { stone: stepMat, metal: edges, velvet: fabric },
    dispose() {
      group.removeFromParent();
      for (const o of group.children) o.geometry.dispose();
      for (const m of [edges, fabric, stepMat]) m.dispose();
    },
  };
}
