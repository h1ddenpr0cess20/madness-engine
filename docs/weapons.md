# Weapons

Weapons are separate from generic props and heroes. The viewer lists them under
**Weapons**, and new weapon families should be added as measured assets under
`src/weapons/`.

## Contents

- [Scale convention](#scale-convention)
- [Categories](#categories)
- [Broadsword](#broadsword)
- [Dagger and greatsword](#dagger-and-greatsword)
- [Morningstar](#morningstar)
- [Named weapon families](#named-weapon-families)
- [Default finishes](#default-finishes)
- [Giant Madness Sword](#giant-madness-sword)
- [Krystal sword and dagger](#krystal-sword-and-dagger)
- [Wizard staff](#wizard-staff)
- [Baseball bat](#baseball-bat)
- [Katana](#katana)
- [Matthew's Blade](#matthews-blade)
- [Magic Egg Sword, Dagger and Greatsword](#magic-egg-sword-dagger-and-greatsword)
- [Marc's family default finishes](#marcs-family-default-finishes)
- [Banana dagger](#banana-dagger)
- [Banana broadsword](#banana-broadsword)
- [Spear](#spear)
- [Shield](#shield)
- [Rifle](#rifle)

## Scale convention

Weapon dimensions use meters: **one Madness Engine world unit represents one
meter**. The published overall length includes the pommel marble and excludes only
any surrounding scene or display environment. The glass-and-spark marble is
integrated into the hilt as its pommel, not placed under the sword as a stand. Keep each weapon at its real dimensions; do not normalize different
weapon classes to the same screen height.

Useful historical proportion targets for future assets:

| Weapon | Overall length | Blade length | Notes |
|---|---:|---:|---|
| Dagger | 0.30–0.45 m | 0.18–0.30 m | Compact one-hand weapon |
| Broadsword | 0.95–1.05 m | 0.72–0.82 m | One-handed, broad double-edged blade |
| Greatsword | 1.35–1.65 m | 1.00–1.25 m | Two-handed grip |

These are modeling targets, not claims that every historical example shared
one standard dimension.

## Categories

Every weapon carries a `handling` with two categories, and the asset viewer's
Weapons shelf is grouped by them:

| Field | Values | What it says |
|---|---|---|
| `hands` | `one-handed`, `two-handed` | How many hands hold it, by its grip. |
| `range` | `short`, `medium`, `long`, `ranged` | How far it strikes. |

A melee weapon's striking range is how far its striking end reaches beyond the
hand: its overall length less its grip. The bands are:

- `short`: under 0.6 meters of reach, such as a dagger.
- `medium`: from 0.6 up to 1.1 meters, such as a broadsword or a morningstar.
- `long`: 1.1 meters or more, such as a greatsword.

Striking range is measured, so it follows the geometry. A weapon that strikes at
a distance is `ranged` whatever its length: a bow, a throwing weapon or a spell
staff. A new ranged weapon sets `ranged: true` in its spec, and it has no melee
reach band.

Each weapon spec declares its `hands`, and `buildWeapon` refuses a spec without
a known one. Built weapons expose `handling`, and their info panel shows it as
the `Hands` and `Range` rows. Variants inherit their family's hands, and their
range follows their own measured reach.

| Weapon | Hands | Range | Reach |
|---|---|---|---|
| Dagger | one-handed | short | 0.30 m |
| Broadsword | one-handed | medium | 0.85 m |
| Greatsword | two-handed | long | 1.24 m |
| Morningstar | one-handed | medium | 0.94 m |
| Wizard staff | two-handed | ranged | not banded |
| Baseball bat | two-handed | medium | 0.61 m |
| Katana | two-handed | medium | 0.75 m |
| Spear | two-handed or one-handed | long | by its head |
| Rifle | two-handed | ranged | not banded |

```js
import * as GFX from 'madness-engine/gfx';
import { createGreatsword, HANDS } from 'madness-engine/weapons';

const sword = createGreatsword(GFX);
sword.handling; // { hands: 'two-handed', range: 'long' }
sword.handling.hands === HANDS.TWO; // true
```

## Broadsword

`createBroadsword(GFX, options)` builds a point-up broadsword with the actual
engine glass-and-spark marble integrated into the bottom of the leather grip
as the pommel. A hollow, tapered metal ferrule flares around the marble's upper shoulder and
narrows to a handle-matched top rim. A small upper cap and domed guard boss
cover the grip end without burying the handle. The blade and hilt each accept one of the 12
shared `METALS` finishes and change independently; the grip has a live hex
color setter.

```js
import * as GFX from 'madness-engine/gfx';
import { createBroadsword } from 'madness-engine/weapons/broadsword';

const sword = createBroadsword(GFX, {
  bladeMetal: 'platinum',
  hiltMetal: 'platinum',
  gripColor: '#633b2c',
});
scene.add(sword.group);
sword.setBladeMetal('chrome');
sword.setHiltMetal('brass');
sword.setGripColor('#75452e');
```

Published dimensions: approximately 0.99 m overall, 0.786 m blade,
52 mm maximum blade width, 140 mm grip, 220 mm crossguard span, and a 54 mm glass marble pommel with a hollow metal bezel between it and the 140 mm leather grip. Its solid blade has a fuller that fades out at 75% of blade length.


## Dagger and greatsword

Both variants are derived from the broadsword construction. Their blade meshes
use the same lenticular cross-section, shoulder, edge profile, point, fuller
shape and 75% fuller termination. They retain the shared marble pommel, leather
wrap treatment, ferrule and materials; grip lengths are proportioned for each
weapon class.

| Weapon | Overall length | Blade length | Maximum blade width | Guard span | Guard-bar thickness |
|---|---:|---:|---:|---:|---:|
| Dagger | 0.401 m | 0.240 m | 47 mm | 112 mm | 13.6 mm (broadsword default) |
| Broadsword | 0.990 m nominal | 0.786 m | 52 mm | 220 mm | 13.6 mm |
| Greatsword | 1.524 m | 1.180 m | 88 mm | 220 mm | 18.4 mm |

The dagger uses a compact 97 mm grip instead of the broadsword's 140 mm grip, with eight leather-wrap ridges rather than twelve (four fewer rungs) while preserving the broadsword's wrap spacing. The greatsword uses a 280 mm grip (twice the broadsword's 140 mm) for a two-handed hold. Its overall length therefore includes the longer handle. The dagger is proportioned as a dagger rather than a shortened-looking
broadsword: its overall length falls within the documented 0.30–0.45 m
dagger target. The greatsword falls within the 1.35–1.65 m target. Its 88 mm blade width is deliberately much broader than the broadsword, following the broad, substantial blade silhouette in the supplied Ice reference. Both use the same meter-based coordinates and the same default material options as the broadsword.

```js
import * as GFX from 'madness-engine/gfx';
import { createDagger, createGreatsword } from 'madness-engine/weapons';

const dagger = createDagger(GFX);
const greatsword = createGreatsword(GFX, {
  bladeMetal: 'steel',
  hiltMetal: 'silver',
  gripColor: '#633b2c',
});
```


## Morningstar

`createMorningstar(GFX, options)` keeps the existing hero morningstar head
geometry and wraps it in a hafted weapon assembly. The head is the existing
36-spike steel morningstar, with the original head mesh unchanged; it is
positioned and uniformly scaled to a 198 mm tip-to-tip envelope. The haft is a
straight polished metal shaft joined directly to the head. Below it is the
shared 240 mm leather grip, tapered hollow ferrule, metal grip seat and
glass-and-spark marble pommel. The head, shaft and metal fittings share one
selectable `METALS` finish; the leather grip color remains independently
selectable.

Published dimensions: approximately 1.18 m overall, 700 mm exposed metal
haft, 240 mm leather grip, 28 mm haft diameter, 198 mm spiked-head envelope
and a 54 mm glass marble pommel. The 240 mm grip is longer than the
broadsword's 140 mm grip.

```js
import * as GFX from 'madness-engine/gfx';
import { createMorningstar } from 'madness-engine/weapons';

const morningstar = createMorningstar(GFX, {
  metal: 'steel',
  gripColor: '#633b2c',
});
morningstar.setMetal('chrome');
morningstar.setGripColor('#75452e');
```


## Named weapon families

The viewer includes three coordinated families, each with a sword, dagger,
greatsword and morningstar:

- **Madness** keeps the original glass-and-spark marble pommel and established
  crossguard/wrap construction.
- **Regular** keeps the same weapon geometry and banded leather wrap, replacing
  the marble with a solid metal ball that follows the hilt metal selection.
- **Marc's** extracts the exact shell mesh from the repository's
  `createMetalEgg({ GFX, metal })` asset and detaches it from the animated hero
  rig. The original mesh and geometry are retained; its render callback is
  removed so it stays stationary as the pommel, broad end seated into the grip
  with the existing metal bezel, and a continuous diagonal leather wrap.
  Sword, dagger and greatsword guards reuse the original Madness swept
  crossguard: its curve is flipped upward and increased slightly,
  while the two original rounded terminals are tapered into points as part of
  the same continuous guard mesh. Marc's Morningstar keeps its plain
  haft-to-head connection and has no horns.

The three variants are exposed from `madness-engine/weapons` as
`createMadnessSword`, `createRegularSword`, `createMarcsSword`, and the
corresponding `Dagger`, `Greatsword` and `Morningstar` factory names.


## Default finishes

The Madness sword, dagger and greatsword factories default to rose-gold blade
and hilt metal with a white leather grip. The Madness Morningstar uses the
same rose-gold metal and white grip. Marc's Sword defaults to gold blade and
hilt metal with a black wrap. Krystal Sword and Dagger default to platinum
metal with their independently customizable blue-charcoal leather and
ice-blue thread. These remain factory defaults; callers can override the
metals, leather and thread independently.

## Giant Madness Sword

`createMadnessGiantSword(GFX, options)` is the Madness Greatsword grown into an anime hero's giant sword, taller than
he is: the whole greatsword made `GIANT_SCALE` (1.5) times larger (blade, swept guard, banded grip and glass marble),
its blade first made broader and thicker for its length (`GIANT_SWORD_SPEC`), so that it is a slab of steel, and its
grip thinner (37 mm across once grown, where the greatsword's grown would be 51: still one a hand closes round).
It is finished in mirror chrome, blade and hilt, its grip wrapped in the marble's own color (the terracotta of its
spark, `SPARK.color`); the metals and grip take any of the usual options.

| | Overall | Blade | Blade width | Blade thickness | Grip | Guard span |
|---|---|---|---|---|---|---|
| Madness Greatsword | 1.524 m | 1.180 m | 88 mm | 5 mm | 280 mm | 220 mm |
| Giant Madness Sword | 2.286 m | 1.770 m | 225 mm | 21 mm | 420 mm | 330 mm |

Everything it reports of itself is at its own size (its `gripBounds`, `dimensions`, reach and handling: two-handed,
long), so a hand holds it by its grip as it holds any other weapon. The asset viewer lists it in the **Madness Set**.

```js
import { createMadnessGiantSword } from 'madness-engine/weapons';

const sword = createMadnessGiantSword(GFX);
hero.hold(sword);
```

## Krystal sword and dagger

The Krystal set retains the Madness sword and dagger blade dimensions, but
uses a dedicated lightning-bolt crossguard and diamond-stitched grip. Each
mirrored guard arm has three shallow directional bends, a reinforced root
(about 20.5 mm across), a substantial shaft (about 15.4 mm), and an integrated
taper to a sharp terminal point. The steel blade keeps its full working width
through most of its length, then transitions into a shorter, sturdier point.

The leather grip is dark blue-charcoal by default (`#25364a`) with contrasting
ice-blue thread (`#a7e6ff`). These are independently customizable: pass
`gripColor` and `threadColor` when creating a weapon, or change them later
with `setGripColor()` and `setThreadColor()`. Setting one does not alter the
other. Blade and hilt metals remain independently selectable.

The marble pommel is replaced by Krystal's actual transmissive crystal orb and
ray-marched vision material, scaled to the same 54 mm envelope. The orb's
brass stand is omitted; the existing hollow metal ferrule seats the glass.
Both weapons carry a separate, visible mist sheath around the blade. It uses
the same GLSL/WGSL ray-marched vision shader as Krystal's orb, mapped into an
elongated ellipsoid so the wisps stay close to the blade on both sword and
dagger. Call `setBladeMist(false)` to hide the blade sheath or
`setBladeMist(true)` to show it; the orb's own internal visions remain
visible independently.

```js
import * as GFX from 'madness-engine/gfx';
import { createKrystalSword, createKrystalDagger } from 'madness-engine/weapons';

const sword = createKrystalSword(GFX, {
  bladeMetal: 'steel',
  hiltMetal: 'silver',
  gripColor: '#25364a',
  threadColor: '#a7e6ff',
});
const dagger = createKrystalDagger(GFX);
scene.add(sword.group, dagger.group);

sword.setBladeMetal('chrome');
sword.setHiltMetal('brass');
sword.setGripColor('#75452e');
sword.setThreadColor('#ffb04a');
sword.setBladeMist(false);
```


## Wizard staff

`createStaff(GFX, options)` builds a gnarled wizard's staff about 1.7 m tall,
carved entirely from the library's wood textures (`textures/wood`, via
`woodBoardMaterial`), with the grain running along the staff. The shaft is a
tapering rod with a few knots, a leather grip with crossed thread, and two
roots entwined up toward the head. The head is a cradle of twisting, knotted
root tendrils that grows out of the shaft, bound by winding bands, and rises
in a ragged lip that clasps the topper. All of it is the same wood as the
shaft (only the optional grip wrap of leather and thread is not), and `setWood()` changes it
all at once. The `seed` shapes the gnarls: the same seed gives the same
staff.

The topper is the Krystal crystal orb (the default, with its ray-marched
visions) or, optionally, the Magic Egg's glass egg with its white/yellow mist,
stood on its broad end with the point up. Or it is one of the planets in glass,
each with its own mist (see `props/glass-planets`): `earth` (the glass Earth,
its continents etched on it), `mars`, `moon`, and Jupiter twice, `jupiter` (its
clouds as a colored field in the glass) and `jupiter-etched` (its zones and
belts etched into it). Use `topper: 'none'` for an empty cradle. Each topper is
built the first time it is shown.

A gem topper is the granite stone's shape cut from translucent glass in the gem's
color, with the granite's grain painted in as inclusions and a mist of the same
color inside (`heroes/rock-jewel`). Each is drawn at the orb's size.

Every planet is drawn at the orb's radius, the size its cradle is cut for, so
the Moon and Mars are not to scale beside the Earth on a staff. Mars, the Moon
and the etched Jupiter need their etching, and the field Jupiter its clouds;
those are canvases, loaded asynchronously, so load them before creating the
staff and pass them in `planetMaps`. Without its maps a planet is clear glass
with its mist.

The staff can also be made in metal: `metal` takes one of the 12 `METALS`
finishes (steel, silver, gold, copper, and the rest) for the shaft, the roots
and the head, in place of the wood. The grip, its thread and the topper are
unchanged. `setMetal()` changes the finish, and `setWood()` puts the wood back.

| Option | Choices | Default |
|---|---|---|
| `species` | any `WOOD_SPECIES` (walnut, oak, mahogany, maple, cherry, ash, pine, teak) | `walnut` |
| `finish` | `raw`, `sanded`, `lacquered` | `lacquered` |
| `metal` | `null` for wood, or any `METALS` finish (steel, silver, gold, copper, bronze, brass, titanium, chrome, platinum, rose gold, iron, pewter) | `null` |
| `wrap` | `true` or `false`: the leather and thread wrap on the grip (`setWrap()` toggles it) | `true` |
| `gripColor`, `threadColor` | six-digit hex, for the wrap | `#3a2418`, `#e2b857` |
| `topper` | `orb`, `egg`, the planets (`earth`, `mars`, `moon`, `jupiter`, `jupiter-etched`), the gems (`sapphire`, `ruby`, `emerald`, `amber`, `amethyst`, `topaz`, `aquamarine`, `garnet`, `peridot`, `tourmaline`), `none` | `orb` |
| `planetMaps` | `{ [planet]: maps }`, from `loadGlassPlanetMaps(planet)`, for a planet topper | `{}` |
| `vine` | `true` or `false`: the roots entwined up the shaft (fixed at creation) | `true` |
| `tendrils` | whole number from 8 to 32: how many roots make the cradle (fixed at creation) | `18` |
| `seed` | any number: shapes the gnarls (fixed at creation) | `7` |
| `detail` | positive number: scales the shaft, root, and tube mesh subdivisions | `1` |

```js
import * as GFX from 'madness-engine/gfx';
import { createStaff } from 'madness-engine/weapons';
import { loadGlassPlanetMaps } from 'madness-engine/props/glass-planets';

const staff = createStaff(GFX, { species: 'cherry', topper: 'egg' });
scene.add(staff.group);

staff.setTopper('orb');
staff.setWood('oak', 'sanded');
staff.setGripColor('#25364a').setThreadColor('#a7e6ff');

// Mars in glass, on a staff in gold; then the finish changes to rose gold.
const planetMaps = { mars: await loadGlassPlanetMaps('mars') };
const golden = createStaff(GFX, { metal: 'gold', topper: 'mars', planetMaps });
golden.setMetal('rose gold');
```

It is a two-handed weapon (`handling.hands`), and ranged. Its `gripBounds`
are the leather grip, 0.8 to 1.1 m up from its foot: a human holds it there,
upright at its side when it stands or walks, and swings it with both hands
on the grip, as a quarterstaff is (`man.hold(createStaff(GFX))`).

`staff.info` reports the wood or the metal, and the topper by its name (for
example `Glass Mars`).

## Baseball bat

`createBaseballBat(GFX, options)` builds a 34 inch (0.864 m) adult bat turned from
the library's wood (`textures/wood`, the same maps `woodBoardMaterial` gives a
board), with cloth grip tape round the handle. It is built at real size, as the
swords are: a 2½ inch (63.5 mm) barrel whose end is a flat face with a tight
edge, cupped 6 mm; a handle under an inch thick, in a long concave neck from the
barrel; a flared knob with a flat butt; and the growth rings of the species on
the end grain of the butt and the barrel. It stands on the butt of its knob at
the origin, barrel up (+y), as the swords stand on their pommels; the printed
label faces +z.

It is two-handed and of medium reach (`handling` is `{ hands: 'two-handed',
range: 'medium' }`, 0.61 m of reach from the grip). Its `gripBounds` are the
lower tape, where the hands go (the top hand 15 cm up, the other a hand's width
below it, from `secondGrip`); the rest of the tape, up to `handleBounds.top`,
is for choking up. `barrelBounds` is where the barrel is, and `sweetSpot` is
the height (its own y) a ball is best hit at, 16.5 cm from the end. Its weight
(`bat.mass`, in kilograms) follows the wood's density: about 0.88 kg (31 oz) in
the default ash.

```js
import * as GFX from 'madness-engine/gfx';
import { createBaseballBat } from 'madness-engine/weapons';

const bat = createBaseballBat(GFX, { species: 'maple', finish: 'lacquered', stain: '#2a1a12', gripColor: '#141414' });
scene.add(bat.group);

bat.setWood('ash', 'raw');                // the wood and its finish (the stain stays)
bat.setStain('#7a1f1f');                  // a stain over the wood, its grain showing through; null for the bare wood
bat.setGripColor('#1d3a6b');              // the grip tape (the finishing wraps follow it, unless set)
bat.setThreadColor('#ffffff');            // the finishing wraps at either end of the tape
bat.setLabel('Sluggers').setWear(0.5);    // the name on the barrel; how many balls it has hit (0 new to 1 a season)
```

The options are `species` (any `WOOD_SPECIES`, default `ash`: classic bat wood,
and its grain reads where maple's is nearly closed), `finish` (`raw`, `sanded`
or `lacquered`, the default), `stain`, `gripColor`, `threadColor`, `label` (the
name printed on the barrel, `false` for none), `wear` and `detail`. The label
and its wear are painted on a canvas, so a bat made where there is none (under
Node) has no label. `bat.info` reports the dimensions, the wood and the weight.

A human holds it by the tape in both hands, the right above the left, and the
batter's stance and moves (`batter`, `swing`, `bunt`; see
[people](people.md#fighting)) are written for it.

### Metal bats

`createMetalBat(GFX, { alloy, label })` is the same bat as a hollow shell of metal, with a ridged rubber grip, a collar
and an end cap. It has the wooden bat's length, sweet spot and grip, so it is held and swung the same. `BAT_ALLOYS` has
the metals: `titanium` (light), `maraging` steel (the default), `inconel`, `tungsten` (three times what the wood weighs)
and `reactor`, a dark shell with slots down the barrel and a green core, which `bat.setPower(p)` turns up and down.
`bat.mass` follows the metal's density. The viewer has it as `weapons/metal-bat`.

## Katana

`createKatana(GFX, options)` builds a katana at real size: a 70 cm blade (2.3 shaku) in a 27 cm hilt, 1.02 m
overall, standing on the bottom of its kashira (the pommel cap) with the point up (+y), like the swords. Its edge is
on the +x side, on the outside of the curve, and the point leans toward the back (-x), as a hardened edge makes a
blade lean.

- **The blade** is shinogi-zukuri, as nearly every katana is: a flat back (mune), the ridge (shinogi), the broad side
  (hira), a bevel to the edge, and a point (kissaki) closed off by the yokote line. It is 30.5 mm wide and 7.2 mm
  thick at the habaki, tapering to 21 mm and 4.8 mm where the kissaki starts, with a 17 mm sori (curve) that is
  deepest low down (koshi-zori). Each of its seven faces is its own strip, so the ridge and the edge stay sharp. The
  temper line (hamon) and the grain of the soft steel above it (ji-hada) are painted on its sides, with the haze
  (nioi) and a bright thread of grains (nie) along the line and the line turning back at the point (boshi).
- **The fittings**: the habaki (the collar that locks the blade in the scabbard, ribbed), two seppa, the tsuba (a
  77 mm round plate with its two hitsu-ana openings, a rolled rim and a raised ring on each face), the fuchi and the
  kashira.
- **The grip** (tsuka) is an oval of wood wrapped in ray skin (a lattice of nodules, large among small), a menuki on
  each face, and the cord (ito) crossing it diagonally, over and under, to leave a column of diamonds on each face
  (hishimaki). The cord tucks under the kashira and the fuchi. A katana is about 100 000 triangles at the default
  `detail`, most of them the cord; `detail: 0.5` halves the grip's and the blade's resolution.

```js
import { createKatana } from 'madness-engine/weapons';

const katana = createKatana(GFX, { bladeMetal: 'steel', hiltMetal: 'brass', guardMetal: 'blackened iron', gripColor: '#17181c' });
scene.add(katana.group);

katana.setBladeMetal('titanium');     // any METALS finish; the blade is polished to under half the metal's roughness
katana.setHiltMetal('gold');          // habaki, seppa, fuchi, kashira and menuki
katana.setGuardMetal('bronze');       // the tsuba: any METALS finish, or the 'blackened iron' it is usually made of
katana.setGripColor('#7a1f1f');       // the ito (the cord)
katana.setThreadColor('#f0e6d0');     // the ray skin showing between the cord
katana.setHamon('gunome');            // suguha, notare (default), gunome, choji, togari, midare; false for a plain blade
katana.bladeTip;                      // [x, y, z]: where the point is (the blade leans back toward -x, so a game's strike line follows it)
```

The temper line and the ray skin are painted on canvases, so a katana made where there is none (under Node) has a
plain blade and a plain grip. The parts are on the object: `blade`, `habaki`, `tsuba`, `seppa`, `fuchi`, `kashira`,
`handle`, `ito` and `menuki`, with `gripBounds`, `handleBounds` and `guardY` for fitting. `katana.info` reports the
dimensions, the curve, the temper line and the guard.

### Matthew's Blade

`createMatthewsBlade(GFX, options)` is the katana in Cloudflare's colors, with an orange and white grip: an orange
ito (`#F38020`) over white ray skin, the `'banded'` handle style and the `'cloud'` menuki, all in white, on gold
fittings and a blackened-iron tsuba. Both are katana options, and the stock katana keeps its defaults:

- `handleStyle: 'plain' | 'banded'` (default `'plain'`): `'banded'` adds two flat accent bands over the cord, one by
  the kashira and one by the fuchi, and a ring on the kashira's shoulder.
- `menukiStyle: 'creature' | 'cloud'` (default `'creature'`): `'cloud'` puts a puffy cloud on each face of the grip in
  place of the coiled creature, four puffs on a flat base, bent to the grip and standing over the cord.

The bands, ring and cloud take `accentColor` (`setAccentColor()` changes them). The grip's dimensions are the
katana's, so it is held the same way. Its `name` is "Matthew's Blade"; any `createKatana` option overrides its
defaults.

A human holds it in both hands, the right by the tsuba and the left at the kashira, and every sword stance and move
(`kendo`, `hasso`, `jodan`, `iai`, `men`, `nukitsuke`, `chiburi`, `noto`; see [people](people.md#fighting)) suits it.

## Magic Egg Sword, Dagger and Greatsword

`createMagicEggSword(GFX, options)` follows the Krystal sword construction
but replaces the crystal orb pommel with the repository's actual transmissive
Glass Egg shell and its white/yellow ray-marched mist. Sword, dagger and
greatsword share the same detached, stationary egg pommel, correctly fitted
with its narrow point facing outward and its broad shoulder meeting the grip.
The gold bezel forms a short collar around that upper shoulder and follows
the outside contour of the glass shell rather than passing through the egg;
the same fitted outer ferrule is used for Marc's Metal Egg pommel. The internal egg mist remains
visible independently of the separate blade sheath.

All three variants use the same three-bend lightning quillons as Krystal,
mirrored vertically so both arms sweep down. Their default blades are silver
and their hilts are gold. The grip uses silver leather (`#c0c0c0`) with gold diamond
stitching (`#ffd264`). Metal finishes, leather and thread remain
independently customizable through the factory options; grip and thread can
also be changed later with `setGripColor()` and `setThreadColor()`. Its
blade sheath uses the egg's white/yellow palette and can be toggled with
`setBladeMist()`.

```js
import * as GFX from 'madness-engine/gfx';
import {
  createMagicEggSword,
  createMagicEggDagger,
  createMagicEggGreatsword,
} from 'madness-engine/weapons';

const options = {
  bladeMetal: 'silver',
  hiltMetal: 'gold',
  gripColor: '#c0c0c0',
  threadColor: '#ffd264',
};
const sword = createMagicEggSword(GFX, options);
const dagger = createMagicEggDagger(GFX, options);
const greatsword = createMagicEggGreatsword(GFX, options);
scene.add(sword.group, dagger.group, greatsword.group);

sword.setGripColor('#d0d0d0');
sword.setThreadColor('#e8b62f');
sword.setBladeMist(false);
```



## Marc's family default finishes

Marc's sword, dagger, greatsword and morningstar default to gold metal with a black leather grip and diagonal black wrap. Caller-provided `bladeMetal`, `hiltMetal`, `metal` and `gripColor` options override these defaults.


## Banana dagger

`createBananaDagger(GFX, options)` is a half-peeled banana. It keeps the
dagger's blade (the same lenticular section, fuller and point, 240 mm long),
slimmed from 47 mm to 38 mm wide, and changes the hilt and the blade's line:

- **Blade:** curved off the grip and drawn out into a talon. The root stays
  upright so the blade leaves the grip tangent to it, in the same plane and
  bowing the same way, which makes one banana crescent of grip and blade. It
  turns 0.4 rad evenly along its length and a further 0.4 rad in the last of
  it, so the curve tightens into a hooked point, and it narrows early to draw
  that point out. The cutting edges, fuller and thickness all follow the
  curve (every section stays square to the blade line). It keeps its length
  along the curve.
- **Grip:** a ridged brass tube (five ridges), 135 mm along its arc against
  the dagger's 97 mm, that bows back through 0.7 rad (about 40°) in the
  blade's plane. It is fullest at the top and tapers to a small tip, the dark
  end of the banana. There is no pommel ball and no leather.
- **Guard:** no crossguard bar. The peel is the grip's own skin. The grip
  runs up into a short round neck, which the blade comes out of, and four
  flaps of brass skin grow out of the neck's surface (no collar and no
  ledge), fold back over its rim and hang down around the hand like a cup
  guard, curling in across their width to hug it. They are kept to about
  10 cm across so the weapon can be sheathed and worn. The face of each flap
  looking out is the pale inside of the peel: an inlay set into the brass,
  with a thin rim of the brass showing all round it.

Two metals, two toggles. The **blade metal** (platinum by default) is the
blade, the inlay on top of every petal, and the tip of the grip: they are one
material, so `bladeMetal` and `setBladeMetal()` change all of them together.
The **hilt metal** (brass by default) is the grip, the neck and the brass body
of the petals, and is changed by `hiltMetal` and `setHiltMetal()`.

Published dimensions: approximately 0.369 m overall (the bows shorten the
reach along the vertical, so length is measured from the lowest point of the
grip tip to the point), 240 mm blade along its curve, 38 mm width, 135 mm grip
along its arc and about 105 mm across the flaps.

```js
import * as GFX from 'madness-engine/gfx';
import { createBananaDagger } from 'madness-engine/weapons';

const banana = createBananaDagger(GFX, {
  bladeMetal: 'platinum',
  hiltMetal: 'brass',
});
scene.add(banana.group);
banana.setBladeMetal('chrome'); // blade, petal tops and grip tip
banana.setHiltMetal('gold');    // grip, neck and the brass body of the peel
```

`setGripColor` is accepted for the shared API but has no effect on this
weapon, since a metal grip has no leather to dye.

### Magic blade

The banana dagger can be a magic blade, like the Magic Egg dagger: a soft
white and yellow mist, in the Magic Egg palette, along the blade. It is a
layer of the one weapon, built in and **off to start with**, and it is
dimmer than the Magic Egg dagger's so the platinum still shows through.

The shader ray-marches an upright ellipsoid, so on this curved blade the mist
is a chain of six short stretches laid along the blade's line, each sized to
hold its own tilted part of the blade, and it follows the curve into the
talon. They share one group, so one switch shows and hides all of it. The
asset viewer's mist checkbox drives it.

```js
const banana = createBananaDagger(GFX);
banana.setBladeMist(true);  // on; setBladeMist(false) hides it again

createBananaDagger(GFX, { bladeMistVisible: true }); // starts on
createBananaDagger(GFX, { bladeMist: false });       // no mist layer at all
```


## Banana broadsword

`createBananaBroadsword(GFX, options)` is the broadsword-sized counterpart
to the banana dagger. It preserves the same curved, hooked blade, ridged
banana grip, four-flap peel guard, platinum inner peel and brass outer peel.
The blade and grip use the broadsword's measured dimensions: 786 mm along
the blade's curve, 34 mm blade width, just under the 36.4 mm grip-top diameter, 140 mm grip along its arc and a
220 mm nominal guard span. The curved banana silhouette gives it a shorter
end-to-end envelope than the straight broadsword.

The four existing peel flaps retain their shape and width, with their
vertical length increased by 15% so they read proportionally on the larger
weapon. The banana broadsword uses the same platinum/brass material controls
and hidden-by-default soft white/yellow blade mist as the banana dagger.

```js
import * as GFX from 'madness-engine/gfx';
import { createBananaBroadsword } from 'madness-engine/weapons';

const bananaSword = createBananaBroadsword(GFX);
scene.add(bananaSword.group);
```

## Spear

`createSpear(GFX, options)` builds a spear 1.78 meters to the end of its shaft, standing on its butt with the point up. Its heads run from the
first one anybody makes to one a smith would sign:

| `head` | What it is |
|---|---|
| `hardened` | No head: the shaft whittled to a point and charred till it is hard |
| `scrap` | A shard of sheet steel in a split in the shaft, lashed with cord |
| `leaf` | Forged, with a rib down it, on a socket pinned to the shaft (the default) |
| `winged` | The same, longer, with two lugs under it |

`metal` is any of `METALS`, `species` the wood of the shaft, `hands` is `two-handed` or, to go beside a shield,
`one-handed`, and `seed` moves the knots of a rough one.

```js
import { createShield, createSpear } from 'madness-engine/weapons';

player.hold(createSpear(GFX, { head: 'scrap' }));
```

## Shield

`createShield(GFX, options)` builds a shield facing +z with its top toward +y. The forearm lies behind it, along x, at `strap`:
`man.hold(shield, { hand: 'L' })` puts it on that arm of the human, a shonen figure, the ink man, Paint Guy, the Accountant, Senator Banhammer or Senator Burnout, through one
strap and the fist closed on the other. `strap.loops` is where the fist goes, for his right hand and his left.

| Option | Choices |
|---|---|
| `shape` | `round`, `heater`, `kite`, `tower` |
| `material` | `wood`, or any of `METALS` |
| `trim` | The metal of its edge, boss and rivets |
| `emblem`, `number` | What is painted on it: a football team's emblem, a number, or neither |
| `paint`, `accent` | The color of its face, and of what is painted on that |
| `wear` | 0 to 1: how split, gouged and weathered it is |
| `fit` | Straps made to measure for one arm: `{ side, forearm, girth, palm }`, or null for straps that do for either |

With `fit`, the shield is centered on the forearm and stands off from it far enough that an elbow clears a face that is bent back. `side` is `'L'` or `'R'`,
`forearm` how long it is from wrist to elbow (0.3), `girth` how thick the arm is at its thickest, half through, with what is on it (0.055), and `palm` how far
the middle of the fist is from the line of the arm (0.035). `strap.grip` is then the middle of the grip, and `strap.forearm` where the forearm is in the other strap.

In wood it is boards on battens, nailed through; in metal, one dished sheet over a rolled edge.

## Rifle

A service rifle, 0.87 meters long, of no army in particular. Its muzzle is toward +z and its sights are up.

```js
import { createRifle } from 'madness-engine/weapons';

const rifle = createRifle(GFX, { furniture: '#6b6a4f' });
soldier.hold(rifle);        // carried, shouldered and fired by a soldier (people.md#soldier)
rifle.setBolt(1);           // locked back: it is empty
rifle.muzzle;               // [x, y, z] of the end of the barrel
```

`RIFLE_POINTS` says where it is held and what it rests on: `grip`, `forend`, `butt`, `sights`, `muzzle`.
