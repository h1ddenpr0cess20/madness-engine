# Madness Engine: notes for Claude

## Which people to use

**Use the hero-based people, unless the user asks for another kind.** They are the current, highest-quality model, and what this project's games are meant to look like.

- `createFootballPlayer`, `createHockeyPlayer`, `createFigureSkater`, `createReferee`, `createSpaceman`, `createSoldier`, `createTrainer`: athletes, on the hero's body.
- `createHero`: everybody else.
- All from `madness-engine/people`, all on `src/people/hero.js`.

`createHuman` is the **older** model (MakeHuman body, painted skin). Do not start a new game on it, do not replace the hero's skin with its painted one (`humanTextures`), and do not mix the two in one person. The cartoon and drawn figures (shonen, ink, noir, Paint Guy…) are for games in that style, when asked for.

## If a game needs them cheaper

Never quietly make them worse. A game that bakes or simplifies its people keeps, for anybody close to the camera:

- the hero's face, unsimplified, with its skin color, normal and roughness maps and `skinMaterial`;
- the hair, the beard, the brows and lashes, the eyes, and the inside of the mouth;
- the face's bones and muscles, so that expressions and speech work (`poseFace`, `sayingOf`, `musclesOf`);
- the finishes of the gear (`finishMaterial` in `src/people/athlete/outfit.js`).

Save on those far away instead, and make the moving cheaper (`skinner` in `src/models/rig.js`): about 100 000 points is a few milliseconds. FOOTSOLDIERS does this (`scripts/bake.mjs`, `src/people/figure.js`). Put the game's figure beside the engine's own and look at both before calling it done. If something has to be left out, say so to the user.

## Working here

- Check the code before saying what the engine has or lacks: `docs/people.md`, `docs/library.md`, then the source.
- `npm test`, `npm run lint`.
- American English.
