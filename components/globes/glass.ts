import * as THREE from 'three';

const fullscreen = /* glsl */ `
varying vec2 vUv;
void main() { vUv = uv; gl_Position = vec4(position.xy, 1.0, 1.0); }`;

/** The room: one colour, lit from above the shelf. */
export const roomMaterial = () => new THREE.ShaderMaterial({
  uniforms: { color: { value: new THREE.Color() }, aspect: { value: 1 } },
  depthTest: false,
  depthWrite: false,
  vertexShader: fullscreen,
  fragmentShader: /* glsl */ `
varying vec2 vUv; uniform vec3 color; uniform float aspect;
void main() {
  vec2 p = (vUv - vec2(.5, .56)) * vec2(min(aspect, 1.7), 1.0);
  float pool = exp(-dot(p, p) * 2.6);
  vec3 c = color * mix(.56, 1.22, pool);
  c = mix(c, color * 1.12, smoothstep(.34, .0, vUv.y) * .35); // the table catches a little more light
  gl_FragColor = vec4(c, 1.0);
}`,
});

/** Puts the rendered worlds on screen, tone mapped and dithered so the room never bands. */
export const screenMaterial = () => new THREE.ShaderMaterial({
  uniforms: { picture: { value: null } },
  depthTest: false,
  depthWrite: false,
  vertexShader: fullscreen,
  fragmentShader: /* glsl */ `
varying vec2 vUv; uniform sampler2D picture;
void main() {
  gl_FragColor = vec4(texture2D(picture, vUv).rgb, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  gl_FragColor.rgb += (fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453) - .5) / 255.;
}`,
});

/** A water-filled glass ball: bends the picture behind it, splits colour at the edge, and reflects a window. */
export const glassMaterial = () => new THREE.ShaderMaterial({
  uniforms: {
    picture: { value: null },
    resolution: { value: new THREE.Vector2() },
    radius: { value: 100 }, // of the ball on screen, in pixels
    room: { value: new THREE.Color() },
  },
  vertexShader: /* glsl */ `
varying vec3 vN; varying vec3 vP;
void main() {
  vec4 p = modelViewMatrix * vec4(position, 1.0);
  vN = normalMatrix * normal; vP = p.xyz;
  gl_Position = projectionMatrix * p;
}`,
  fragmentShader: /* glsl */ `
varying vec3 vN; varying vec3 vP;
uniform sampler2D picture; uniform vec2 resolution; uniform float radius; uniform vec3 room;

float slab(float x, float a, float b, float s) { return smoothstep(a - s, a + s, x) * smoothstep(b + s, b - s, x); }

// Four panes of a window, up and to the left
float window(vec3 r) {
  vec3 l = normalize(vec3(-.62, .62, .52));
  float d = dot(r, l);
  if (d < .2) return 0.;
  vec3 x = normalize(cross(vec3(0., 1., 0.), l)), y = cross(l, x);
  vec2 q = vec2(dot(r, x), dot(r, y)) / d;
  float w = slab(q.x, -.42, .42, .025) * slab(q.y, -.62, .62, .025);
  return w * (1. - slab(q.x, -.022, .022, .012)) * (1. - slab(q.y, -.03, .03, .012));
}

void main() {
  vec3 n = normalize(vN), v = normalize(-vP);
  float facing = clamp(dot(n, v), 0., 1.);
  float r = sqrt(1. - facing * facing);
  vec2 uv = gl_FragCoord.xy / resolution;
  vec2 bend = -n.xy * radius / resolution * (.06 * r + .3 * pow(r, 12.));
  float split = .008 + .05 * pow(r, 10.);
  vec3 through = vec3(
    texture2D(picture, uv + bend * (1. - split)).r,
    texture2D(picture, uv + bend).g,
    texture2D(picture, uv + bend * (1. + split)).b);

  vec3 mirror = reflect(-v, n);
  float fresnel = .02 + .9 * pow(1. - facing, 4.5);
  vec3 around = room * mix(.55, 1.9, smoothstep(-.5, .9, mirror.y)) + .12;
  vec3 c = mix(through * (1. - .22 * pow(r, 5.)), around, fresnel * .75);
  c += window(mirror) * mix(.34, .8, r) * vec3(1., .985, .95);
  // light leaving through the far side
  float low = smoothstep(.35, 1., dot(normalize(n.xy + 1e-4), normalize(vec2(.62, -.6))));
  c += low * slab(r, .84, .93, .045) * .3 * (room + .35);
  c *= 1. - .3 * smoothstep(.965, 1., r);

  gl_FragColor = vec4(c, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`,
});
