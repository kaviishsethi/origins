uniform float time;
uniform float tear;
varying vec2 point;
// Three independently lit slats in the negative space left by the wrapper.
float slat(vec2 p, float offset, float slope) {
  p.y -= offset;
  p.x -= slope * p.y;
  vec2 d = abs(p) - vec2(51., 10.);
  return length(max(d,0.)) + min(max(d.x,d.y),0.) - 1.5;
}

void main() {
  vec2 p = point;
  float r = length(p);
  float halo = exp(-r*r/118000.);
  if (tear == 0.) {
    gl_FragColor = vec4(.49,.25,1.,.16*halo);
    return;
  }
  float open = smoothstep(.06,.74,time) * (1.-smoothstep(1.46,2.22,time));
  float pull = smoothstep(.0,.6,tear) * (1.-smoothstep(.14,.64,time));
  float angle = atan(p.y,p.x);
  float ray = pow(.5+.5*sin(angle*29. + sin(angle*19.)*3. + time*2.),5.);
  vec3 rgb = (.16 + .43*open) * vec3(.49,.25,1.) * halo;
  rgb += (.52*open + .10*pull) * vec3(.44,.75,1.) * (1. + ray*.35) * exp(-r*r/56000.);
  rgb += open * vec3(.59,.58,.76) * exp(-r*r/7600.);

  float emblem = smoothstep(.61,.85,time) * (1. - smoothstep(1.1,1.37,time));
  if (emblem > 0.) {
    vec2 q = p / (.78 + .17 * emblem);
    float slide = (1. - emblem) * 58.;
    float distanceToMark = min(slat(q, 0., -1.), min(
        slat(q - vec2(slide, 0.), 36., 1.), slat(q + vec2(slide, 0.), -36., 1.)));
    vec3 hue = mix(vec3(.78,.38,1.),vec3(.12,1.,.72),smoothstep(-49.,49.,q.y+.26*q.x));
    float inside = 1. - smoothstep(-1.,1.,distanceToMark);
    rgb *= 1. - .83 * emblem * exp(-r*r/11200.);
    rgb += emblem * (hue * inside + .46 * hue * exp(-abs(distanceToMark)/10.)
      + .5 * exp(-abs(distanceToMark)/2.));
  }

  // Backlight grows only as far as the tear. Break the beam into fine shafts.
  vec2 beam = p - vec2(0.,152.);
  float along = clamp(beam.x,-143.,286.*tear-143.);
  float dist = length(vec2(beam.x-along, beam.y));
  float angleToSeam = atan(beam.x, max(1.,beam.y+80.));
  float rays = .38 + .26 * pow(.5 + .5*sin(angleToSeam*62.+sin(angleToSeam*13.)*3.), 3.);
  rays *= smoothstep(-12.,40.,beam.y);
  rgb += vec3(1.,.64,.19) * pull * (1.15 * rays * exp(-dist*.008) + 1.65*exp(-dist*.048));
  float wave = clamp((time-1.42)/.65,0.,1.);
  float ring = abs(r - 140. - 460.*wave);
  rgb += vec3(.6,.98,1.) * sin(wave * 3.141593) * (exp(-ring/4.) + .5*exp(-ring/30.));
  float alpha = clamp(max(max(rgb.r,rgb.g),rgb.b),.001,1.);
  gl_FragColor = vec4(rgb / alpha, alpha);
}
