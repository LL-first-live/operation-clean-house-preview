# Witness Clock

A small, dependency-free JavaScript example from a browser horror prototype. It separates an action, its outcome and the evidence available to a witness.

### What you can learn

A player releases a door. Someone may leave through it. The player may already be facing the other way. A reliable case report needs three separate facts.

## Run the checks

Use Node.js 22 or newer. No installation step, game assets, browser, API key or active network connection is needed.

    node test.mjs

Expect 100 action timelines, five equipment events and a separate check for witnessed and unwitnessed outcomes.

## Try the distinction

    import { beginEvidence, advanceEvidence, evidenceFacts } from './witness.mjs';

    const scene = beginEvidence('staff', 'lost');
    advanceEvidence(scene, 0.89);
    const event = advanceEvidence(scene, 0.02);
    if (event.commit) {
      // Start the mechanism here. Actual sensors set the other flags.
    }
    scene.doorOpened = true;
    scene.departed = true;
    console.log(evidenceFacts(scene));

The person left. The witness flag remains false until a caller with a suitable sight check sets it. The module never infers a safe arrival.

## Integration notes

- Pass active seconds. Freeze the clock when play is paused. Check the returned commit and finish flags once per update. A long frame can raise both.
- Cancellation or danger before the 0.9-second threshold ends a pending choice. After commitment, danger can interrupt an unsettled record. The caller decides when the record has been settled.
- The staff keys are `saved` and `lost`. They describe a recording. The ward keys are `cover` and `expose`. These names are retained from the prototype.
- Equipment echoes use a separate queue. Submit active times in chronological order, and update the last accepted time only when an event is accepted.
- Visibility, audio, rendering, save I/O and physical movement are responsibilities of the host game.

## An exercise

Add a line-of-sight input to your own test harness. Run the same escape twice, once from behind a wall. The physical result should be identical. The written report should change.

## Origin and scope

Extracted by LL-first-live from an independent campaign prototype. This directory contains only the timing functions, tests and accompanying text. It does not distribute the campaign, the player build, the private story outline, voice recordings or art.

## Licence

[MIT + NO CLAUDE, version 1.0](LICENSE) · `LicenseRef-MITNC-1.0`

Source-available under a custom licence. Non-excluded recipients may make commercial use subject to the terms. The exclusions and notice obligations travel with covered redistributions. Read the full licence before use. A copy of the [repository licence](../../LICENSE) is included here so that the example can travel on its own.
