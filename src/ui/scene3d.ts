/**
 * The Shield view's 3D drawing (three.js), loaded only when that view is opened.
 *
 * CONCEPT ILLUSTRATION, NOT A CALCULATION. It draws the configured stack as a part one could
 * build: the layers' materials, order and linear thickness (areal density / cited density) come
 * from the calculator; the screws, the isogrid ribs and the target frame are drawn for the eye and
 * exist nowhere in the model. No particle, track, dose field or secondary is drawn here, because
 * the app does not calculate any.
 *
 * One WebGL context renders into an off-screen buffer that is copied to the page's 2D canvas, only
 * when something in it changed and only while it is on screen. If the context is lost, the last
 * good frame stays until `onlost` hands over to the SVG section drawing.
 */
import * as T from 'three';
import { DRAW_MAX_CM, cm } from './model.js';
import type { Mat, Slab } from './model.js';

const R = 2; // plate radius, scene units
const CM = 1 / 6; // scene units per centimetre along the beam
const DEPTH_MIN = 0.02;
const DEPTH_MAX = DRAW_MAX_CM * CM; // deeper layers are drawn cropped; the caption says so
const BOLT_R = 1.8;
const HOLE = 0.062;
const calm = matchMedia('(prefers-reduced-motion: reduce)');
/** Phones, tablets and small processors get a smaller shadow map and fewer pixels. */
const lite = (navigator.hardwareConcurrency || 8) <= 4 || matchMedia('(pointer: coarse)').matches;

export type PartId = 'bolts' | 'face' | 'iso' | 'back' | 'one' | 'two' | 'spider' | 'target';
export interface PartText { name: string; sub: string }
interface Pose { explode: number; section: number; t1: number; t2: number; th: number; ph: number; zoom: number }
export interface Skin { ink: string; mut: string; hot: string; halo: string; shadow: number }
interface Placed { id: PartId; text: PartText; x: number; y: number; w: number; low: boolean; flip: boolean; x0: number; r: number; box: [number, number, number, number] }
export interface View3D {
  set(p: Partial<Pose>): void;
  configure(layers: Slab[], text: Record<PartId, PartText>): void;
  show(id: PartId, on: boolean): void;
  select(id: PartId | null): void;
  skin(s: Skin): void;
  home(): void;
}

// ---- geometry ---------------------------------------------------------------------------
// the rim is drawn as 160 straight steps, so rim smoothness does not cost triangles in every small hole
function circle(p: T.Shape, r: number): void {
  for (let i = 0; i < 160; i++) {
    const q = (i / 160) * Math.PI * 2;
    if (i) p.lineTo(Math.cos(q) * r, Math.sin(q) * r);
    else p.moveTo(r, 0);
  }
  p.closePath();
}
const hole = (x: number, y: number, r: number): T.Path => {
  const h = new T.Path();
  h.absarc(x, y, r, 0, Math.PI * 2, true);
  return h;
};
const boltAt = (i: number): [number, number] => {
  const a = ((i + 0.5) / 24) * Math.PI * 2;
  return [Math.cos(a) * BOLT_R, Math.sin(a) * BOLT_R];
};
const boltHoles = (): T.Path[] => Array.from({ length: 24 }, (_, i) => hole(...boltAt(i), HOLE));
function extrude(shape: T.Shape, t: number, b: number, seg = 26): T.BufferGeometry {
  const g = new T.ExtrudeGeometry(shape, { depth: t - 2 * b, bevelEnabled: b > 0, bevelThickness: b, bevelSize: b, bevelOffset: -b, bevelSegments: 2, curveSegments: seg });
  g.translate(0, 0, b);
  // smooth shading around the rim
  const pos = g.getAttribute('position') as T.BufferAttribute;
  const nor = g.getAttribute('normal') as T.BufferAttribute;
  let rim = 0;
  for (let i = 0; i < pos.count; i++) rim = Math.max(rim, Math.hypot(pos.getX(i), pos.getY(i)));
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const r = Math.hypot(x, y);
    const nz = nor.getZ(i);
    if (r > rim - b - 0.004 && Math.abs(nz) < 0.97 && rim > 0.3) {
      const s = Math.sqrt(1 - nz * nz) / r;
      nor.setXY(i, x * s, y * s);
    }
  }
  return g;
}
function plate(t: number, b = 0.018, r = R, holes = true): T.BufferGeometry {
  const s = new T.Shape();
  circle(s, r);
  if (holes) s.holes.push(...boltHoles());
  return extrude(s, t, b);
}
function isogrid(t: number): T.BufferGeometry {
  const s = new T.Shape();
  circle(s, R);
  s.holes.push(...boltHoles());
  const a = 0.44;
  const h = (a * Math.sqrt(3)) / 2;
  const rib = 0.036;
  const lim = 1.6;
  const tri = (x: number, y: number, up: boolean): void => {
    const cy = up ? y + h / 3 : y + (2 * h) / 3;
    const q = [0, 1, 2].map((k) => (Math.PI * 2 * k) / 3 + (up ? Math.PI / 2 : -Math.PI / 2));
    if (q.some((v) => Math.hypot(x + (Math.cos(v) * a) / Math.sqrt(3), cy + (Math.sin(v) * a) / Math.sqrt(3)) > lim)) return;
    const ro = a / Math.sqrt(3) - rib * 2;
    const c = 0.05;
    const p = q.map((v) => [x + Math.cos(v) * ro, cy + Math.sin(v) * ro] as [number, number]).reverse();
    const path = new T.Path();
    p.forEach((o, i) => {
      const n = p[(i + 1) % 3]!;
      const m = p[(i + 2) % 3]!;
      const k = (c * 1.5) / Math.hypot(n[0] - o[0], n[1] - o[1]);
      const from: [number, number] = [o[0] + (m[0] - o[0]) * k, o[1] + (m[1] - o[1]) * k];
      if (i) path.lineTo(...from);
      else path.moveTo(...from);
      path.quadraticCurveTo(o[0], o[1], o[0] + (n[0] - o[0]) * k, o[1] + (n[1] - o[1]) * k);
    });
    path.closePath();
    s.holes.push(path);
  };
  for (let j = -5; j <= 5; j++) {
    for (let i = -6; i <= 6; i++) {
      const x = i * a + (j & 1 ? a / 2 : 0);
      tri(x, j * h, true);
      tri(x + a / 2, j * h, false);
    }
  }
  return extrude(s, t, 0.014, 12);
}
function spider(t: number): T.BufferGeometry {
  const s = new T.Shape();
  circle(s, R);
  s.holes.push(...boltHoles());
  const ro = 1.62;
  const ri = 0.8;
  const w = 0.085;
  const N = 28;
  for (let k = 0; k < 3; k++) {
    const a0 = (Math.PI * 2 * k) / 3 + Math.PI / 2;
    const a1 = a0 + (Math.PI * 2) / 3;
    const p = new T.Path();
    const o0 = a0 + Math.asin(w / ro);
    const o1 = a1 - Math.asin(w / ro);
    const i0 = a0 + Math.asin(w / ri);
    const i1 = a1 - Math.asin(w / ri);
    for (let j = 0; j <= N; j++) {
      const q = o1 + ((o0 - o1) * j) / N;
      if (j) p.lineTo(Math.cos(q) * ro, Math.sin(q) * ro);
      else p.moveTo(Math.cos(q) * ro, Math.sin(q) * ro);
    }
    for (let j = 0; j <= N; j++) {
      const q = i0 + ((i1 - i0) * j) / N;
      p.lineTo(Math.cos(q) * ri, Math.sin(q) * ri);
    }
    p.closePath();
    s.holes.push(p);
  }
  s.holes.push(hole(0, 0, 0.64));
  return extrude(s, t, 0.016);
}
function screwHead(): T.BufferGeometry {
  const s = new T.Shape();
  circle(s, 0.1);
  const hex = new T.Path();
  for (let k = 0; k < 6; k++) {
    const q = (-k * Math.PI) / 3;
    if (k) hex.lineTo(Math.cos(q) * 0.052, Math.sin(q) * 0.052);
    else hex.moveTo(Math.cos(q) * 0.052, Math.sin(q) * 0.052);
  }
  hex.closePath();
  s.holes.push(hex);
  const g = extrude(s, 0.11, 0.012, 14);
  g.translate(0, 0, -0.11);
  return g;
}
function rod(r: number, seg: number): T.BufferGeometry {
  const g = new T.CylinderGeometry(r, r, 1, seg);
  g.rotateX(Math.PI / 2);
  g.translate(0, 0, 0.5);
  return g;
}

// ---- cut faces: the same hatching as the figures ------------------------------------------
type HatchKind = 'diag' | 'cross' | 'dash' | 'dots' | 'sparse';
function hatch(bg: string, ink: string, kind: HatchKind, lw: number): T.CanvasTexture {
  const n = 128;
  const c = document.createElement('canvas');
  c.width = c.height = n;
  const g = c.getContext('2d')!;
  g.fillStyle = bg;
  g.fillRect(0, 0, n, n);
  g.strokeStyle = g.fillStyle = ink;
  g.lineWidth = lw;
  const line = (a: number, b: number, x: number, y: number): void => { g.beginPath(); g.moveTo(a, b); g.lineTo(x, y); g.stroke(); };
  const dot = (x: number, y: number, r: number): void => { g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); };
  if (kind === 'diag' || kind === 'cross') for (let i = -1; i <= 2; i++) line((i * n) / 2 - 8, n + 8, (i * n) / 2 + n + 8, -8);
  if (kind === 'cross') for (let i = -1; i <= 2; i++) line((i * n) / 2 - 8, -8, (i * n) / 2 + n + 8, n + 8);
  if (kind === 'dash') { line(0, 32, 70, 32); line(64, 96, 128, 96); line(0, 96, 6, 96); }
  if (kind === 'dots') for (const [x, y] of [[32, 32], [96, 32], [32, 96], [96, 96]] as const) dot(x, y, 9);
  if (kind === 'sparse') { dot(32, 32, 8); dot(96, 96, 8); }
  const t = new T.CanvasTexture(c);
  t.anisotropy = 8;
  t.colorSpace = T.SRGBColorSpace;
  t.wrapS = t.wrapT = T.RepeatWrapping;
  t.repeat.set(44, 22);
  return t;
}

// ---- scene --------------------------------------------------------------------------------
type SolidId = 'face' | 'iso' | 'back' | 'one' | 'two' | 'spider' | 'target' | 'head' | 'shank' | 'pins';
interface Solid { group: T.Group; main: T.Mesh; stencil: T.Mesh[]; cap: T.Mesh }
const partOf = (id: SolidId): PartId => (id === 'head' || id === 'shank' || id === 'pins' ? 'bolts' : id);
const NOMINAL: Partial<Record<SolidId, number>> = { face: 0.136, iso: 0.346, back: 0.136, one: 1, two: 1 };
const PH: [number, number] = [-0.5, 1.35];
const HOME = { th: -0.82, ph: 0.34 };
const smooth = (x: number): number => x * x * (3 - 2 * x);
const clampDepth = (c: number): number => Math.min(DEPTH_MAX, Math.max(DEPTH_MIN, c * CM));

function webglAvailable(): boolean {
  try {
    const g = document.createElement('canvas').getContext('webgl2');
    g?.getExtension('WEBGL_lose_context')?.loseContext();
    return !!g;
  } catch {
    return false;
  }
}

export interface OpenOptions {
  layers: Slab[];
  text: Record<PartId, PartText>;
  skin: Skin;
  /** parts that carry a label (all of them when undefined) */
  labels?: PartId[];
  onpick(id: PartId | null): void;
  onlost(): void;
}

/** Start the drawing in `canvas`. Returns null when WebGL 2 is not available or fails to start. */
export function open(canvas: HTMLCanvasElement, o: OpenOptions): View3D | null {
  const paper = canvas.getContext('2d');
  if (!paper || !webglAvailable()) return null;
  const g = paper;
  let gl: T.WebGLRenderer;
  const buffer = document.createElement('canvas');
  try {
    gl = new T.WebGLRenderer({ canvas: buffer, antialias: true, alpha: true, stencil: true });
  } catch (e) {
    console.warn('WebGL unavailable', e);
    return null;
  }
  gl.setPixelRatio(1);
  gl.setClearColor(0, 0);
  gl.localClippingEnabled = true;
  gl.toneMapping = T.NoToneMapping;
  gl.shadowMap.enabled = true;
  gl.shadowMap.type = T.PCFShadowMap;

  const scene = new T.Scene();
  const cam = new T.PerspectiveCamera(9, 1, 0.1, 200);
  const plane = new T.Plane(new T.Vector3(0, 0, -1), 9);
  const clip = { clippingPlanes: [plane], clipShadows: true };
  const group = new T.Group();
  group.rotation.y = Math.PI / 2; // the beam runs along x
  scene.add(group);

  // materials: flat tints and a drawn outline, like a technical illustration
  const flat = (color: number, opacity = 1): T.MeshLambertMaterial =>
    new T.MeshLambertMaterial({ color, transparent: opacity < 1, opacity, polygonOffset: true, polygonOffsetFactor: 1.5, polygonOffsetUnits: 2, ...clip });
  const PLATE = flat(0xf7f8f9);
  const RIBS = flat(0xe6eaee);
  const FRAME = flat(0xb9c0c8);
  const SCREW = flat(0xffffff);
  const TARGET = flat(0x0b4f8a, 0.82);
  const TINT: Record<Mat, T.MeshLambertMaterial> = {
    aluminum: PLATE, polyethylene: flat(0xcfe0ee), water: flat(0x8fb8d8, 0.8), hydrogen: flat(0xe7eef4, 0.75), methane: flat(0xdfe3d8, 0.8),
  };
  const capMat = (tex: T.Texture): T.MeshBasicMaterial =>
    new T.MeshBasicMaterial({ map: tex, stencilWrite: true, stencilRef: 0, stencilFunc: T.NotEqualStencilFunc, stencilFail: T.ReplaceStencilOp, stencilZFail: T.ReplaceStencilOp, stencilZPass: T.ReplaceStencilOp });
  const INK = '#14161a';
  const CAP: Record<Mat, T.MeshBasicMaterial> = {
    aluminum: capMat(hatch('#ffffff', INK, 'diag', 5)),
    polyethylene: capMat(hatch('#e3edf6', INK, 'cross', 4)),
    water: capMat(hatch('#d3e5f3', INK, 'dash', 5)),
    methane: capMat(hatch('#eef0ea', INK, 'dots', 4)),
    hydrogen: capMat(hatch('#f4f8fb', INK, 'sparse', 4)),
  };
  const CAP_FRAME = capMat(hatch('#dfe3e7', INK, 'diag', 9));
  const CAP_TARGET = capMat(hatch('#0b4f8a', '#ffffff', 'dash', 6));

  // outline: the back faces pushed out by a constant number of pixels
  const res = { value: new T.Vector3(1, 1, 1.6) };
  const hull = new T.MeshBasicMaterial({ color: 0x14161a, side: T.BackSide, clippingPlanes: [plane] });
  hull.onBeforeCompile = (s) => {
    s.uniforms.uRes = res;
    s.vertexShader = `uniform vec3 uRes;\n${s.vertexShader.replace(
      '#include <project_vertex>',
      '#include <project_vertex>\nvec4 cn=projectionMatrix*vec4(normalize(normalMatrix*normal),0.);if(abs(normal.z)>.9)gl_Position=vec4(2.,2.,2.,1.);else gl_Position.xy+=normalize(cn.xy+1e-6)*uRes.z*2./uRes.xy*gl_Position.w;',
    )}`;
  };
  const edge = new T.LineBasicMaterial({ color: 0x14161a, clippingPlanes: [plane] });
  const stencil = (side: T.Side, op: T.StencilOp): T.MeshBasicMaterial =>
    new T.MeshBasicMaterial({ side, colorWrite: false, depthWrite: false, depthTest: false, stencilWrite: true, stencilFunc: T.AlwaysStencilFunc, stencilFail: op, stencilZFail: op, stencilZPass: op, clippingPlanes: [plane] });
  const stencilBack = stencil(T.BackSide, T.IncrementWrapStencilOp);
  const stencilFront = stencil(T.FrontSide, T.DecrementWrapStencilOp);
  const capGeo = new T.PlaneGeometry(26, 13);

  const solids = {} as Record<SolidId, Solid>;
  function solid(id: SolidId, geo: T.BufferGeometry, mat: T.Material, cap: T.Material, order: number, at?: [number, number][]): void {
    const grp = new T.Group();
    const mesh = (m: T.Material): T.Mesh => {
      if (!at) return new T.Mesh(geo, m);
      const inst = new T.InstancedMesh(geo, m, at.length);
      at.forEach((p, i) => inst.setMatrixAt(i, new T.Matrix4().makeTranslation(p[0], p[1], 0)));
      return inst;
    };
    const main = mesh(mat);
    main.castShadow = !mat.transparent;
    main.receiveShadow = true;
    main.userData.id = id;
    const back = mesh(stencilBack);
    const front = mesh(stencilFront);
    back.renderOrder = front.renderOrder = order;
    const src = new T.EdgesGeometry(geo, 34).getAttribute('position');
    const e: number[] = [];
    for (const [dx, dy] of at ?? [[0, 0]]) {
      for (let i = 0; i < src.count; i += 2) {
        const v = [src.getX(i), src.getY(i), src.getZ(i), src.getX(i + 1), src.getY(i + 1), src.getZ(i + 1)] as const;
        if (!at && Math.hypot(v[0] - v[3], v[1] - v[4], v[2] - v[5]) >= 0.4) continue;
        e.push(v[0] + dx!, v[1] + dy!, v[2], v[3] + dx!, v[4] + dy!, v[5]);
      }
    }
    const eg = new T.BufferGeometry();
    eg.setAttribute('position', new T.Float32BufferAttribute(e, 3));
    grp.add(main, back, front, mesh(hull), new T.LineSegments(eg, edge));
    group.add(grp);
    const face = new T.Mesh(capGeo, cap);
    face.renderOrder = order + 0.5;
    face.onAfterRender = (r) => r.clearStencil();
    scene.add(face);
    solids[id] = { group: grp, main, stencil: [back, front], cap: face };
  }
  const screws: [number, number][] = [];
  const pins: [number, number][] = [];
  for (let i = 0; i < 24; i++) (i % 8 === 2 ? pins : screws).push(boltAt(i));
  solid('face', plate(0.136, 0.026), PLATE, CAP.aluminum, 1);
  solid('iso', isogrid(0.346), RIBS, CAP.aluminum, 2);
  solid('back', plate(0.136), PLATE, CAP.aluminum, 3);
  solid('one', plate(1), PLATE, CAP.aluminum, 4);
  solid('two', plate(1), PLATE, CAP.aluminum, 5);
  solid('spider', spider(0.12), FRAME, CAP_FRAME, 6);
  solid('target', plate(0.09, 0.008, 0.63, false), TARGET, CAP_TARGET, 7);
  solid('head', screwHead(), SCREW, CAP_FRAME, 8, screws);
  solid('shank', rod(0.055, 16), SCREW, CAP_FRAME, 9, screws);
  solid('pins', rod(0.056, 20), SCREW, CAP_FRAME, 10, pins);

  const floorMat = new T.ShadowMaterial({ opacity: 0.13 });
  const floor = new T.Mesh(new T.PlaneGeometry(60, 60), floorMat);
  floor.rotation.x = -Math.PI / 2;
  floor.position.y = -2.28;
  floor.receiveShadow = true;
  scene.add(floor);
  const sun = new T.DirectionalLight(0xffffff, 1.5);
  sun.position.set(-7, 8, 6);
  sun.castShadow = true;
  sun.shadow.mapSize.setScalar(lite ? 1024 : 2048);
  const sc = sun.shadow.camera;
  sc.left = sc.bottom = -7;
  sc.right = sc.top = 7;
  sc.near = 1;
  sc.far = 26;
  sun.shadow.radius = 5;
  sun.shadow.bias = -0.0006;
  sun.shadow.normalBias = 0.02;
  scene.add(sun, new T.HemisphereLight(0xffffff, 0xd6dde4, 2.5));

  // ---- state
  let layers = o.layers;
  let text = o.text;
  let skin = o.skin;
  let picked: PartId | null = null;
  const hidden = new Set<PartId>();
  const depthOf = (i: number): number => (layers[i] ? layers[i]!.thickness : 0);
  const now: Pose = { explode: calm.matches ? 1 : 0.2, section: 0, t1: depthOf(0), t2: depthOf(1), zoom: 1, ...HOME };
  const goal: Pose = { ...now, explode: 1 };
  let ease = 0.06;
  let onScreen = false;
  let dirty = true;
  let frame = 0;
  let lost = false;
  let labels: Placed[] = [];
  setTimeout(() => { ease = 0.13; }, 1600);

  const has1 = (): boolean => now.t1 >= 0.25;
  const has2 = (): boolean => layers.length > 1 && now.t2 >= 0.25;
  const alu = (): boolean => layers[0]!.material === 'aluminum';
  function exists(id: PartId): boolean {
    if (id === 'spider' || id === 'target') return true;
    if (id === 'bolts') return has1() || has2();
    if (id === 'two') return has2();
    return has1() && (alu() ? id !== 'one' : id === 'one');
  }

  /** Where everything sits along the beam: [start, depth] for each part. */
  function layout() {
    const e = smooth(now.explode);
    const gap = 0.98 * e;
    const z: Partial<Record<SolidId, [number, number]>> = {};
    let x = 0;
    const put = (id: SolidId, d: number, space: number): void => { z[id] = [x, d]; x += d + space; };
    let stack = 0;
    if (has1()) {
      const d = clampDepth(cm(layers[0]!.material, now.t1));
      stack += d;
      if (alu()) { put('face', d * 0.22, gap * 1.45); put('iso', d * 0.56, gap * 1.1); put('back', d * 0.22, gap); }
      else put('one', d, gap);
    }
    if (has2()) {
      const d = clampDepth(cm(layers[1]!.material, now.t2));
      stack += d;
      put('two', d, gap);
    }
    x += 0.62;
    put('spider', 0.12, 0);
    z.target = [z.spider![0] + 0.015, 0.09];
    const front = -0.95 * e;
    return { z, front: front - 0.11, stack, end: x, mid: (front * 0.8 + x) / 2, len: x - front, e };
  }

  const probe = new T.Vector3();
  const project = (p: [number, number, number], W: number, H: number): [number, number] => {
    probe.set(...p).project(cam);
    return [(probe.x * 0.5 + 0.5) * W, (-probe.y * 0.5 + 0.5) * H];
  };

  function draw(): void {
    const px = devicePixelRatio || 1; // thin rims need 1.5x even on a 1x screen
    const dpr = px < 1.5 ? 1.5 : Math.min(px, lite ? 1.5 : 2);
    const cw = canvas.clientWidth || 10;
    const ch = canvas.clientHeight || 10;
    const W = Math.max(2, Math.round(cw * dpr));
    const H = Math.max(2, Math.round(ch * dpr));
    if (canvas.width !== W || canvas.height !== H) { canvas.width = W; canvas.height = H; }
    const L = layout();
    const cut = now.section > 0.004;
    floorMat.opacity = skin.shadow;
    plane.constant = 2.15 * (1 - now.section) + (cut ? 0 : 9);
    res.value.set(W, H, 1.15 * dpr);

    for (const id of Object.keys(solids) as SolidId[]) {
      const s = solids[id];
      const on = exists(partOf(id)) && !hidden.has(partOf(id));
      s.group.visible = on;
      s.cap.visible = on && cut;
      if (!on) continue;
      if (id === 'head') s.group.position.z = L.front + 0.11 - L.mid;
      else if (id === 'shank') { s.group.position.z = L.front + 0.06 - L.mid; s.group.scale.z = L.stack + 0.05; }
      else if (id === 'pins') { s.group.position.z = -0.05 - L.mid - 0.55 * L.e; s.group.scale.z = L.end + 0.1 + 0.85 * L.e; }
      else {
        s.group.position.z = L.z[id]![0] - L.mid;
        const n = NOMINAL[id];
        if (n) s.group.scale.z = L.z[id]![1] / n;
      }
      if (id === 'one' || id === 'two') {
        const m = layers[id === 'one' ? 0 : 1]!.material;
        s.main.material = TINT[m];
        s.main.castShadow = !TINT[m].transparent;
        s.cap.material = CAP[m];
      }
      for (const q of s.stencil) q.visible = cut;
      s.cap.position.set(0, 0, plane.constant);
    }

    const narrow = cw < 640;
    const mid = cw < 1021;
    const fov = (cam.fov * Math.PI) / 180;
    const asp = W / H;
    const { th, ph } = now;
    const wide = L.len * Math.abs(Math.cos(th)) + 4.1 * Math.abs(Math.sin(th));
    const high = 4.3 * Math.cos(ph) + L.len * 0.55 * Math.abs(Math.sin(ph)) * Math.abs(Math.sin(th)) + 0.1 + 2.1 * L.e;
    const pad = narrow ? 1.14 : mid ? 1.18 : 1.1;
    const fit = ((Math.max(high, wide / asp) / (2 * Math.tan(fov / 2))) * pad) / now.zoom + 1.6;
    cam.aspect = asp;
    cam.near = Math.max(0.1, fit - 14);
    cam.far = fit + 30;
    cam.position.set(Math.sin(th) * Math.cos(ph) * fit, Math.sin(ph) * fit, Math.cos(th) * Math.cos(ph) * fit);
    cam.lookAt(0, 0, 0);
    cam.setViewOffset(W, H, 0, -0.04 * H, W, H);
    cam.updateProjectionMatrix();
    cam.updateMatrixWorld();

    if (buffer.width < W || buffer.height < H) gl.setSize(Math.max(W, buffer.width), Math.max(H, buffer.height), false);
    gl.setViewport(0, 0, W, H);
    gl.setScissor(0, 0, W, H);
    gl.setScissorTest(true);
    gl.render(scene, cam);
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.clearRect(0, 0, W, H);
    g.drawImage(buffer, 0, buffer.height - H, W, H, 0, 0, W, H);
    drawLabels(L, W, H, dpr, narrow ? 62 : 30);
  }

  /** Leader-line callouts: anchored on the rim and stacked so that no two collide. */
  function drawLabels(L: ReturnType<typeof layout>, W: number, H: number, dpr: number, lift: number): void {
    labels = [];
    if (now.explode < 0.25) return;
    const fs = 13.5 * dpr;
    const f1 = `600 ${fs}px "Golos Text", system-ui, sans-serif`;
    const f2 = `400 ${fs * 0.86}px "Golos Text", system-ui, sans-serif`;
    const placed: Placed[] = [];
    for (const id of (o.labels ?? (['bolts', 'face', 'iso', 'back', 'one', 'two', 'spider', 'target'] as PartId[]))) {
      if (!exists(id) || hidden.has(id)) continue;
      const z = id === 'bolts' ? L.front + 0.05 : L.z[id]![0] + L.z[id]![1] / 2;
      const r = id === 'target' ? 0.62 : id === 'bolts' ? 1.9 : R;
      const low = id === 'target' || id === 'bolts' || id === 'two';
      let a: [number, number, number] = [z - L.mid, low ? -r : r, 0];
      const q = id === 'target' ? 0 : id === 'two' ? 0.75 : null; // pinned on the side that shows
      if (q !== null) {
        const dir = project([1, 0, 0], W, H)[0] - project([0, 0, 0], W, H)[0] || 1;
        const side = [1, -1].map((s) => [z - L.mid, -r * Math.sin(q), s * r * Math.cos(q)] as [number, number, number]);
        side.sort((m, n) => (project(n, W, H)[0] - project(m, W, H)[0]) * dir);
        a = side[0]!;
        a[2] = Math.min(a[2], plane.constant - 0.04); // on a cut shield, point at the cut face
      }
      const [x, y] = project(a, W, H);
      g.font = f1;
      const w1 = g.measureText(text[id].name).width;
      g.font = f2;
      placed.push({ id, text: text[id], x, y, w: Math.max(w1, g.measureText(text[id].sub).width) + 12 * dpr, low, flip: false, x0: 0, r: 0, box: [0, 0, 0, 0] });
    }
    placed.sort((a, b) => b.x - a.x);
    const topY = Math.min(...placed.filter((p) => !p.low).map((p) => p.y), H * 0.5);
    const botY = Math.max(...placed.filter((p) => p.low).map((p) => p.y), H * 0.72);
    const rows = { up: 0, dn: 0 };
    for (const low of [false, true]) {
      // a symmetrical fan: outer labels low, centre labels high
      const set = placed.filter((p) => p.low === low);
      const done: Placed[] = [];
      set.forEach((p, i) => { p.flip = i >= set.length / 2 ? p.x - p.w > 6 * dpr : p.x + p.w > W - 6 * dpr; });
      for (const p of [...set.filter((q) => q.flip).reverse(), ...set.filter((q) => !q.flip)]) {
        p.x0 = p.flip ? p.x - p.w : p.x;
        const x1 = p.x0 + p.w;
        const clash = (q: Placed): boolean =>
          (q.r === p.r && p.x0 < q.x0 + q.w + 6 * dpr && x1 > q.x0 - 6 * dpr) ||
          (q.r > p.r && q.x > p.x0 - 3 * dpr && q.x < x1 + 3 * dpr) ||
          (q.r < p.r && p.x > q.x0 - 3 * dpr && p.x < q.x0 + q.w + 3 * dpr);
        while (p.r < 7 && done.some(clash)) p.r++;
        done.push(p);
        if (low) rows.dn = Math.max(rows.dn, p.r);
        else rows.up = Math.max(rows.up, p.r);
      }
    }
    const step = 40 * dpr;
    const T0 = Math.max(topY - lift * dpr, 22 * dpr + rows.up * step);
    const B0 = Math.min(botY + 44 * dpr, H - 18 * dpr - rows.dn * step);
    g.save();
    g.globalAlpha = Math.min(1, (now.explode - 0.25) / 0.4);
    g.textBaseline = 'alphabetic';
    g.lineJoin = 'round';
    const put = (s: string, x: number, y: number, color: string): void => {
      g.lineWidth = 4.5 * dpr;
      g.strokeStyle = skin.halo;
      g.strokeText(s, x, y);
      g.fillStyle = color;
      g.fillText(s, x, y);
    };
    for (const p of placed) {
      const y = p.low ? B0 + p.r * step : T0 - p.r * step;
      const color = picked === p.id ? skin.hot : skin.ink;
      g.lineWidth = Math.max(1, dpr);
      g.strokeStyle = g.fillStyle = color;
      g.beginPath();
      g.moveTo(p.x, p.y);
      g.lineTo(p.x, p.low ? y + 12 * dpr : y - 12 * dpr);
      g.stroke();
      g.beginPath();
      g.arc(p.x, p.y, 2.3 * dpr, 0, 7);
      g.fill();
      g.textAlign = p.flip ? 'right' : 'left';
      const x = p.x + (p.flip ? -7 : 7) * dpr;
      g.font = f1;
      put(p.text.name, x, y - 2 * dpr, color);
      g.font = f2;
      put(p.text.sub, x, y + 13 * dpr, skin.mut);
      p.box = [p.x0 / dpr, (y - 16 * dpr) / dpr, p.w / dpr, 34];
    }
    g.restore();
    labels = placed;
  }

  // ---- loop: draws only what has changed, and only on screen
  function tick(): void {
    frame = 0;
    if (lost || !onScreen) return; // a lost context keeps the last good frame
    let moving = false;
    for (const k of Object.keys(goal) as (keyof Pose)[]) {
      const d = goal[k] - now[k];
      if (!d) continue;
      now[k] = calm.matches || Math.abs(d) < 0.0006 ? goal[k] : now[k] + d * ease;
      moving = true;
    }
    if (moving || dirty) {
      dirty = false;
      draw();
    }
    if (moving) kick();
  }
  const kick = (): void => { frame ||= requestAnimationFrame(tick); };
  const redraw = (): void => { dirty = true; kick(); };
  new ResizeObserver(redraw).observe(canvas);
  new IntersectionObserver((es) => { onScreen = es[0]!.isIntersecting; redraw(); }, { rootMargin: '120px' }).observe(canvas);

  let lostTimer = 0;
  buffer.addEventListener('webglcontextlost', (e) => {
    e.preventDefault(); // without this the browser never restores the context
    lost = true;
    lostTimer = window.setTimeout(o.onlost, 1200);
  });
  buffer.addEventListener('webglcontextrestored', () => { lost = false; clearTimeout(lostTimer); redraw(); });

  // ---- pointer, wheel and keyboard
  const set = (p: Partial<Pose>): void => { Object.assign(goal, p); kick(); };
  const turn = (dx: number, dy: number): void => set({ th: goal.th - dx * 0.0075, ph: Math.max(PH[0], Math.min(PH[1], goal.ph + dy * 0.006)) });
  const zoom = (k: number): void => set({ zoom: Math.max(0.55, Math.min(4.5, goal.zoom * k)) });
  const home = (): void => set({ ...HOME, zoom: 1 });
  const fingers = new Map<number, [number, number]>();
  let pinch = 0;
  let moved = 0;
  canvas.addEventListener('pointerdown', (e) => {
    fingers.set(e.pointerId, [e.clientX, e.clientY]);
    moved = 0;
    try { canvas.setPointerCapture(e.pointerId); } catch { /* the pointer is already gone */ }
  });
  canvas.addEventListener('pointermove', (e) => {
    const p = fingers.get(e.pointerId);
    if (!p) return;
    const dx = e.clientX - p[0];
    const dy = e.clientY - p[1];
    moved += Math.abs(dx) + Math.abs(dy);
    fingers.set(e.pointerId, [e.clientX, e.clientY]);
    if (fingers.size === 2) {
      const [a, b] = [...fingers.values()] as [[number, number], [number, number]];
      const d = Math.hypot(a[0] - b[0], a[1] - b[1]);
      if (pinch) zoom(d / pinch);
      pinch = d;
    } else turn(dx, dy);
  });
  const up = (e: PointerEvent): void => {
    if (fingers.delete(e.pointerId) && moved < 5 && e.type === 'pointerup') pick(e);
    pinch = 0;
  };
  canvas.addEventListener('pointerup', up);
  canvas.addEventListener('pointercancel', up);
  // the wheel scrolls the page unless the drawing has the focus (or the gesture is a pinch)
  canvas.addEventListener('wheel', (e) => {
    if (document.activeElement !== canvas && !e.ctrlKey) return;
    e.preventDefault();
    zoom(Math.exp(-e.deltaY * 0.0014));
  }, { passive: false });
  canvas.addEventListener('keydown', (e) => {
    const k = ({ ArrowLeft: [-26, 0], ArrowRight: [26, 0], ArrowUp: [0, 18], ArrowDown: [0, -18] } as Record<string, [number, number]>)[e.key];
    if (k) turn(...k);
    else if (e.key === '+' || e.key === '=') zoom(1.18);
    else if (e.key === '-') zoom(0.85);
    else if (e.key === '0') home();
    else return;
    e.preventDefault();
  });

  const ray = new T.Raycaster();
  function pick(e: PointerEvent): void {
    if (lost) return;
    const b = canvas.getBoundingClientRect();
    const x = e.clientX - b.left;
    const y = e.clientY - b.top;
    let id = labels.find((l) => x >= l.box[0] && x <= l.box[0] + l.box[2] && y >= l.box[1] && y <= l.box[1] + l.box[3])?.id ?? null;
    if (!id) {
      ray.setFromCamera(new T.Vector2((x / b.width) * 2 - 1, 1 - (y / b.height) * 2), cam);
      const hit = ray
        .intersectObjects(Object.values(solids).filter((s) => s.group.visible).map((s) => s.main), false)
        .find((h) => h.point.z <= plane.constant);
      if (hit) id = partOf(hit.object.userData.id as SolidId);
    }
    o.onpick(id && id !== picked ? id : null);
  }

  return {
    set,
    home,
    configure(l, tx) {
      const second = l.length > layers.length;
      layers = l;
      text = tx;
      if (second) now.t2 = l[1]!.thickness; // a new layer appears at its size, it does not grow from the last one
      Object.assign(goal, { t1: depthOf(0), t2: layers[1] ? depthOf(1) : goal.t2 });
      redraw();
    },
    show(id, on) {
      if (on) hidden.delete(id);
      else hidden.add(id);
      redraw();
    },
    select(id) { picked = id; redraw(); },
    skin(s) { skin = s; redraw(); },
  };
}
