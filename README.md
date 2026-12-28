# Operation Clean House · Public Preview

A single-mission browser FPS set in a London townhouse on a rainy night. Cut the power, enter through the cellar or take the front door. The route changes what happens inside. You will need to identify threats, protect civilians and decide when to hold fire.

**[Play the published preview](https://ll-first-live.github.io/operation-clean-house-preview/)** · [Try the first code lesson](examples/witness-clock/README.md) · [Report an issue](https://github.com/LL-first-live/operation-clean-house-preview/issues)

> **Preview language** — The current game uses Chinese menus and subtitles. This README and the teaching example are in English. For the preview, use a desktop browser with WebGL, a keyboard and a mouse.

## Solo infiltration · P5.1

This branch sends you into the house alone. Your two teammates stay on the radio. Press `Z` for a situation report and `Tab` to read your objectives. The pause menu lets you disable English voice lines while keeping Chinese subtitles. The three difficulty presets change enemy perception, reaction time and use of cover.

The optional house investigation takes you through the kitchen, cellar and study in any order. The case code changes each run. Enter digits to try a combination, press `Backspace` to correct it or `E` to leave the case. Completing the investigation gives you an additional decision at the final terminal.

To cut the power, get close to a breaker on the porch or in the cellar, aim at the handle and hold `E`. Releasing early, turning away or stepping back cancels the action. Night vision switches on when the circuit opens.

## Start here

Open the preview and press `Space` to skip the introduction. Select **DEPLOY** at the bottom of the briefing panel. Click inside the game to capture the mouse. Press `Esc` to pause and release it.

There is no radar or floating health display. Use `Tab` to check your objectives. In the kitchen, look for a damaged phone before heading upstairs.

| Input | Action |
| --- | --- |
| `W A S D` · `Shift` · `C` | Move, sprint, crouch |
| Mouse · Left / right button | Look, fire, aim |
| `Q` · `E` | Lean left or right. Nearby interactions take priority on `E`. |
| Hold `Shift` | Move quietly when crouched or steady your aim when stationary |
| `L` · `N` | Toggle the flashlight or night vision |
| `Z` · `X` | Request a radio update or challenge a suspect |
| `F` · `G` | Breach or use melee, throw a flashbang |
| `1–4` · `R` · `H` | Select a weapon, reload, replace armour |
| `B` · `Tab` · `Esc` | Toggle canted aim, view objectives, pause |

## Lesson 01 · Witness Clock

**If you open a door and look away, what can you honestly say you saw?**

[Witness Clock](examples/witness-clock/) is a small JavaScript example from a separate prototype. It keeps three things apart — the action you chose, the event that happened and the evidence you witnessed. It runs independently of the game.

With Node.js 22 or newer, run this from the repository root. The example needs no package installation.

```sh
node examples/witness-clock/test.mjs
```

The tests cover 100 action timelines, five equipment events and a comparison between witnessed and unwitnessed outcomes. [Read the walkthrough](examples/witness-clock/README.md) or [inspect the timing code](examples/witness-clock/witness.mjs).

## Run the game locally

The game uses Three.js, Vite and the Web Audio API. The production build in [docs/index.html](docs/index.html) is a single self-contained HTML file. You can download it and open it directly.

For development, install Node.js 22 or newer and run these commands from a local checkout.

```sh
npm ci
npm run dev
```

To check level geometry and build the preview, run the following commands separately.

```sh
node scripts/audit_level.mjs
node scripts/audit_interactions.mjs
npm run build
```

The optional `node scripts/make_arms.mjs` step regenerates the [original first-person arm model](src/assets/fps/arms.glb). The build embeds the model and audio so they remain available offline.

Vite writes `dist/index.html`. GitHub Pages serves the checked-in `docs/` directory on `main`. After verifying a build in a browser, copy the new HTML file into `docs/` before publishing.

| If you want to study… | Start with… |
| --- | --- |
| Frame timing, input and mission states | [Game.js](src/game/Game.js) |
| Doors, geometry and visibility checks | [SafehouseArena.js](src/world/SafehouseArena.js) |
| Resolution scaling and post-processing | [Renderer.js](src/engine/Renderer.js) |
| Synthesised sound and spatial audio | [AudioEngine.js](src/engine/AudioEngine.js) |
| Level reachability | [audit_level.mjs](scripts/audit_level.mjs) |

When reporting a bug, include your browser, the room or floor, the route you took and what you expected to happen.

## A note from the next project

> At 3:42 a.m., someone knocks twice.<br>
> You knock once to let them know you’re awake.<br>
> Under your bed, someone knocks once, too.

A separate English-language horror project is in pre-production. The public preview remains a separate single mission.

## Licence and attribution

Copyright © 2026 LL-first-live. The project’s original code and documentation are available under the [MIT + NO CLAUDE License, version 1.0](LICENSE) (`LicenseRef-MITNC-1.0`). This is a custom source-available licence. It permits commercial use by non-excluded recipients subject to its full terms, including notice and redistribution requirements. See Section 2 for the exclusions and the independent-user provision.

Third-party components retain their own licences. The [Three.js notice](THIRD_PARTY_NOTICES.md) also accompanies the offline build.

This independent, unofficial fan-made technical preview was inspired by the “Clean House” mission in *Call of Duty: Modern Warfare* (2019). It is unaffiliated with Activision, Infinity Ward and their partners. The project licence grants no rights to third-party names, trademarks or other protected material.
