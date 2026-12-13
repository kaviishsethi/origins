import {
  BoxGeometry, BufferAttribute, BufferGeometry, DoubleSide, Group, InstancedBufferAttribute,
  InstancedBufferGeometry, MathUtils, Mesh, PerspectiveCamera, PlaneGeometry, Points, Scene,
  ShaderMaterial, Texture, Vector2, WebGLRenderer,
} from 'three';
import tileVertex from './tiles.vert.glsl?raw';
import tileFragment from './tiles.frag.glsl?raw';
import lightFragment from './light.frag.glsl?raw';

const columns = 20;
const rows = 26;
const ease = MathUtils.smoothstep;

export interface PackPose {
  x: number;
  y: number;
  tear: number;
  burstAt: number | null;
}

// The same 520 pieces carry both prints. Only the clock, seam and camera change per frame.
function blocks() {
  const cube = new BoxGeometry();
  const geometry = new InstancedBufferGeometry();
  geometry.index = cube.index;
  geometry.attributes = cube.attributes;
  geometry.instanceCount = columns * rows;
  const cells = new Float32Array(geometry.instanceCount * 4);
  const random = MathUtils.seededRandom;
  random(2026);
  for (let i = 0; i < geometry.instanceCount; i++) {
    cells.set([((i % columns) + .5) / columns, (Math.floor(i / columns) + .5) / rows, random(), random()], 4 * i);
  }
  geometry.setAttribute('cell', new InstancedBufferAttribute(cells, 4));
  return geometry;
}

function sparks() {
  const geometry = new BufferGeometry();
  const seeds = new Float32Array(360 * 3);
  for (let i = 0; i < seeds.length; i++) seeds[i] = MathUtils.seededRandom();
  geometry.setAttribute('position', new BufferAttribute(seeds, 3));
  return geometry;
}

const sparkVertex = `
  uniform float time, tear, density;
  varying vec3 tint;
  void main() {
    // Individual grains launch at the advancing tip, then fall under gravity.
    float age = max(time,0.) + (tear-position.x)*.32;
    float life = .57 + position.z * .87;
    vec3 p = vec3(286.*(position.x-.5),152.,18.);
    p += vec3(440.*(position.y-.5), 65.+310.*position.z, 240.*position.y) * age;
    p.y -= 385.*age*age;
    vec4 projected = modelViewMatrix * vec4(p,1.);
    gl_Position = projectionMatrix * projected;
    gl_PointSize = density * (5.+12.*position.y) * 900. / -projected.z;
    tint = mix(vec3(1.,.69,.29),vec3(.54,1.,1.),step(.68,position.z));
    tint *= step(0.,age) * (1.-smoothstep(.12,life,age));
  }`;
const sparkFragment = `
  varying vec3 tint;
  void main() {
    vec2 d = abs(gl_PointCoord-.5)*2.;
    float flare = max(0.,1.-length(d));
    float core = pow(flare,4.) + .55*flare*exp(-18.*min(d.x,d.y));
    gl_FragColor = vec4(min(vec3(1.),tint+.38*core),core*max(tint.r,tint.b));
  }`;

export function createPackScene(
  canvas: HTMLCanvasElement, print: HTMLImageElement, texture: HTMLImageElement, card: HTMLImageElement, pose: PackPose,
) {
  const context = canvas.getContext('webgl2', { alpha: true, antialias: true, powerPreference: 'low-power' });
  if (!context) return null;
  const renderer = new WebGLRenderer({ canvas, context, alpha: true });
  const scene = new Scene();
  const camera = new PerspectiveCamera(45, 1, 5, 3200);
  camera.position.z = 900;
  const packet = new Group();
  scene.add(packet);

  const uniforms = {
    grid: { value: new Vector2(columns, rows) },
    clockTime: { value: 0 }, time: { value: -1 }, tear: { value: 0 },
    aim: { value: new Vector2() }, density: { value: 1 },
    foil: { value: new Texture(texture) }, collectible: { value: new Texture(card) },
  };
  for (const texture of [uniforms.foil.value, uniforms.collectible.value]) {
    texture.anisotropy = Math.min(4, renderer.capabilities.getMaxAnisotropy());
    texture.needsUpdate = true;
  }
  const ink = { uniforms, vertexShader: tileVertex, fragmentShader: tileFragment };
  const body = new Mesh(blocks(), new ShaderMaterial(ink));
  const strip = new Mesh(new PlaneGeometry(1, 1, 80, 12), new ShaderMaterial({
    ...ink, defines: { STRIP: 1 }, side: DoubleSide,
  }));
  const glitter = new Points(sparks(), new ShaderMaterial({
    uniforms, vertexShader: sparkVertex, fragmentShader: sparkFragment, transparent: true, depthWrite: false,
  }));
  const light = new Mesh(new PlaneGeometry(1800,1800), new ShaderMaterial({
    uniforms, transparent: true, depthWrite: false,
    vertexShader: `varying vec2 point;
      void main() {
        point = position.xy;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.);
      }`,
    fragmentShader: lightFragment,
  }));
  light.position.z = -24;
  light.renderOrder = -1;
  packet.add(body, strip, glitter);
  scene.add(light);

  let zoom = 1;
  function resize() {
    const width = canvas.clientWidth, height = canvas.clientHeight;
    const h = print.clientHeight;
    if (!width || !height || !h) return;
    const ratio = Math.min(devicePixelRatio, 2, Math.sqrt(2_000_000 / (width * height)));
    renderer.setPixelRatio(ratio);
    renderer.setSize(width, height, false);
    camera.aspect = width / height;
    camera.fov = MathUtils.radToDeg(2 * Math.atan(height * 416 / (1800 * h)));
    camera.updateProjectionMatrix();
    uniforms.density.value = h / 416 * ratio;
    zoom = Math.min(1.46, height * .57 / h, width * .77 / (h * 286 / 416));
  }

  let frame = 0;
  let previous = 0;
  const epoch = performance.now();
  function draw(now: number) {
    frame = requestAnimationFrame(draw);
    const t = pose.burstAt === null ? -1 : Math.max(0, (now - pose.burstAt) / 1000);
    if (t < 0 && !pose.tear && !pose.x && !pose.y && previous && now - previous < 30) return;
    const age = (now - epoch) / 1000;
    const tear = pose.tear;
    const aim = uniforms.aim.value;
    const catchUp = 1 - Math.exp(-.014 * (now - previous));
    aim.x += (pose.x - aim.x) * catchUp;
    aim.y += (pose.y - aim.y) * catchUp;
    previous = now;
    uniforms.clockTime.value = age;
    uniforms.time.value = t;
    uniforms.tear.value = tear;
    const idle = 1 - tear;
    const turn = ease(t, 2.04, 2.46);
    const impact = Math.exp(-(((t - 1.59) / .13) ** 2));
    const size = 1 + (zoom - 1) * (tear * .48 + ease(t, 0, .43) * .52);
    const scale = size * (1 + impact * .075 + turn * .49);
    packet.scale.setScalar(scale);
    light.scale.setScalar(size);
    packet.position.y = idle * Math.sin(age * 1.9) * 3.3;
    packet.rotation.x = idle * (aim.y * .14 + Math.cos(age * 1.23) * .035) - .09 * ease(t, .15, .85) * (1 - turn);
    const tilt = idle * (aim.x * .2 + Math.sin(age * 1.45) * .08) + .34 * Math.sin(t * 4) * ease(t, 0, .65);
    // Stop exactly edge-on so the face never reads backwards before the live story takes over.
    packet.rotation.y = MathUtils.lerp(tilt, -Math.PI / 2, turn);
    packet.rotation.z = (.025 * idle * Math.sin(age * 1.3) - .058 * tear) * (1 - turn);
    if (t > 2.35) canvas.style.opacity = String(1 - ease(t, 2.35, 2.48));
    strip.visible = t < .52;
    glitter.visible = tear > 0 && t < 1.44;
    renderer.render(scene, camera);
  }

  const observer = new ResizeObserver(resize);
  function dispose() {
    cancelAnimationFrame(frame);
    observer.disconnect();
    for (const object of [body, strip, glitter, light]) {
      object.geometry.dispose();
      object.material.dispose();
    }
    uniforms.foil.value.dispose();
    uniforms.collectible.value.dispose();
    renderer.dispose();
    canvas.style.removeProperty('opacity');
  }

  try {
    let failed = false;
    renderer.debug.onShaderError = () => { failed = true; };
    resize();
    // Compile all four passes while the accessible static print is still visible.
    renderer.compile(scene, camera);
    draw(performance.now());
    if (failed || context.isContextLost()) {
      dispose();
      return null;
    }
    observer.observe(canvas);
    observer.observe(print);
    return dispose;
  } catch (error) {
    dispose();
    throw error;
  }
}
