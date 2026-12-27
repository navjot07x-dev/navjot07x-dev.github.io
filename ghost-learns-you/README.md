# 👻 Ghost Learns You — Adaptive Maze AI

![Ghost Learns You cover](assets/cover.svg)
*Cover artwork (SVG), not a screenshot. Real gameplay/menu/mobile screenshots are kept with the source as `screenshot-gameplay.png`, `screenshot-menu.png`, `screenshot-mobile.png`.*

**▶ Live demo:** https://navjot07x-dev.github.io/ghost-learns-you/

Escape procedurally generated 3D mazes, collect every key, and reach the glowing exit —
while a ghost hunts you with **A\* pathfinding** and **learns your habits**: your favourite
turns, routes and shortcuts. The longer you play, the better it predicts where you'll go
and cuts you off.

## How to play

- **Move:** WASD / arrow keys, touch swipe, or the on-screen D-pad
- Collect all 🔑 keys, then reach the neon **EXIT** portal
- Caught by the ghost = lose a life (3 lives, brief invulnerability after respawn)
- **Levels mode:** bigger maze, faster and smarter ghost each level
- **Daily maze:** same seeded maze for everyone, every day — copy your score and challenge a friend
- **P** pauses · **🧠 See AI brain** shows the ghost's path, your heatmap and its predicted target

## How the AI works (honestly)

No neural network, no ML hype — it's behaviour tracking + prediction, which is exactly
why it works in a browser with zero training data:

1. **A\* pathfinding** finds the ghost's shortest route, replanned several times a second.
2. **Behaviour learning:** every move you make updates a model of your turn choices at
   intersections (straight / left / right / back), your favoured directions, and a 4×4
   heatmap of where you like to go. It persists in `localStorage` (with a reset button —
   "Forget me"), so the ghost remembers you between sessions.
3. **Prediction + interception:** the ghost simulates you forward a few steps, weighting
   each possible turn by your recorded habits (plus a pull toward keys/exit), then runs to
   intercept the predicted tile instead of chasing where you are now. Higher levels predict
   further ahead and intercept more often.
4. The **Ghost learning meter** and stats panel show what it has learned about you live.

Maze generation uses a recursive backtracker with extra loops knocked through (so there
are shortcuts worth learning), and a seeded RNG makes the daily maze identical for everyone.

## Graphics (Three.js)

A lantern-lit 3D maze rendered with Three.js (pinned CDN version, no build step):

| # | Feature | Implementation |
|---|---------|----------------|
| 1 | Procedural noise grain | fbm noise on world position injected into materials via `onBeforeCompile` — no texture images |
| 2 | Normal mapping | Procedural normal perturbation from noise gradients for wood/stone grooves and floor tiles |
| 3 | Roughness map | Noise-driven roughness: wet patches/puddles glossy, dry wood/stone matte |
| 4 | Ambient occlusion | Corner/ground darkening in shaders + contact shadow blobs under characters |
| 5 | Soft directional shadows | PCFSoft shadow mapping from a moon light that follows the player |
| 6 | Subsurface scattering | *Approximation:* custom wrap-lighting/translucency shader so paper lanterns glow from within |
| 7 | Planar reflection | Three.js `Reflector` water channel mirroring the scene (quality-gated) |
| 8 | Water caustics | Animated time-based caustic pattern in the floor shader over wet areas |
| 9 | Fresnel rim light | View-angle rim term on walls, player, keys and the ghost's translucent shader |
| 10 | Volumetric fog | *Approximation:* exponential scene fog + soft drifting mist sprites |
| 11 | Emissive bloom | UnrealBloomPass post-processing — neon exit sign, lanterns and keys bleed light |
| 12 | ACES filmic tone mapping | `ACESFilmicToneMapping` for deeper colours and calmer glow |

**Environment:** the maze sits in a night garden — grass, stone apron, perimeter
fence and lanterns, pine trees, bamboo, bushes, rocks, grass tufts, distant hills
in fog, gradient sky with moon and stars — so there is no empty void around the maze.

**Display:** the game fills the viewport (100dvh) on desktop and mobile, with a
responsive HUD, minimap, fullscreen button, camera zoom (+/− buttons or mouse
wheel), aspect-aware camera framing for portrait phones, and an info drawer for
the learning/graphics panels on small screens. Title screen orbits the lantern
maze; catch/win flashes and a level-intro toast give feedback.

**Quality settings:** Auto / High / Medium / Low, plus toggles for bloom, reflections,
shadows and fog. Low disables bloom/reflections and reduces shadows so it runs on student
laptops and phones. If WebGL is unavailable, the page shows a clear fallback message.

## Characters

Both characters are proper procedural chibi models built in code (Three.js
primitives + custom shaders — no external model or texture files):

- **The Explorer (you):** face with blinking eyes, brows, nose, smile and
  cheeks; hair under an explorer cap; teal hoodie with zipper, pockets, belt
  and coral scarf; backpack with straps; arms with hands/fingers and legs
  with shoes. His right hand holds a swinging paper lantern (SSS-approx
  shade + warm flickering point light). Procedural animation: walk cycle with
  opposite arm/leg swing, body bob, lean into turns, idle breathing and
  looking around, panic run + scared face when the ghost is close, a
  fall-and-spin when caught, and a jump-with-arms-up celebration on level win.
- **The Ghost:** translucent sheet body with a wavy animated tail, fresnel rim
  glow, glowing inner core and heart, coral bow, big expressive eyes with
  lids/brows, fanged grin, reaching arms with claw fingers, and orbiting
  wisp particles. Her face and colour change with her mood — hunting,
  clever grin + narrowed eyes when intercepting your predicted route,
  triumphant when she catches you, then briefly stunned with dizzy stars so
  you can respawn fairly. She visibly grows and pulses as her learning %
  rises.

Character materials use the same graphics pipeline as the maze (procedural
grain, roughness variation, fresnel rim), contact shadows ground both
characters, and Low quality reduces particles/shadows while keeping the
characters fully modelled.

## Tech

- Vanilla HTML/CSS/JavaScript + [Three.js](https://threejs.org/) (CDN, pinned `0.160.0`)
- `logic.js` — pure, DOM-free game logic (seeded RNG, maze generation, A\*, learning model)
- `game.js` — Three.js scene, shaders, gameplay loop, input, HUD
- WebAudio sound effects generated in code (no audio assets), mutable
- `localStorage` for learned profile, best score and settings — nothing is uploaded

## Run locally

```bash
# any static server works (ES modules + import maps need http, not file://)
python -m http.server 8000
# open http://localhost:8000
```

## Tests

```bash
node tests/logic.test.js
```

Covers: seeded RNG determinism, maze solvability, daily-seed reproducibility, A\* optimality
and wall respect, learning-model behaviour (confidence growth, prediction actually changing
after training), serialize/reset, level scaling, and a balance simulation (a naive bot vs
the ghost over 40 seeded runs — the ghost catches it sometimes, and it can win level 1).

## License

MIT — see [LICENSE](LICENSE).

Built by [Navjot Singh](https://navjot07x-dev.github.io/) (Integrated BCA + MCA, GNDU Amritsar).
