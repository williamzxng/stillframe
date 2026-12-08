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

## Build process

I started with the question of whether a photograph could change a 3D world. The shutter captures a square image along with depth and object visibility. The game clips meshes to the camera's view and stores that geometry with the print.

Placing the print transforms the captured pieces into the new view and gives the solid surfaces collision. The placement also records the changes it made so undo can restore the scene. I built the garden puzzles around a simple result you can see right away, like a photograph becoming a path across a gap.

## What I learned

I learned to think about a camera as a way to select geometry. What the player sees in a print, which parts of a mesh fit inside the frame, and what should be walkable each need their own rules. A single bridge is a good way to see whether those rules agree.

## Gameplay preview

https://github.com/user-attachments/assets/ac98a4f1-8800-45a8-95a3-674ab77fd8e4
