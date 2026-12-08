/**
 * The fighting pit, built from what the engine already has: the dungeon's flagstones and bricks, its
 * iron torches with their flames and halos, and Slimey's lava pit. A round stone platform stands in the
 * lava, with a bridge to it from each side, inside a ring of brick wall.
 */
import * as GFX from '../../src/gfx/index.js';
import { stoneTexture, brickTexture, createTorches, flicker } from '../../src/scenery/dungeon.js';
import { createLavaPit, lavaFlicker } from '../../src/textures/lavapit.js';

export const PLATFORM = 7.6; // radius of the fighting floor, in meters
export const WALL = 12; // radius of the brick ring
export const TORCHES = 10;

function repeat(tex, x, y) {
  if (!tex) return tex;
  tex.wrapS = tex.wrapT = GFX.RepeatWrapping;
  tex.repeat.set(x, y);
  return tex;
}

export function buildArena() {
  const group = new GFX.Group();
  group.name = 'arena';
  const stone = stoneTexture(GFX);
  const brick = brickTexture(GFX);

  // The lava: a pit wide enough to fill the ring, its rim hidden under the wall.
  const pit = createLavaPit(GFX, { width: 30, depth: 30, sink: 0.55, rim: 0.2, light: false, scale: 0.55 });
  group.add(pit.group);

  // The platform: flagstones, with a raised dark rim and a ring of inlaid runes in the middle.
  const floorTex = { map: stone.map.clone?.() ?? stone.map, bump: stone.bump.clone?.() ?? stone.bump };
  repeat(floorTex.map, 8, 8);
  repeat(floorTex.bump, 8, 8);
  const floorMat = new GFX.MeshPhysicalMaterial({
    name: 'platform', color: new GFX.Color('#c9c2b8'), map: floorTex.map, bumpMap: floorTex.bump, bumpScale: 2.4,
    roughness: 0.62, metalness: 0, clearcoat: 0.25, clearcoatRoughness: 0.35,
  });
  const floor = new GFX.Mesh(new GFX.CylinderGeometry(PLATFORM, PLATFORM + 0.15, 0.6, 64), floorMat);
  floor.position.y = -0.3;
  floor.receiveShadow = true;
  floor.castShadow = true;
  group.add(floor);

  const edgeMat = new GFX.MeshStandardMaterial({ name: 'edge', color: new GFX.Color('#2c2926'), roughness: 0.5, metalness: 0.6 });
  const edge = new GFX.Mesh(new GFX.CylinderGeometry(PLATFORM + 0.02, PLATFORM + 0.02, 0.07, 64, 1, true), edgeMat);
  edge.position.y = -0.005;
  group.add(edge);

  // Inlaid rings in the floor: two thin bands of glowing metal, orange on the west, green on the east.
  const bands = [];
  for (const [r, color] of [[PLATFORM - 0.55, '#ffb070'], [2.2, '#e8e2d6']]) {
    const m = new GFX.MeshBasicMaterial({ name: 'band', color: new GFX.Color(color), toneMapped: false, transparent: true, opacity: 0.55 });
    const band = new GFX.Mesh(new GFX.TorusGeometry(r, 0.035, 6, 128), m);
    band.rotation.x = Math.PI / 2;
    band.position.y = 0.012;
    group.add(band);
    bands.push(m);
  }

  // Bridges, west and east, from the wall to the platform.
  const bridgeMat = new GFX.MeshStandardMaterial({ name: 'bridge', color: new GFX.Color('#a29a90'), map: floorTex.map, bumpMap: floorTex.bump, bumpScale: 2, roughness: 0.8 });
  for (const sx of [-1, 1]) {
    const len = WALL - PLATFORM + 0.2;
    const b = new GFX.Mesh(new GFX.BoxGeometry(len, 0.5, 2.6), bridgeMat);
    b.position.set(sx * (PLATFORM + len / 2 - 0.1), -0.26, 0);
    b.receiveShadow = true;
    b.castShadow = true;
    group.add(b);
  }

  // The brick ring, seen from inside, with a gap each side for the bridges (drawn as dark arches).
  const brickMap = repeat(brick.map.clone?.() ?? brick.map, 44, 5);
  const brickBump = repeat(brick.bump.clone?.() ?? brick.bump, 44, 5);
  const wallMat = new GFX.MeshStandardMaterial({
    name: 'ring', color: new GFX.Color('#8a7a72'), map: brickMap, bumpMap: brickBump, bumpScale: 2.5, roughness: 0.92, side: GFX.BackSide,
  });
  const wall = new GFX.Mesh(new GFX.CylinderGeometry(WALL, WALL, 6.5, 96, 1, true), wallMat);
  wall.position.y = 2.7;
  wall.receiveShadow = true;
  group.add(wall);
  // A dark cap beyond, so the sky does not show through the open top at low angles.
  const arches = new GFX.MeshBasicMaterial({ name: 'arch', color: new GFX.Color('#2a1008') });
  for (const sx of [-1, 1]) {
    const a = new GFX.Mesh(new GFX.BoxGeometry(0.1, 3.4, 3.4), arches);
    a.position.set(sx * (WALL - 0.08), 1.7, 0);
    group.add(a);
  }

  // Pillars with torches on the wall, and the torches' own lights come from the stage's fixtures.
  const pillarMat = new GFX.MeshStandardMaterial({ name: 'pillar', color: new GFX.Color('#6a625c'), map: floorTex.map, bumpMap: floorTex.bump, roughness: 0.85 });
  const spots = [];
  for (let i = 0; i < TORCHES; i++) {
    const a = (i / TORCHES) * Math.PI * 2 + Math.PI / TORCHES;
    const x = Math.cos(a) * (WALL - 0.6), z = Math.sin(a) * (WALL - 0.6);
    const p = new GFX.Mesh(new GFX.CylinderGeometry(0.45, 0.55, 3.3, 14), pillarMat);
    p.position.set(x, 1.65, z);
    p.castShadow = true;
    group.add(p);
    spots.push({ x: x - 0.5, z: z - 0.5, a });
  }
  const dungeon = { torches: spots, cell: () => ({ h: [3.3] }) };
  const torches = createTorches(GFX, dungeon);
  group.add(torches.group);

  // A ring of braziers on the platform's rim, low and wide.
  const iron = new GFX.MeshStandardMaterial({ name: 'brazier', color: new GFX.Color('#2d2b29'), roughness: 0.45, metalness: 0.85 });
  const embers = [];
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    const g = new GFX.Group();
    g.position.set(Math.cos(a) * (PLATFORM + 0.6), 0, Math.sin(a) * (PLATFORM + 0.6));
    const bowl = new GFX.Mesh(new GFX.CylinderGeometry(0.32, 0.14, 0.34, 12, 1, true), iron);
    bowl.material.side = GFX.DoubleSide;
    bowl.position.y = 0.55;
    const leg = new GFX.Mesh(new GFX.CylinderGeometry(0.05, 0.07, 0.5, 8), iron);
    leg.position.y = 0.0;
    g.add(bowl, leg);
    const flameMat = new GFX.MeshBasicMaterial({ color: new GFX.Color('#ff7a20'), transparent: true, opacity: 0.92, toneMapped: false });
    const flame = new GFX.Mesh(new GFX.ConeGeometry(0.26, 0.7, 10), flameMat);
    flame.position.y = 0.85;
    g.add(flame);
    group.add(g);
    embers.push({ flame, seed: i * 1.37 });
  }

  const flameTops = torches.flames; // [x, y, z]
  return {
    group,
    flames: flameTops,
    update(time) {
      pit.update?.(time);
      torches.update(time);
      for (const e of embers) {
        const t = time * 8 + e.seed;
        const k = 1 + 0.2 * Math.sin(t) + 0.1 * Math.sin(t * 2.3);
        e.flame.scale.set(1 / Math.sqrt(k), k, 1 / Math.sqrt(k));
      }
    },
    flicker,
    lavaFlicker,
  };
}
