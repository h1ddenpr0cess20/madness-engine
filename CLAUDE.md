# Madness Engine: notes for Claude

## American English only (hard rule)

This holds for the engine and for every game and project made with it: dialogue, narration, on-screen text, names, docs, comments, identifiers, commit messages and pull requests. The only exception is one the user asks for by name.

- **Spelling:** color, gray, center, favorite, traveler, organize, defense.
- **Words:** cookie, not biscuit; mom, not mum; line, not queue; outhouse or bathroom, not privy or loo; mad, not cross; around, not round.
- **Idiom:** it has to sound American, not only be spelled that way. No "love" or "dear" as a form of address, "lad", "aye", "shan't", "daft", "whilst", "ever so", "I've a…", "haven't got" or "mind the step". A storybook, medieval or fantasy setting is no reason for British speech.
- **Voices:** cast American voices. A character who is from somewhere else on purpose (a French wind) is fine; British is never the default.

Read dialogue over for British idiom before committing it, and again before paying to have it recorded.

## Which people to use

**Use the hero-based people, unless the user asks for another kind.** They are the current, highest-quality model, and what this project's games are meant to look like.

- `createFootballPlayer`, `createHockeyPlayer`, `createFigureSkater`, `createReferee`, `createSpaceman`, `createSoldier`: athletes, on the hero's body.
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
- American English only: see the hard rule at the top.
