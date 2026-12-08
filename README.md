# Stillframe — The Lightwell Observatory

[Play Stillframe](https://williamzxng.github.io/stillframe/) · [Watch the demo clip on X](https://x.com/willz4400/status/2123817426638995782)

Explore a floating garden with an instant camera. Photograph part of the scenery, then place the print to make a path you can walk on. The goal is to reach the observatory dome.

## How it works

Three.js renders the garden in first person. Taking a photo records geometry in the camera’s view. When you place the print, the engine projects those shapes back into the scene as solid ground. The projection code lives in `stillframe/dist/engine.js`. The root `index.html` bundles the game into one file.

## Run locally

Open `index.html` directly in a browser.
