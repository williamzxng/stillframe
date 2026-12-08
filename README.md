# Stillframe — The Lightwell Observatory

[**Play Stillframe**](https://williamzxng.github.io/stillframe/) · [Gameplay preview](#gameplay-preview)

Stillframe is a first-person puzzle set in a floating garden. Point an instant camera at part of the scenery, take a photo, then place the print in the world. The geometry in the frame can form a bridge or make an opening, and the player can walk on the resulting surfaces. The goal is to reach the observatory dome.

**Stack** · Vanilla JavaScript, Three.js, WebGL, HTML/CSS, Web Audio. The standalone build bundles the browser assets into one HTML file.

## Play

| Action | Keyboard and mouse |
| --- | --- |
| Walk and look | WASD to move, mouse or arrow keys to look |
| Take a photo or place the equipped print | Click, F, or Enter |
| Equip camera or a print | 1 for camera, 2 for a print, or use the inventory |
| Jump, rotate the print, or undo a placement | Space, R, or Q/Z |
| Show a hint or pause | H for a hint, Esc or P to pause |

Touch play has an on-screen thumbstick, drag-to-look, and buttons for using the camera and prints.

## How the photo mechanic works

1. **Capture the view.** The shutter uses a square view frustum. The engine renders the exposure and a separate sky layer, then reads visibility and depth to track which objects and surfaces the photograph actually saw.
2. **Keep geometry with the print.** Candidate meshes are clipped to the view volume. The print stores their geometry and transforms in camera-relative coordinates along with its image and material data. This is what lets a photograph become part of the playable scene.
3. **Project it back into the garden.** Placement builds a target transform from the current camera, preview framing, and print rotation. The engine clips scene geometry in the destination volume and adds eligible parts of the photographed geometry to render and collision state. Each placement records changes so undo can restore the previous scene.
4. **Build puzzles around the tool.** The garden provides positions where the same operation can bridge a gap or reveal a route. The project’s early build discussion focused on making that cause and effect obvious enough to understand from a short clip.

## Find your way around the code

| File | Responsibility |
| --- | --- |
| [stillframe/dist/engine.js](stillframe/dist/engine.js) | First-person movement, capture, visibility, mesh clipping, placement, and undo |
| [stillframe/dist/world.js](stillframe/dist/world.js) | Garden layout, scenery, and puzzle objects |
| [stillframe/dist/camera.js](stillframe/dist/camera.js) | First-person camera prop and its presentation |
| [stillframe/dist/ui.js](stillframe/dist/ui.js) and [map.js](stillframe/dist/map.js) | Inventory, prompts, pause, accessibility controls, and garden map |
| [stillframe/tools/standalone.mjs](stillframe/tools/standalone.mjs) | Bundles the modular game and its assets into the top-level HTML |

## Run, rebuild, and check a change

Open the top-level [index.html](index.html) in a WebGL-capable browser for the bundled version. To edit the modular version, serve its directory over HTTP from the repository root:

```sh
python3 -m http.server 8000 --bind 127.0.0.1 --directory stillframe/dist
```

Open `http://127.0.0.1:8000/`. After making and testing a source change, use Node.js to regenerate the published artifact:

```sh
node stillframe/tools/standalone.mjs
```

GitHub Pages serves the root bundle from `main`, so commit both the module changes and the regenerated `index.html` when shipping a game change. Smoke-test both versions by entering the garden, taking a photo, placing a path across a gap, walking onto it, and undoing the placement. Check a rotated print and touch controls when they are affected.

## Gameplay preview

[![Stillframe — The Lightwell Observatory gameplay preview](https://pbs.twimg.com/amplify_video_thumb/2123816749057646592/img/Juc-S_NQGfDgOxcq.jpg)](https://x.com/willz4400/status/2123817426638995782)

[Watch the original recording on X](https://x.com/willz4400/status/2123817426638995782).
