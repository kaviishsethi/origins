// Coordinates use the 286 x 416 foil print, with Y up. The seal meets the body at 152.
uniform float time;
uniform float tear;
uniform float clockTime;
uniform vec2 grid;
attribute vec4 cell;
varying vec2 printUv;
varying vec3 surface;
varying float side;
varying float flight;
varying float assembled;
varying float seed;

mat2 rotate(float a) {
  return mat2(cos(a), sin(a), -sin(a), cos(a));
}

void main() {
  vec3 p;
  #ifdef STRIP
    printUv = vec2(uv.x, (360. + uv.y * 56.) / 416.);
    flight = 0.;
    assembled = 0.;
    side = 0.;
    seed = 0.;
    // The cut side curls toward the viewer. The uncut end stays pinned to the pouch.
    float curl = max(0., tear - uv.x);
    float toss = clamp(time / .52, 0., 1.);
    p = vec3(position.x * 286., uv.y * 56., 0.);
    p.yz = rotate(curl * 1.65 + toss * 7.4) * p.yz;
    p.x += 22. * curl * curl;
    p.y += curl * (64. + 7. * sin(uv.x * 12. + clockTime * 4.));
    p.z += curl * 42.;
    p.xy = rotate(-toss * 1.6) * p.xy;
    p += vec3(340. * toss, 152. + 420. * toss - 225. * toss * toss, 270. * toss);
  #else
    vec2 center = cell.xy;
    seed = cell.z;
    vec2 tile = center + position.xy / grid;
    // A wave frees the lower corners first. The middle cells return first.
    float start = .15 + .29 * center.y + .084 * seed;
    float land = .88 + .36 * length(center - .5) + .11 * cell.w;
    float launch = smoothstep(start, start + .56, time);
    float gather = smoothstep(land, land + .45, time);
    flight = launch * (1. - gather);
    assembled = smoothstep(.69 + .33 * seed, 1.25 + .2 * seed, time);
    float card = smoothstep(.7, 1.48, time);
    printUv = mix(tile * vec2(1.,360./416.), tile, assembled);
    side = 1. - abs(normal.z);

    vec2 size = mix(vec2(286.,360.), vec2(260.,364.), card);
    vec3 origin = vec3((center - .5) * size, 0.);
    origin.y -= 28. * (1. - card);
    vec3 block = position * vec3(size / grid, mix(.05, 12., flight));
    // Separate the tiles just before liftoff. The pulse seals the new print from the center out.
    float seal = 1.49 + .28 * length(center - .5);
    float gap = smoothstep(.08,.24,time) * (1. - smoothstep(seal, seal + .085, time));
    block.xy *= 1. - .091 * gap - flight * (.17 + .25 * seed);
    float spin = (launch + gather) * 3.141593;
    block.xy = rotate(spin * (1. + floor(cell.w * 3.))) * block.xy;
    block.yz = rotate(spin * (1. + floor(seed * 3.))) * block.yz;

    // Let each piece describe an arc through depth, leaving a hole over the light source.
    vec2 direction = normalize(center - .5);
    float angle = (.38 + .88 * seed) * flight + (time - .76) * flight * 2.1;
    vec3 orbit = vec3(rotate(angle) * direction * (165. + 184. * cell.w), -180. + 560. * seed);
    p = mix(origin, orbit, flight) + block;
    p.z += sin(flight * 3.141593) * (seed - .4) * 85.;
  #endif

  // Taper the foil at the heat seals and put a few ridges in the shoulders.
  vec2 q = printUv * 2. - 1.;
  float neck = smoothstep(.87, .91, abs(q.y));
  float bend = (1. - assembled) * (1. - flight);
  p.z += bend * (1. - neck) * (11. * (1. - q.x*q.x) + sin(q.x*31. + q.y*7.) * 2. * pow(abs(q.y), 4.));
  p.x *= 1. - bend * (.025 * cos(q.y * 1.9) + .02 * exp(-abs(abs(q.y)-.84)*32.));
  surface = (modelViewMatrix * vec4(p, 1.)).xyz;
  gl_Position = projectionMatrix * vec4(surface, 1.);
}
