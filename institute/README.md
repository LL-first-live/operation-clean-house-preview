# Into the Unwaking
## Institute No. 4 · Public preview 0.3.0

[Play in your browser](https://ll-first-live.github.io/operation-clean-house-preview/into-the-unwaking/) · [Report an issue](https://github.com/LL-first-live/operation-clean-house-preview/issues)

A short first-person horror game for desktop. A researcher’s grown son went into a closed institute three nights ago. Find him and bring him home.

**Before playing**
This chapter contains a pursuit, a body, bereavement, sudden sounds, body horror, and brief changes in lighting. Controls & settings includes an option to reduce camera motion and flashes.

### A winter search

Two real-time opening sequences span 37 seconds. A family recording from July 1998 leads to a security feed from the winter of 2019. Space skips it. After returning to the title, Replay the opening starts a new run with the film. Approach the entrance and use F to knock or E to enter. After the door locks, F tries to force it. There are eight pieces of evidence to inspect. A winter porter, a winged apparition and Dr Bishop each respond to a different part of your equipment or movement. Check the brass fasteners on the two accessible sash windows. Step back or right-click before contact to cancel. The lift, switchboard, phone, and evidence use short first-person actions. On the listening floor, the first Tab repeats the pattern, a second shows its order.

### Play offline

Download the [single-file build](https://github.com/LL-first-live/operation-clean-house-preview/raw/refs/heads/main/docs/into-the-unwaking/index.html) and open it in a recent desktop Chrome or Edge with WebGL 2 and hardware acceleration enabled. The game runs locally. The first load prepares textures, lighting and the character rig. Headphones are recommended. All spoken lines are presented as English text. Sound effects are synthesised locally. There are no network calls, ads, or analytics.

| Input | Action |
| --- | --- |
| WASD, Shift, C | Walk, hold to sprint, toggle crouch |
| Mouse or arrow keys | Look around |
| E | Use an object, inspect a clue or put it down. Hold when prompted |
| F | Knock, force the entrance, tap the vial or turn evidence over |
| J | Review collected evidence. Time stops during inspection |
| Drag and wheel | Turn and zoom in the evidence viewer |
| Tab | Get a bearing or review the desk sequence |
| L | Toggle torch |
| Left click or Space, right click | Fire, aim |
| M | Silence the call when offered |
| R, Q | Select a short or long delay, place the phone or recover it before it rings |
| Esc | Put down evidence, pause or resume |

If the browser refuses mouse capture, drag to look and fire with Space. The chapter has retry points in the gallery and the cold store. Progress lasts until you start again or close the page.

### Build from this source

Use Node.js with npm. From the project directory (`institute/` in the repository) run the following commands.

```sh
npm ci
node scripts/audit_level.mjs
node scripts/audit_encounters.mjs
npm run build
```

Open `dist/index.html`. Vite bundles the scene, the photographs used as evidence, the rig and the renderer into one file. `npm run dev` runs the local development server. The downloadable build already contains all required assets.

### Optional playthrough test

After building, install the Playwright package in a Python environment and run `python scripts/playthrough.py` with desktop Chrome installed. Set `CHROME_BIN` to use a particular Chrome executable. The headless test uses a virtual pointer lock inside the page. It creates a probe copy of the built HTML under `qa-output/` and reads internal positions to guide keyboard and relative mouse events. The test walks from the entrance to the closing scene, tries a wrong sequence, checks a death and retry, collects all eight records, and completes the chapter with all rounds left. The probe and screenshots are local test files. Run `python scripts/encounter_retries.py` for a separate fixture that places the test character directly in each encounter and verifies both retries, an unprotected hit, a crouched dodge, and prologue replay. Run the two scripts separately.

### Implementation notes

- `src/opening.js` directs both opening sequences. `src/summer.js` models the cicada and its articulated wings. `src/touch.js`, `src/foot.js` and `src/courtyard.js` control actions, the boot and the operable sashes.
- `src/encounters.js` controls the three threats. `src/apparitions.js` builds their articulated meshes.
- `src/main.js` manages the chapter, input, encounters, pause and checkpoints.
- `src/layout.js`, `src/world.js` and `src/gallery.js` define collision, navigation and the three spaces. `src/echo.js` isolates the relay puzzle.
- `src/ao.js` and `src/face.js` contain the pursuer, generated surface geometry and the two-arm handover. The internal class name predates the English adaptation.
- `src/render.js`, `src/material.js` and `src/weapons/` implement lighting, surface detail and first-person hands. `src/audio.js` supplies spatial effects. `src/records.js` creates the reversible evidence.
- `window.__UNWAKING__.status()` and `window.__UNWAKING__.perf()` expose read-only snapshots. Frame times are in milliseconds. They reflect the current browser and device.

### Scope and limitations

The current preview targets desktop keyboard and mouse. Performance depends on hardware acceleration. The opening and final performances use subtitles and original synthesised effects. There are no recorded voices or permanent saves. Please include your browser, screen size and the last on-screen objective in bug reports.

### Credits

An original story and production by LL-first-live. English writing, prop design, opening beats, action timing suggestions and test cases developed with Gemini 4 Neon Extra High. Implementation, integration and testing assisted by Codex. The three fictional photographs were generated for this chapter with OpenAI image generation. All rooms are rendered in real time. This build includes no third-party game rips, music, recorded speech or voice models.

The source is available under the custom MIT + NO CLAUDE terms in [LICENSE](LICENSE). See [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md) for Three.js.
