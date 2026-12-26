# X Country California

A trucking game that is trying to teach you something. Nicky Porter, of [Capital Adventures](https://github.com/h1ddenpr0cess20/capital-adventures), has been fired and replaced by an AI trained on everything he ever said in a meeting. The dentists who backed his app now own a truck. He leases it from them.

There is a sealed crate for San Francisco, and a list of things to pick up on the way. The list does not say where they are. It gives clues, and you work out the town: who grows the garlic, who digs the borax, who has snow. Then you open the map, pick a road, and mind your fuel, your food, and the eleven hours the law lets you drive.

It owes a lot to Didatech's *Crosscountry Canada* (and yes, there was a real *Crosscountry California*). All of the writing, code, and drawing here is new.

## Run it

```bash
cd examples/x-country-california
npm install
npm run dev
```

`npm test` plays the whole story to all three endings without a browser. `npm run build` makes a folder that runs anywhere, `dist/`.

## Play it

Type what you want to do, or press the buttons. A game is 2, 3, or 5 pickups, and it saves itself in every town.

| Where | What works |
| --- | --- |
| In a town | `go north`, `go to fresno`, `map`, `list`, `look`, `load`, `pick up garlic`, `get gas`, `eat`, `sleep`, `shower`, `hint`, `logbook`, `deliver`, `help`, and some things it should not understand |
| On the road | Arrow keys steer, speed up, and brake. Space honks, Tab changes the view. `headlights`, `wipers`, `jake 2` |
| On a phone | Buttons for all of it |

You can drive each road or let it go by on the map. In between there is a pre-trip inspection, a dock to back into, a scale to slide your axles for, the roadside sign test, fog, chains, and the Grapevine.

## What is true

The people are made up. The logbook is not: each of its 50 entries says where it is from, and links there. They cover how trucking works, what grows where, and the arguments of 2026: licenses that read "No Name Given," the 13,000 licenses California canceled, the English rule, sham schools, robotaxis, driverless trucks, and layoffs blamed on AI. Where people disagree, the game lets both of them talk, and says what nobody has counted.

**How it was checked.** The facts were looked up in December 2026 from web search results, which quote and summarize the pages they link to. The full articles were not opened. Read the source before you rely on a number, above all for the parts that are still in court.

## Change it

| To change | Edit |
| --- | --- |
| Towns and roads | `src/map.js` |
| Cargo, clues, and wrong guesses | `src/cargo.js` |
| Facts and their sources | `src/facts.js` |
| The story and what commands do | `src/story.js` (what he understands is `src/commands.js`) |
| The radio, billboards, and names | `src/text.js` |
| Things that happen on the way | `src/events.js` |
| What each kind of road is like | `src/legs.js`, `src/world.js` |
| The mini-games | `src/games/` |

To try things: `?from=needles` starts in a town, `&seed=7` fixes the list, and `&bot` drives for you.
