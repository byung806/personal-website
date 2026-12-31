# White

White dust, threads and blooms on black, in plain WebGL2. Only the mirror has a dependency (MediaPipe). After "White Figure" by terne.

Every grain's place is a function of its number and the time, so nothing is simulated or remembered: any frame can be
drawn on its own, in any order, and comes out the same. That is what makes it usable in a live page and in a rendered reel.

| File | What it is |
| --- | --- |
| `engine.ts` | `White`: draws layers with motion blur, bloom, a soft shoulder and grain |
| `glsl.ts` | The shaders, and the helpers a layer's GLSL can use (`rnd`, `bell`, `onSphere`, `flow`, `turn`, `bend`) |
| `layers.ts` | Ready-made layers: `haze` `figure` `comet` `threads` `frames` `shell` `burst` `orb` `rays` `vortex` `splash` `core` `blooms` `links` `wake` `inflow` `motes` `strings` |
| `figure-scene.ts` | The 14.3 s film, built from those layers |
| `mirror.ts`, `tracker.worker.ts` | A camera or video turned into dust: `Mirror.open(video)`, then `mirror.dust(...)` is a layer. The worker finds the person and hands with MediaPipe, on the device; its models and `vision.js`, a copy of the package's `vision_bundle.js` to renew when the version changes, are in `public/white` (Apache 2.0) |
| `you.ts` | What you can do in the mirror: fist, burst, threads between hands |
| `chain.ts`, `play.ts` | The game's rules, and the live player for /play/light |
| `body.ts` | 16,000 points of a person, baked by `scripts/bake-body.py` from BodyParts3D, © The Database Center for Life Science, CC BY 4.0. Keep that credit wherever `figure` is shown |

## Use it

```ts
import { White } from './engine';
import { burst, haze } from './layers';

const white = new White(canvas, { keep: true }); // keep: the canvas can be read back
white.resize(1080, 1920);
const layers = [
  haze({ count: 20000, at: [0, 0, 0], radius: [2, 2, 1], wind: [0, -0.1, 0], light: 0.6 }),
];
white.render(t, { camera: { eye: [0, 0, 4], at: [0, 0, 0] }, layers }); // t in seconds
```

- **In a reel:** step `t` by `1 / fps`, render, save the canvas. Don't use the wall clock.
- **The whole film:** `const film = figureScene(); white.render(t, film.frame(t))`, for `t` up to `film.duration`.
- **Over footage:** `look: { paper: null }` leaves the background transparent. `ink` changes the light's colour.
- **The treatment:** `look` also sets `exposure`, `glow`, `haze`, `gamma`, `grain` and `blur`.
- **Everything at once:** `field.pull` winds every grain into a point, `field.touch` parts them round one.
- **A person from footage:** `Mirror.open` takes any video element. Stepping by hand, wait until `mirror.busy` is false after each picture.
- **Slower machines:** `white.quality` (0 to 1) thins the dust; `resize` smaller for fewer pixels.
- **Units:** at distance 4, one unit is 540 px of a 1080 px wide frame.

## A layer of your own

```ts
const ring: Layer = {
  kind: 'dust', count: 5000,
  glsl: `vec3 at(int id, float t, out float light) {
    float a = rnd(id, 1) * TAU + t; light = 0.6;
    return vec3(cos(a), sin(a), 0.0) + bell(id, 2) * 0.02;
  }`,
  at: () => ({}), // uniforms for this moment, or null to skip it
};
```

`t` differs from grain to grain, because the blur asks where a grain was a moment ago. Use `uT` for the frame's own time.
