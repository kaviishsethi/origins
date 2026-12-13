// Both illustrations are authored in display space. Keep the ink intact and add the reflections.
uniform sampler2D foil;
uniform sampler2D collectible;
uniform float time;
uniform float clockTime;
uniform float tear;
uniform vec2 aim;
varying vec2 printUv;
varying vec3 surface;
varying float side;
varying float flight;
varying float assembled;
varying float seed;

void main() {
  vec2 uv = printUv;
  vec4 ink = mix(texture2D(foil, uv), texture2D(collectible, uv), assembled);
  if (ink.a < .45) discard;
  vec3 n = normalize(cross(dFdx(surface), dFdy(surface)));
  float roll = uv.x + .35 * uv.y + .22 * n.x - aim.x * .49 + aim.y * .13;
  float band = roll - (.67 + .93 * sin(clockTime * 1.13 + time * .8));
  float shine = exp(-52. * band * band);
  vec3 rainbow = .5 + .5 * cos(roll * 12. + clockTime + vec3(.1, 2., 4.));
  vec3 color = ink.rgb * (.91 + .09 * n.z);
  color += (.055 + .23 * shine) * rainbow + .08 * shine;

  // Fine ridges leading out of the crimp and a specular edge on the loose cubes.
  float end = abs(uv.y - .5);
  float fold = sin(uv.x * 107. + 9. * end + 2. * sin(uv.x * 33. - end * 23.));
  float rim = pow(abs(uv.x * 2. - 1.), 7.);
  color += (1.-assembled) * (.22 * pow(max(0.,fold), 6.) * smoothstep(.27,.46,end) + .24 * rim * shine);
  float light = pow(max(0.,dot(n,normalize(vec3(.4,.7,.6)))), 8.);
  color = mix(color, color * .53 + vec3(.07,.095,.22), side * flight);
  color += flight * (vec3(.16,.12,.3) * abs(n.x) + light * vec3(1.,.89,.66));
  float sparkle = pow(max(0.,sin(seed * 234. + time * 14.)),12.);
  color += flight * sparkle * vec3(.84, .91, 1.);

  float cut = (360./416.) - uv.y;
  float fuse = smoothstep(0., .04, tear) * (1. - smoothstep(.12,.53,time));
  float glow = exp(-abs(cut)*49.) * (1. - smoothstep(tear-.025, tear+.025, uv.x));
  float point = length(vec2((uv.x - tear)*.7, cut));
  color += fuse * vec3(1.,.76,.32) * (glow * 1.45 + exp(-point*28.) * 3.);
  // One traveling foil highlight when the final row locks.
  float stripe = uv.x - .55 * uv.y + .83 - (time-1.43) * 3.1;
  color += exp(-stripe*stripe*20.) * (.17 + .36 * rainbow);
  gl_FragColor = vec4(color, 1.);
}
