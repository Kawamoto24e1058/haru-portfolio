/**
 * 映写室（PC のみ、three.js）。
 *   左の壁の棚：フィルム缶58本（作った日の順。非公開は暗い缶）
 *   机：代表作の缶3本と、空のリール（次回作）
 *   窓ぎわ：映写機。缶をドラッグして映写機に掛けると、光が点いて窓の向こうのスクリーンへ進む
 * 形はすべて単純な立体で組む。あとで Blender などで作ったモデル（glTF）に差し替えられるよう、部品ごとに関数を分けている。
 */
import * as THREE from 'three';

export interface BoothFilm { slug: string; no: string; title: string; tagline: string }
export interface ShelfCan { kind: string }
export interface BoothOpts {
  canvas: HTMLCanvasElement;
  films: BoothFilm[];
  shelf: ShelfCan[];
  /** 掛け終わって、スクリーンへ進むとき */
  onPlay(slug: string): void;
  onNext(): void;
  /** 棚の缶に触れたとき（i が -1 なら離れた）。click は押したとき */
  onShelf(i: number, x: number, y: number, click: boolean): void;
  onHint(text: string | null): void;
}

const TABLE_Y = 0.78;
const PROJ = new THREE.Vector3(1.2, 0, -0.55);
const WIN = new THREE.Vector3(1.2, 1.42, -1.6);
const CAM_HOME = new THREE.Vector3(0.1, 1.68, 3.35);
const LOOK_HOME = new THREE.Vector3(0.05, 0.98, -0.2);

const easeInOut = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2);

function canvasTex(w: number, h: number, draw: (x: CanvasRenderingContext2D) => void) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  draw(c.getContext('2d')!);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

/** 缶のふたのラベル（番号・題名・ひとこと） */
function labelTex(f: BoothFilm) {
  return canvasTex(512, 512, (x) => {
    x.fillStyle = '#8f8a80'; x.fillRect(0, 0, 512, 512);
    x.beginPath(); x.arc(256, 256, 250, 0, Math.PI * 2); x.fillStyle = '#a7a196'; x.fill();
    x.beginPath(); x.arc(256, 256, 196, 0, Math.PI * 2); x.fillStyle = '#ECE4D4'; x.fill();
    x.textAlign = 'center'; x.textBaseline = 'middle';
    x.fillStyle = '#7E1F25'; x.font = '700 40px ZKGN, sans-serif'; x.fillText(f.no, 256, 150);
    x.fillStyle = '#1C1714';
    let size = 78; x.font = `700 ${size}px ZKGN, sans-serif`;
    while (x.measureText(f.title).width > 350 && size > 30) { size -= 2; x.font = `700 ${size}px ZKGN, sans-serif`; }
    x.fillText(f.title, 256, 240);
    let s2 = 28; x.font = `400 ${s2}px ZKGN, sans-serif`;
    while (x.measureText(f.tagline).width > 300 && s2 > 14) { s2 -= 1; x.font = `400 ${s2}px ZKGN, sans-serif`; }
    x.fillStyle = '#4A4038'; x.fillText(f.tagline, 256, 312);
    x.strokeStyle = 'rgba(28,23,20,.25)'; x.lineWidth = 2;
    x.beginPath(); x.moveTo(150, 280); x.lineTo(362, 280); x.stroke();
  });
}

/** リール（3つの窓が抜けた円盤） */
function reelTex(label?: string) {
  return canvasTex(512, 512, (x) => {
    x.clearRect(0, 0, 512, 512);
    x.beginPath(); x.arc(256, 256, 252, 0, Math.PI * 2); x.fillStyle = '#C9C2B4'; x.fill();
    x.globalCompositeOperation = 'destination-out';
    for (let k = 0; k < 3; k++) {
      const a = (k / 3) * Math.PI * 2 - Math.PI / 2;
      x.beginPath(); x.arc(256 + Math.cos(a) * 140, 256 + Math.sin(a) * 140, 78, 0, Math.PI * 2); x.fill();
    }
    x.beginPath(); x.arc(256, 256, 22, 0, Math.PI * 2); x.fill();
    x.globalCompositeOperation = 'source-over';
    x.strokeStyle = 'rgba(0,0,0,.25)'; x.lineWidth = 6;
    x.beginPath(); x.arc(256, 256, 246, 0, Math.PI * 2); x.stroke();
    if (label) {
      x.fillStyle = '#ECE4D4'; x.fillRect(176, 300, 160, 64);
      x.fillStyle = '#7E1F25'; x.font = '700 34px ZKGN, sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle';
      x.fillText(label, 256, 333);
    }
  });
}

/** 窓の向こうの場内（暗い客席と、白く光るスクリーン） */
function theaterTex() {
  return canvasTex(512, 320, (x) => {
    const g = x.createLinearGradient(0, 0, 0, 320); g.addColorStop(0, '#1a1410'); g.addColorStop(1, '#070504');
    x.fillStyle = g; x.fillRect(0, 0, 512, 320);
    x.fillStyle = '#F1E7D2'; x.fillRect(96, 40, 320, 168);
    x.fillStyle = '#5c1418'; x.fillRect(70, 30, 26, 200); x.fillRect(416, 30, 26, 200);
    x.fillStyle = '#050403';
    for (let r = 0; r < 3; r++) for (let i = 0; i < 18; i++) {
      x.beginPath(); x.ellipse(i * 30 + (r % 2) * 15, 258 + r * 26, 11, 14, 0, Math.PI, 0); x.fill();
      x.fillRect(i * 30 + (r % 2) * 15 - 11, 258 + r * 26, 22, 30);
    }
  });
}

export async function createBooth(o: BoothOpts) {
  await document.fonts?.load('700 40px ZKGN').catch(() => undefined);
  const { canvas } = o;
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 1.75));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.5;
  renderer.outputColorSpace = THREE.SRGBColorSpace;

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x0b0908);
  scene.fog = new THREE.Fog(0x0b0908, 5.5, 11);
  const camera = new THREE.PerspectiveCamera(46, 1, 0.05, 30);
  camera.position.copy(CAM_HOME);
  const look = LOOK_HOME.clone();
  camera.lookAt(look);

  // ---------- 材質 ----------
  const M = {
    wall: new THREE.MeshStandardMaterial({ color: 0x3b2f27, roughness: 0.95 }),
    floor: new THREE.MeshStandardMaterial({ color: 0x17120f, roughness: 0.85 }),
    wood: new THREE.MeshStandardMaterial({ color: 0x3d2c20, roughness: 0.62 }),
    dark: new THREE.MeshStandardMaterial({ color: 0x3a3d33, roughness: 0.45, metalness: 0.6 }),
    tin: new THREE.MeshStandardMaterial({ color: 0xb2ada3, roughness: 0.36, metalness: 0.75 }),
    brass: new THREE.MeshStandardMaterial({ color: 0x8a6a3a, roughness: 0.4, metalness: 0.8 }),
  };
  const box = (w: number, h: number, d: number, m: THREE.Material, x: number, y: number, z: number) => {
    const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m);
    b.position.set(x, y, z); b.castShadow = true; b.receiveShadow = true;
    scene.add(b);
    return b;
  };

  // ---------- 部屋 ----------
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(6, 8), M.floor);
  floor.rotation.x = -Math.PI / 2; floor.position.set(0, 0, 1.4); floor.receiveShadow = true; scene.add(floor);
  const wallL = new THREE.Mesh(new THREE.PlaneGeometry(8, 2.9), M.wall);
  wallL.rotation.y = Math.PI / 2; wallL.position.set(-2.62, 1.45, 1.4); wallL.receiveShadow = true; scene.add(wallL);
  const wallR = wallL.clone(); wallR.rotation.y = -Math.PI / 2; wallR.position.x = 2.62; scene.add(wallR);
  const ceil = new THREE.Mesh(new THREE.PlaneGeometry(6, 8), M.wall);
  ceil.rotation.x = Math.PI / 2; ceil.position.set(0, 2.9, 1.4); scene.add(ceil);
  // 前の壁と、場内をのぞく窓
  const shape = new THREE.Shape();
  shape.moveTo(-2.62, 0); shape.lineTo(2.62, 0); shape.lineTo(2.62, 2.9); shape.lineTo(-2.62, 2.9); shape.closePath();
  const hole = new THREE.Path();
  hole.moveTo(WIN.x - 0.42, WIN.y - 0.26); hole.lineTo(WIN.x + 0.42, WIN.y - 0.26); hole.lineTo(WIN.x + 0.42, WIN.y + 0.26); hole.lineTo(WIN.x - 0.42, WIN.y + 0.26); hole.closePath();
  shape.holes.push(hole);
  const front = new THREE.Mesh(new THREE.ShapeGeometry(shape), M.wall);
  front.position.z = WIN.z; front.receiveShadow = true; scene.add(front);
  box(0.9, 0.04, 0.12, M.wood, WIN.x, WIN.y - 0.28, WIN.z + 0.04);
  const winMat = new THREE.MeshBasicMaterial({ map: theaterTex(), toneMapped: false });
  winMat.color.setScalar(0.35);
  const win = new THREE.Mesh(new THREE.PlaneGeometry(0.84, 0.52), winMat);
  win.position.set(WIN.x, WIN.y, WIN.z - 0.02); scene.add(win);
  // 壁の掲示：小さな紙（場内の上映予定）
  const note = new THREE.Mesh(new THREE.PlaneGeometry(0.34, 0.46), new THREE.MeshStandardMaterial({ color: 0xd8cfbd, roughness: 0.9 }));
  note.position.set(-0.6, 1.62, WIN.z + 0.01); scene.add(note);

  // ---------- 光 ----------
  scene.add(new THREE.HemisphereLight(0x6a5240, 0x120c08, 1.1));
  const pend = new THREE.SpotLight(0xffd29a, 38, 0, 0.9, 0.55, 2);
  pend.position.set(-0.35, 2.55, 1.05); pend.target.position.set(-0.3, TABLE_Y, 0.95);
  pend.castShadow = true; pend.shadow.mapSize.set(1024, 1024); pend.shadow.bias = -0.0004;
  scene.add(pend, pend.target);
  const shelfLight = new THREE.PointLight(0xffc489, 5, 0, 2);
  shelfLight.position.set(-1.5, 2.3, 0.3); scene.add(shelfLight);
  // 映写機を浮かび上がらせる、窓ぎわの小さな作業灯
  const workLight = new THREE.PointLight(0xffb870, 4, 0, 2);
  workLight.position.set(0.55, 2.0, 0.1); scene.add(workLight);
  // ペンダントの笠と電球
  const shade = new THREE.Mesh(new THREE.ConeGeometry(0.2, 0.16, 32, 1, true), new THREE.MeshStandardMaterial({ color: 0x2b2a26, metalness: 0.6, roughness: 0.4, side: THREE.DoubleSide }));
  shade.position.set(-0.35, 2.6, 1.05); scene.add(shade);
  const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.035, 16, 12), new THREE.MeshBasicMaterial({ color: 0xffe2b0 }));
  bulb.position.set(-0.35, 2.55, 1.05); scene.add(bulb);
  const cord = new THREE.Mesh(new THREE.CylinderGeometry(0.005, 0.005, 0.25), M.dark);
  cord.position.set(-0.35, 2.78, 1.05); scene.add(cord);

  // ---------- 机 ----------
  box(2.5, 0.05, 1.05, M.wood, -0.35, TABLE_Y - 0.025, 0.95);
  for (const [lx, lz] of [[-1.5, 0.5], [0.8, 0.5], [-1.5, 1.4], [0.8, 1.4]]) box(0.05, TABLE_Y - 0.05, 0.05, M.wood, lx, (TABLE_Y - 0.05) / 2, lz);

  // ---------- 代表作の缶（机の上） ----------
  const canGeo = new THREE.CylinderGeometry(0.19, 0.19, 0.055, 64);
  const cans = o.films.map((f, i) => {
    const lab = new THREE.MeshStandardMaterial({ map: labelTex(f), roughness: 0.55, metalness: 0.15 });
    lab.map!.center.set(0.5, 0.5); lab.map!.rotation = Math.PI / 2;
    const m: THREE.Mesh = new THREE.Mesh(canGeo, [M.tin, lab, M.tin]);
    const home = new THREE.Vector3(-1.05 + i * 0.47, TABLE_Y + 0.0275, 0.95 + (i % 2) * 0.06);
    m.position.copy(home); m.rotation.y = (i - 1) * 0.12;
    m.castShadow = true; m.receiveShadow = true;
    m.userData = { slug: f.slug, title: f.title, home };
    scene.add(m);
    return m;
  });

  // ---------- 空のリール（次回作） ----------
  const reelMat = (label?: string) => new THREE.MeshStandardMaterial({ map: reelTex(label), alphaTest: 0.5, side: THREE.DoubleSide, metalness: 0.7, roughness: 0.35 });
  const empty = new THREE.Mesh(new THREE.CircleGeometry(0.17, 48), reelMat('次回作'));
  empty.rotation.x = -Math.PI / 2; empty.rotation.z = 0.4;
  empty.position.set(0.48, TABLE_Y + 0.004, 1.05); empty.castShadow = true; empty.receiveShadow = true;
  empty.userData = { next: true };
  scene.add(empty);

  // ---------- 映写機 ----------
  const proj = new THREE.Group();
  proj.position.copy(PROJ);
  proj.scale.setScalar(1.15);
  scene.add(proj);
  const pbox = (w: number, h: number, d: number, m: THREE.Material, x: number, y: number, z: number) => {
    const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m);
    b.position.set(x, y, z); b.castShadow = true; b.receiveShadow = true; b.userData = { proj: true };
    proj.add(b);
    return b;
  };
  pbox(0.5, 0.95, 0.55, M.dark, 0, 0.475, 0);
  const body = pbox(0.34, 0.34, 0.62, M.dark, 0, 1.13, 0);
  pbox(0.16, 0.16, 0.24, M.dark, 0, 1.39, 0.12);
  const lens = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.075, 0.2, 32), M.brass);
  lens.rotation.x = Math.PI / 2; lens.position.set(0, 1.16, -0.4); lens.userData = { proj: true };
  proj.add(lens);
  pbox(0.02, 0.36, 0.02, M.dark, -0.05, 1.42, 0.2);
  pbox(0.02, 0.36, 0.02, M.dark, -0.05, 1.42, -0.22);
  const reels = [0.2, -0.22].map((z) => {
    const r = new THREE.Mesh(new THREE.CircleGeometry(0.19, 48), reelMat());
    r.rotation.y = -Math.PI / 2; r.position.set(-0.07, 1.62, z); r.castShadow = true; r.userData = { proj: true };
    proj.add(r);
    return r;
  });
  // 掛けたフィルム（巻いた帯）。最初は見えない
  const wound = new THREE.Mesh(new THREE.RingGeometry(0.05, 0.15, 48), new THREE.MeshStandardMaterial({ color: 0x2a1d14, roughness: 0.6, side: THREE.DoubleSide }));
  wound.rotation.y = -Math.PI / 2; wound.position.set(-0.075, 1.62, 0.2); wound.visible = false;
  proj.add(wound);

  // 映写の光（レンズから窓へ）と、その中のほこり
  const lensW = proj.localToWorld(new THREE.Vector3(0, 1.16, -0.5));
  const target = new THREE.Vector3(WIN.x, WIN.y, WIN.z - 0.05);
  const dir = target.clone().sub(lensW);
  const len = dir.length();
  const beamMat = new THREE.MeshBasicMaterial({ color: 0xffe9c8, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, toneMapped: false });
  const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.05, len, 32, 1, true), beamMat);
  beam.position.copy(lensW.clone().add(target).multiplyScalar(0.5));
  beam.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.clone().normalize());
  scene.add(beam);
  const dustN = 260;
  const dustPos = new Float32Array(dustN * 3);
  const dustSeed = Array.from({ length: dustN }, () => [Math.random(), Math.random() * Math.PI * 2, Math.sqrt(Math.random())]);
  const dust = new THREE.Points(new THREE.BufferGeometry(), new THREE.PointsMaterial({ color: 0xfff0d8, size: 0.008, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false }));
  dust.geometry.setAttribute('position', new THREE.BufferAttribute(dustPos, 3));
  scene.add(dust);
  const projLight = new THREE.SpotLight(0xfff0d8, 0, 0, 0.25, 0.5, 2);
  projLight.position.copy(lensW); projLight.target.position.copy(target);
  scene.add(projLight, projLight.target);

  // ---------- 棚と、58本の缶 ----------
  const SX = -2.44;
  const BOARDS = [0.42, 0.84, 1.26, 1.68, 2.1];
  for (const y of BOARDS) box(0.34, 0.035, 3.0, M.wood, SX, y, 0.2);
  box(0.34, 1.75, 0.04, M.wood, SX, 1.26, -1.3);
  box(0.34, 1.75, 0.04, M.wood, SX, 1.26, 1.7);
  const PER = 15;
  const small = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.085, 0.085, 0.032, 40), new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.38, metalness: 0.75 }), o.shelf.length);
  small.castShadow = true; small.receiveShadow = true;
  const baseCol = o.shelf.map((c) => new THREE.Color(c.kind === 'public' ? 0xb8b2a6 : 0x5f5a53));
  const hiCol = new THREE.Color(0xffcf86);
  const dummy = new THREE.Object3D();
  o.shelf.forEach((_, i) => {
    const row = Math.floor(i / PER), col = i % PER;
    dummy.position.set(SX + 0.03, BOARDS[3 - row] + 0.018 + 0.085, -1.15 + col * 0.19);
    dummy.rotation.set(0, 0, Math.PI / 2 + (Math.sin(i * 12.9) * 0.06));
    dummy.updateMatrix();
    small.setMatrixAt(i, dummy.matrix);
    small.setColorAt(i, baseCol[i]);
  });
  scene.add(small);

  // ---------- 操作 ----------
  const ray = new THREE.Raycaster();
  const ndc = new THREE.Vector2(9, 9);
  const mouse = { x: 0, y: 0, cx: 0, cy: 0 };
  const dragPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -(TABLE_Y + 0.16));
  const hit = new THREE.Vector3();
  let hover: THREE.Object3D | null = null;
  let shelfHover = -1;
  let drag: { m: THREE.Mesh; x0: number; y0: number; moved: boolean } | null = null;
  let busy = false;
  /** カーソルが映写機の上（画面上で近く）にあるか */
  const nearProj = (cx: number, cy: number) => {
    const r = canvas.getBoundingClientRect();
    const v = proj.localToWorld(new THREE.Vector3(0, 1.2, 0)).project(camera);
    const px = r.left + (v.x * 0.5 + 0.5) * r.width, py = r.top + (-v.y * 0.5 + 0.5) * r.height;
    return Math.hypot(cx - px, cy - py) < Math.max(120, r.width * 0.09);
  };

  const setNdc = (e: PointerEvent) => {
    const r = canvas.getBoundingClientRect();
    ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    mouse.x = ndc.x; mouse.y = ndc.y; mouse.cx = e.clientX; mouse.cy = e.clientY;
  };
  const pick = () => {
    ray.setFromCamera(ndc, camera);
    const hits = ray.intersectObjects([...cans, empty, small, ...proj.children], false);
    return hits[0];
  };
  function setShelf(i: number, click = false) {
    if (shelfHover >= 0) small.setColorAt(shelfHover, baseCol[shelfHover]);
    shelfHover = i;
    if (i >= 0) small.setColorAt(i, hiCol);
    small.instanceColor!.needsUpdate = true;
    o.onShelf(i, mouse.cx, mouse.cy, click);
  }
  function updateHover() {
    if (busy || drag) return;
    const h = pick();
    const obj = h?.object ?? null;
    if (obj === small && h!.instanceId !== undefined) {
      if (shelfHover !== h!.instanceId) setShelf(h!.instanceId);
      hover = small; canvas.style.cursor = 'pointer';
      return;
    }
    if (shelfHover >= 0) setShelf(-1);
    const can = obj && cans.includes(obj as THREE.Mesh) ? obj : null;
    hover = can ?? (obj === empty ? empty : obj?.userData.proj ? proj : null);
    canvas.style.cursor = can ? 'grab' : hover === empty ? 'pointer' : 'default';
    if (can) o.onHint(`${can.userData.title}　映写機までドラッグして掛ける（クリックでも上映）`);
    else if (hover === empty) o.onHint('空のリール　次回作のご案内');
    else if (hover === proj) o.onHint('映写機　フィルム缶をここへ');
    else o.onHint(null);
  }

  canvas.addEventListener('pointermove', (e) => {
    setNdc(e);
    if (drag) {
      if (Math.hypot(e.clientX - drag.x0, e.clientY - drag.y0) > 6) drag.moved = true;
      ray.setFromCamera(ndc, camera);
      if (ray.ray.intersectPlane(dragPlane, hit)) drag.m.userData.goal = hit.clone();
      const near = nearProj(e.clientX, e.clientY);
      (body.material as THREE.MeshStandardMaterial).emissive.setHex(near ? 0x3a2a12 : 0x000000);
    }
  });
  canvas.addEventListener('pointerdown', (e) => {
    if (busy) return;
    setNdc(e);
    const h = pick();
    if (!h) return;
    if (cans.includes(h.object as THREE.Mesh)) {
      drag = { m: h.object as THREE.Mesh, x0: e.clientX, y0: e.clientY, moved: false };
      // 缶は、画面に平行な面の上でカーソルについてくる（奥行きは変えない）
      const n = new THREE.Vector3(); camera.getWorldDirection(n);
      dragPlane.setFromNormalAndCoplanarPoint(n.negate(), drag.m.position.clone().add(new THREE.Vector3(0, 0.12, 0)));
      canvas.setPointerCapture(e.pointerId);
      canvas.style.cursor = 'grabbing';
      o.onHint('映写機まで運ぶ');
    } else if (h.object === empty) o.onNext();
    else if (h.object === small && h.instanceId !== undefined) setShelf(h.instanceId, true);
  });
  const endDrag = () => {
    if (!drag) return;
    const d = drag;
    drag = null;
    (body.material as THREE.MeshStandardMaterial).emissive.setHex(0x000000);
    const near = nearProj(mouse.cx, mouse.cy);
    if (!d.moved || near) load(d.m);
    else { d.m.userData.goal = undefined; o.onHint('映写機（窓ぎわ）まで運ぶと上映が始まります'); }
  };
  canvas.addEventListener('pointerup', endDrag);
  canvas.addEventListener('pointercancel', endDrag);
  canvas.addEventListener('pointerleave', () => { if (!drag) { ndc.set(9, 9); if (shelfHover >= 0) setShelf(-1); o.onHint(null); } });

  // ---------- 掛ける → 光が点く → 窓の向こうへ ----------
  type Tween = { t0: number; dur: number; step: (k: number) => void; done?: () => void };
  const tweens: Tween[] = [];
  const tween = (dur: number, step: (k: number) => void) => new Promise<void>((done) => tweens.push({ t0: performance.now(), dur, step, done }));
  let playing = 0; // 映写の明るさ 0〜1
  let spin = 0;

  async function load(m: THREE.Mesh) {
    if (busy) return;
    busy = true;
    o.onHint(`${m.userData.title}　上映を始めます`);
    canvas.style.cursor = 'default';
    const from = m.position.clone();
    const to = proj.localToWorld(new THREE.Vector3(-0.075, 1.62, 0.2));
    const r0 = m.rotation.clone();
    await tween(750, (k) => {
      const e = easeInOut(k);
      m.position.lerpVectors(from, to, e);
      m.position.y += Math.sin(e * Math.PI) * 0.35;
      m.rotation.set(r0.x + (0 - r0.x) * e, r0.y * (1 - e), r0.z + (Math.PI / 2 - r0.z) * e);
      m.scale.setScalar(1 - e * 0.25);
    });
    m.visible = false;
    wound.visible = true;
    await tween(700, (k) => { playing = k; });
    const p0 = camera.position.clone(), l0 = look.clone();
    const p1 = new THREE.Vector3(WIN.x, WIN.y, WIN.z + 0.35), l1 = new THREE.Vector3(WIN.x, WIN.y, WIN.z - 2);
    await tween(1300, (k) => {
      const e = easeInOut(k);
      camera.position.lerpVectors(p0, p1, e);
      look.lerpVectors(l0, l1, e);
    });
    o.onPlay(m.userData.slug);
  }

  function reset() {
    tweens.length = 0;
    busy = false; drag = null; playing = 0; wound.visible = false;
    camera.position.copy(CAM_HOME); look.copy(LOOK_HOME);
    for (const c of cans) { c.visible = true; c.position.copy(c.userData.home); c.scale.setScalar(1); c.rotation.set(0, 0, 0); c.userData.goal = undefined; }
    cans.forEach((c, i) => { c.rotation.y = (i - 1) * 0.12; });
    o.onHint(null);
  }

  // ---------- 描く ----------
  let raf = 0;
  let running = false;
  let last = performance.now();
  function frame(now: number) {
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    for (let i = tweens.length - 1; i >= 0; i--) {
      const tw = tweens[i];
      const k = Math.min(1, (now - tw.t0) / tw.dur);
      tw.step(k);
      if (k >= 1) { tweens.splice(i, 1); tw.done?.(); }
    }
    // 運んでいる缶は、カーソルの位置へなめらかに
    if (drag?.m.userData.goal) drag.m.position.lerp(drag.m.userData.goal, 0.25);
    for (const c of cans) {
      if (c === drag?.m || busy || !c.visible) continue;
      const goal = c.userData.home.clone();
      if (hover === c) goal.y += 0.03;
      c.position.lerp(goal, 0.15);
    }
    // 視点：カーソルに合わせて、わずかに首を振る
    if (!busy) {
      const tx = CAM_HOME.x + mouse.x * 0.28, ty = CAM_HOME.y + mouse.y * 0.12;
      camera.position.x += (tx - camera.position.x) * 0.04;
      camera.position.y += (ty - camera.position.y) * 0.04;
    }
    camera.lookAt(look);
    // 映写
    spin += dt * (0.4 + playing * 6);
    reels.forEach((r) => { r.rotation.x = spin; });
    wound.rotation.x = spin;
    const flick = 0.85 + 0.15 * Math.sin(now / 47) * Math.sin(now / 13);
    beamMat.opacity = 0.11 * playing * flick;
    projLight.intensity = 30 * playing * flick;
    (dust.material as THREE.PointsMaterial).opacity = 0.9 * playing;
    winMat.color.setScalar(0.55 + 0.6 * playing * flick);
    if (playing > 0) {
      const u = dir.clone().normalize();
      const side = new THREE.Vector3().crossVectors(u, new THREE.Vector3(0, 1, 0)).normalize();
      const up = new THREE.Vector3().crossVectors(side, u).normalize();
      dustSeed.forEach((s, i) => {
        s[0] = (s[0] + dt * 0.02) % 1;
        const rad = (0.05 + 0.19 * s[0]) * s[2];
        const a = s[1] + now / 4000;
        const p = lensW.clone().addScaledVector(u, s[0] * len).addScaledVector(side, Math.cos(a) * rad).addScaledVector(up, Math.sin(a) * rad);
        dustPos.set([p.x, p.y, p.z], i * 3);
      });
      dust.geometry.attributes.position.needsUpdate = true;
    }
    updateHover();
    renderer.render(scene, camera);
    if (running) raf = requestAnimationFrame(frame);
  }
  function resize() {
    const w = canvas.clientWidth, h = canvas.clientHeight;
    if (!w || !h) return;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.fov = w / h < 1.4 ? 54 : 46;
    camera.updateProjectionMatrix();
  }
  addEventListener('resize', resize);
  resize();

  return {
    start() { if (running) return; running = true; resize(); last = performance.now(); raf = requestAnimationFrame(frame); },
    stop() { running = false; cancelAnimationFrame(raf); },
    reset,
    /** 一覧のボタンから選んだときも、同じように掛ける */
    play(slug: string) { const m = cans.find((c) => c.userData.slug === slug); if (m) load(m); },
  };
}
