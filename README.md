# Small Steps

*An Evolvia game: you are Pip, eleven months old, and today you learn to walk.*

A 3D game (Three.js) in a living room seen from toddler height. Each chapter teaches Pip a new skill, and each skill opens up more of the room.

1. **Crawl.** Crawl around and grab 4 toys. One is under the coffee table, where only a crawler fits.
2. **Stand.** Pull yourself up on the couch: a grip game, three good grips.
3. **Cruise.** Hold on to furniture to stay steady and get the TV remote from the coffee table. Between pieces of furniture the wobble meter appears: keep it in the middle with A / D, or plop.
4. **Walk.** Stand by the armchair and walk to Mama with nothing to hold.
5. **Toddle.** Walk (or run) to the garden door.

Also: a cat to pat, picture books and a cookie, babbling (Mama answers), sound made in code.

Built from [evolvia-template](https://github.com/pbrudny/evolvia-template), so players can change it with "What if…?" on [Evolvia](https://evolvia.atabuilderslab.pl).

## Controls

| Key | Action |
|-----|--------|
| W A S D | Crawl, cruise, toddle (relative to the camera) |
| Drag, ← → | Look around |
| E | Grab, pull up, pat the cat |
| Space | Stand up / get down |
| A / D | Balance, when standing with nothing to hold |
| Shift | Careful steps; run once Pip can walk |
| B | Babble |

On phones: a joystick and Grab / Stand / Slow / Babble buttons.

## Milestones

| id | When |
|----|------|
| `explorer` | 4 toys found |
| `stand` | Stand learned |
| `first-steps` | Walk learned (reached Mama) |
| `garden` | Garden door reached |

## What is in it

```
game/sim.js              all rules: integer millimetres, 30 steps per second, seeded random only
game/render.js           the 3D room, Pip, Mama and the cat (reads the state, never changes it)
game/main.js             loop, controls, HUD, speech bubbles, sound, platform messages
game/platform.js         the only way the game talks to Evolvia (fixed file)
game/vendor/three.module.js   Three.js r149 (MIT), vendored: the game loads nothing from the network
bot.js                   a bot that plays all chapters (path finding + a balance controller)
tests/rules.test.mjs     rule tests
gates.mjs                all automatic checks (fixed file)
constitution.md          the rules every change must keep
```

## Run and check

```bash
python3 -m http.server 8000   # then open http://localhost:8000
node gates.mjs                # all checks
node bot.js --games 20        # how far the bot gets
```

## Credits

Game idea and first version: Piotr Brudny, with Claude. Part of Evolvia, a class project for Event Driven Programming at akademiata.pl. Three.js © three.js authors, MIT licence.
