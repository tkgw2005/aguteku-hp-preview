import * as T from "./assets/hero-3d/three.module.min.js";

// 同じ模型を PC の描画とスマートフォン向け静止画に使う。
export function createTown(canvas) {
  const renderer = new T.WebGLRenderer({ canvas, alpha: false, antialias: true });
  renderer.setClearColor(0x103f32);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = T.PCFShadowMap;
  renderer.toneMapping = T.NeutralToneMapping;
  renderer.toneMappingExposure = .96;
  const scene = new T.Scene();
  const camera = new T.OrthographicCamera(-10, 10, 6, -6, .1, 85);
  const key = new T.DirectionalLight(0xfff3dd, 2.95);
  key.castShadow = true;
  key.shadow.mapSize.set(1536, 1536);
  Object.assign(key.shadow.camera, {
    left: -7, right: 7, top: 7, bottom: -7, near: .5, far: 32,
  });
  key.shadow.bias = -.0002;
  key.shadow.normalBias = .018;
  key.shadow.radius = 3;
  key.target.position.set(1.15, .1, 1.9);
  const sky = new T.HemisphereLight(0xe5f0e3, 0x2f4d40, 1.12);
  const edge = new T.DirectionalLight(0x9bb4d7, .42);
  edge.position.set(1, 4, -7);
  const town = new T.Group();
  scene.add(town, key, key.target, sky, edge);
  const pieces = buildTown(town);

  function resize(width, height, portrait = false) {
    // PC は既存画像の 2:1 の構図を object-fit: cover と同じ位置で切り出し、建物が既存画像と同じ大きさになるよう少し引く。
    // スマートフォンの静止画は画面の下半分に置くため、引かずに建物を大きく見せる。
    const scale = portrait ? width / 1080 : Math.max(width / 1600, height / 800) * VIEW_SCALE;
    const halfX = width / (2 * 128 * scale);
    const halfY = height / (2 * 128 * scale);
    const cropX = portrait ? (1080 - 774) / 128 : (800 - 774) / 128 + VIEW_SHIFT_X;
    const cropY = portrait ? (225 - 590) / 128 : (225 - 400) / 128 + VIEW_SHIFT_Y;
    Object.assign(camera, {
      left: cropX - halfX, right: cropX + halfX,
      top: cropY + halfY, bottom: cropY - halfY,
    });
    camera.updateProjectionMatrix();
  }

  function render(time, pointerX = 0, pointerY = 0, progress = 0) {
    assemble(pieces, time);
    // 組み上がりの間は上から回り込んで近づき、その後も同じ向きにゆっくり回り続ける。
    const arrive = 1 - easeOut(Math.min(time / CAMERA_ARRIVE, 1), 3);
    const drift = -Math.sin(2 * Math.PI * time / DRIFT_PERIOD);
    const angle = -.763 + .16 * arrive + .08 * drift + .022 * pointerX;
    const radius = 18;
    const height = 13.38 + 1.4 * arrive + .32 * drift - .24 * pointerY;
    camera.position.set(radius * Math.sin(angle), height, radius * Math.cos(angle));
    camera.lookAt(0, 5.30 - .5 * arrive + .42 * progress, 0);
    camera.zoom = 1 - .06 * arrive;
    camera.updateProjectionMatrix();
    key.position.set(-8.6 + 1.6 * drift, 16.5, 3.4);
    key.intensity = 2.95 + .16 * drift;
    renderer.render(scene, camera);
  }

  function size(width, height, pixelRatio, portrait = false) {
    resize(width, height, portrait);
    renderer.setPixelRatio(pixelRatio);
    renderer.setSize(width, height, false);
  }

  return { render, size, dispose: () => renderer.dispose() };
}

// 静止画は、組み上がり、カメラが基準の向きに戻った時刻で描く。
export const SETTLED = 30;
const VIEW_SCALE = .78;
const VIEW_SHIFT_X = -.95;
const VIEW_SHIFT_Y = -.45;
const CAMERA_ARRIVE = 5.5;
const DRIFT_PERIOD = 30;
const PIECE_TIME = .5;

function easeOut(t, power) {
  return 1 - (1 - t) ** power;
}

// 部材は工程ごとに決まった方向から、短い間隔で次々に収まる。
function assemble(pieces, time) {
  for (const { object, base, from, start, opacity } of pieces) {
    const t = Math.min(Math.max((time - start) / PIECE_TIME, 0), 1);
    object.visible = t > 0;
    // 接地の影は動かさず、部材が近づくにつれて濃くなる。
    if (opacity) object.material.opacity = opacity * t * t;
    else object.position.copy(base).addScaledVector(from, 1 - easeOut(t, 4));
  }
}

// 作物や手すりなど、同じ形と色の部材を一度の描画にまとめる。
function instanceMeshes(town) {
  const groups = new Map();
  town.updateMatrixWorld(true);
  town.traverse(object => {
    if (!object.isMesh || object.material.transparent || object.children.length) return;
    const key = [object.geometry.id, object.material.id, object.castShadow].join('/');
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(object);
  });
  for (const meshes of groups.values()) {
    if (meshes.length < 2) continue;
    const first = meshes[0];
    const batch = new T.InstancedMesh(first.geometry, first.material, meshes.length);
    batch.castShadow = first.castShadow;
    batch.receiveShadow = true;
    meshes.forEach((object, index) => {
      batch.setMatrixAt(index, object.matrixWorld);
      object.removeFromParent();
    });
    batch.computeBoundingSphere();
    town.add(batch);
  }
}

// 建物や小屋の足もとに、柔らかい接地の影を敷く。影の形は1枚の画像を引き伸ばして使い、負荷を増やさない。
let shadeTexture;
let groundShade;

function shadeImage() {
  if (shadeTexture) return shadeTexture;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 128;
  const context = canvas.getContext('2d');
  context.filter = 'blur(13px)';
  context.fillStyle = '#000';
  context.fillRect(30, 30, 68, 68);
  shadeTexture = new T.CanvasTexture(canvas);
  return shadeTexture;
}

function shadeMaterial(opacity) {
  return new T.MeshBasicMaterial({ map: shadeImage(), transparent: true, opacity, depthWrite: false });
}

function shade(parent, x, y, z, width, depth, mat) {
  const plane = new T.Mesh(shadePlane, mat);
  plane.position.set(x, y, z);
  plane.scale.set(width * 1.9, depth * 1.9, 1);
  plane.rotation.x = -Math.PI / 2;
  parent.add(plane);
  return plane;
}

const GROUND = -.06;
const shadePlane = new T.PlaneGeometry();

// 面を少し奥へずらし、足もとの影の板と重なってもちらつかないようにする。
function material(color, grain = false) {
  const mat = new T.MeshStandardMaterial({
    color, roughness: .88, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1,
  });
  if (!grain) return mat;
  mat.onBeforeCompile = (shader) => {
    shader.vertexShader = "varying vec3 vSurface;\n" + shader.vertexShader;
    shader.vertexShader = shader.vertexShader.replace("#include <begin_vertex>", "#include <begin_vertex>\nvSurface = position;");
    shader.fragmentShader = "varying vec3 vSurface;\n" + shader.fragmentShader;
    shader.fragmentShader = shader.fragmentShader.replace("#include <color_fragment>", "#include <color_fragment>\n" +
      "float broad = sin(vSurface.x * 2.6 + sin(vSurface.z * 2.0)) * sin(vSurface.y * 4.2 - vSurface.z * 2.4);\n" +
      "float fibers = sin(vSurface.y * 114.0 + sin(vSurface.x * 11.0 + vSurface.z * 16.0) * 2.5);\n" +
      "diffuseColor.rgb *= 0.98 + broad * 0.07 + fibers * 0.012;");
  };
  mat.customProgramCacheKey = () => "painted-surface";
  return mat;
}

const plinth = material(0x4f7462, true);
const green = material(0x138959, true);
const greenLight = material(0x648f78, true);
const teal = material(0x116c64, true);
const blue = material(0x1747cc, true);
const warm = material(0xd9ceb2, true);
const deck = material(0xafb399, true);
const timber = material(0x8f7854, true);
const pale = material(0xe3d9bb);
const glass = material(0x194e51);
const soil = material(0x304638);
const bed = material(0x50684c);
const leaf = material(0x7d9255);
const fir = material(0x2d594a);
const dark = material(0x102b2c);
const cube = new T.BoxGeometry();
const sphere = new T.IcosahedronGeometry(1, 1);
const cone = new T.ConeGeometry(1, 1, 6);

function mesh(parent, geometry, mat, x, y, z, w = 1, h = 1, d = 1, shadow = true) {
  const object = new T.Mesh(geometry, mat);
  object.position.set(x, y, z);
  object.scale.set(w, h, d);
  object.castShadow = shadow;
  object.receiveShadow = true;
  parent.add(object);
  return object;
}

function box(parent, mat, x, y, z, w, h, d, shadow = true) {
  return mesh(parent, cube, mat, x, y, z, w, h, d, shadow);
}

function group(parent, x, y, z) {
  const part = new T.Group();
  part.position.set(x, y, z);
  parent.add(part);
  return part;
}

function rail(parent, x, y, z, width, depth, sides = ["front", "left", "right"]) {
  const length = {front:width, back:width, left:depth, right:depth};
  for (const side of sides) {
    const alongX = side === "front" || side === "back";
    const sign = side === "front" || side === "right" ? 1 : -1;
    const size = length[side];
    const px = x + (alongX ? 0 : sign * width / 2);
    const pz = z + (alongX ? sign * depth / 2 : 0);
    box(parent, pale, px, y + .20, pz, alongX ? size : .018, .023, alongX ? .018 : size, false);
    const count = Math.ceil(size / .44);
    for (let i = 0; i <= count; i++) {
      const u = (i / count - .5) * size;
      box(parent, pale, px + (alongX ? u : 0), y + .1, pz + (alongX ? 0 : u), .018, .21, .018, false);
    }
  }
}

function person(parent, x, y, z, angle, coat = pale) {
  const p = group(parent, x, y, z);
  p.rotation.y = angle;
  box(p, dark, -.025, .067, .008, .037, .135, .044);
  box(p, dark, .024, .061, -.018, .033, .122, .044);
  box(p, coat, 0, .151, 0, .092, .103, .053);
  mesh(p, sphere, timber, 0, .227, 0, .035, .04, .035);
  mesh(p, sphere, pale, 0, .248, .005, .047, .017, .04);
  box(p, coat, -.055, .15, .015, .026, .093, .026).rotation.z = -.24;
  box(p, coat, .054, .154, .02, .027, .092, .026).rotation.x = -.65;
  return p;
}

function crops(parent, x, y, z, w, d, rows, count) {
  box(parent, soil, x, y, z, w, .065, d);
  for (let row = 0; row < rows; row++) {
    const px = x + ((row + .5) / rows - .5) * w;
    box(parent, bed, px, y + .032, z, w / rows * .66, .052, d - .13);
    for (let i = 0; i < count; i++) {
      const pz = z + ((i + .5) / count - .5) * (d - .13);
      const s = .030 + Math.sin(i * 5 + row * 13) * .008;
      mesh(parent, sphere, i % 5 === 4 ? bed : leaf, px + .026 * Math.sin(i * 2.1 + row), y + .068, pz, s * 1.32, s * .72, s, false);
      mesh(parent, sphere, bed, px - .028 * Math.cos(i * 3.2 + row), y + .08, pz + .018, s * .67, s, s * .82, false);
    }
  }
}

function tree(parent, x, y, z, size) {
  shade(parent, x + .03 * size, y - .02, z, .26 * size, .26 * size, groundShade ??= shadeMaterial(.42));
  box(parent, timber, x, y + .20 * size, z, .058 * size, .40 * size, .054 * size);
  mesh(parent, cone, fir, x, y + .55 * size, z, .23 * size, .94 * size, .23 * size);
}

function shed(parent, x, y, z) {
  const p = group(parent, x, y, z);
  shade(p, .04, -.025, .02, 1.3, 1.0, groundShade ??= shadeMaterial(.42));
  box(p, deck, 0, .058, 0, 1.14, .116, .86);
  box(p, teal, 0, .31, 0, 1.04, .47, .73);
  for (const i of [-1, 1]) {
    const slab = box(p, greenLight, 0, .57, i * .198, 1.22, .07, .47);
    slab.rotation.x = i * .38;
  }
  box(p, dark, -.20, .274, .37, .25, .30, .02);
  box(p, pale, .26, .338, .372, .24, .16, .02);
  box(p, glass, .26, .338, .383, .19, .12, .013);
  box(p, dark, -.524, .33, -.16, .019, .115, .16, false);
}

function greenhouse(parent, x, y, z) {
  const p = group(parent, x, y, z);
  crops(p, 0, .036, 0, 1.04, 1.85, 3, 8);
  const film = new T.MeshStandardMaterial({color: 0xb6cdc0, opacity:.32, transparent:true, roughness:.55, depthWrite:false});
  for (const i of [-1, 1]) {
    box(p, film, i * .57, .36, 0, .022, .70, 2, false);
    box(p, film, i * .285, .83, 0, .66, .021, 2, false).rotation.z = -i * .40;
    box(p, pale, i * .57, .72, 0, .024, .025, 2.01, false);
  }
  box(p, pale, 0, .96, 0, .027, .03, 2.02, false);
  for (let i = 0; i < 5; i++) {
    const z = (i - 2) * .50;
    for (const s of [-1, 1]) {
      box(p, pale, s * .57, .36, z, .027, .72, .027, false);
      box(p, pale, s * .285, .84, z, .635, .027, .027, false).rotation.z = -s * .40;
    }
  }
}

function facade(parent, mat, x, y, z, width, height, depth, openings, alongZ = true) {
  const outline = (path, u, v, w, h) => {
    path.moveTo(u, v);
    path.lineTo(u + w, v);
    path.lineTo(u + w, v + h);
    path.lineTo(u, v + h);
    path.closePath();
  };
  const shape = new T.Shape();
  outline(shape, 0, 0, width, height);
  for (const [u, v, w, h] of openings) {
    const opening = new T.Path();
    outline(opening, u, v, w, h);
    shape.holes.push(opening);
  }
  const geometry = new T.ExtrudeGeometry(shape, { depth, bevelEnabled: false });
  if (alongZ) geometry.rotateY(-Math.PI / 2);
  return mesh(parent, geometry, mat, alongZ ? x + depth : x, y, z);
}

function slab(parent, mat, points, top, thickness) {
  const shape = new T.Shape(points.map(([x, z]) => new T.Vector2(x, -z)));
  const geometry = new T.ExtrudeGeometry(shape, { depth: thickness, bevelEnabled: false });
  geometry.rotateX(-Math.PI / 2);
  return mesh(parent, geometry, mat, 0, top - thickness, 0);
}

function terrace(parent, x, y, z, width, depth, sides) {
  box(parent, warm, x, y - .044, z, width, .088, depth);
  rail(parent, x, y, z, width - .04, depth - .04, sides);
}

function landscape(p) {
  const surface = material(0x275f4b);
  const tarmac = material(0x2d6554);
  const verge = material(0x285147);
  const concrete = material(0x879c8a);
  const planted = material(0x36594a);

  box(p, surface, 0, -.15, 0, 100, .18, 100, false);
  box(p, tarmac, 4.2, -.038, -4.75, 15.5, .025, 3.45, false);
  for (const z of [-6.475,-3.025]) {
    box(p, concrete, 4.2, -.023, z, 15.5, .013, .012, false);
  }
  box(p, concrete, 9.80, -.028, -8.24, .012, .020, 9.37, false);
  box(p, verge, -.86, -.034, -4.63, .32, .027, 4.1, false);
  box(p, concrete, -1.56, -.021, -4.5, .055, .02, 7.8, false);
  box(p, concrete, -4.0, -.021, -6.64, 5.8, .02, .053, false);

  function field(x, z, width, depth, rows, plants = 0) {
    box(p, planted, x, -.026, z, width + .06, .031, depth + .05, false);
    for (let row = 0; row < rows; row++) {
      const px = x + ((row + .5) / rows - .5) * width;
      box(p, bed, px, .009, z, .028, .018, depth - .055, false);
      for (let i = 0; i < plants; i++) {
        const pz = z + ((i + .5) / plants - .5) * depth;
        const spread = .025 + Math.sin(i * 3.8 + row * 1.8) * .009;
        const plant = mesh(p, sphere, leaf, px + Math.sin(i * 3 + row) * .017, .037, pz, spread * 1.35, spread * .61, spread, false);
        plant.rotation.y = i;
      }
    }
  }

  field(-3.16, -4.48, 2.72, 3.57, 20);
  field(-3.11, -8.23, 2.65, 2.89, 18, 13);
  for (let i = 0; i < 8; i++) {
    const z = -6.57 + .37 * i;
    const x = -.60 + Math.sin(i) * .031;
    if (i < 3) tree(p, x, -.02, z, .80 - .10 * i);
    else {
      box(p, timber, x, .063, z, .028, .15, .027);
      mesh(p, sphere, fir, x, .175, z, .14, .147, .14);
    }
  }

  box(p, concrete, 11.39, -.027, -8.08, .23, .023, 5.78, false);
  box(p, concrete, 13.49, -.027, -8.22, .23, .022, 5.92, false);
  for (const z of [-10.16, -7.37, -4.91]) {
    box(p, concrete, 12.27, -.022, z, 6.26, .028, .20, false);
  }
  field(12.47, -8.78, 1.95, 2.51, 13, 18);
  field(12.52, -5.53, 1.78, 1.06, 19);
  field(14.35, -9.38, 1.46, 3.01, 13);
  shed(p, 10.47, -.031, -9.43);
  const workShed = group(p, 10.45, -.031, -7.78);
  workShed.scale.set(1.49, 1.13, 1.3);
  shed(workShed, 0, 0, 0);
  shed(p, 14.31, -.031, -6.04);

  const glasshouse = group(p, 11.88, -.014, -6.20);
  glasshouse.rotation.y = Math.PI / 2;
  glasshouse.scale.set(.81, .57, 1.18);
  greenhouse(glasshouse, 0, 0, 0);
  for (const [x,z,s] of [
    [9.60,-10.37,.67], [9.43,-10.78,.54], [10.28,-10.75,.61], [10.31,-11.01,.53],
    [13.12,-4.65,.65], [13.20,-4.34,.73], [13.30,-4.05,.57], [14.49,-7.24,.57],
    [14.66,-7.35,.52], [14.84,-4.88,.64],[14.84,-4.68,.51],
  ]) tree(p, x, -.031, z, s);
}

function buildTown(p) {
  const ground = group(p, 0, 0, 0);
  landscape(ground);
  instanceMeshes(ground);

  // 土台 → 壁 → 梁 → 床と屋根 → テラスと階段 → 人と作物の順に、工程ごとに部材が収まる。
  const stage = (start, step, x, y, z) => Object.assign(group(p, 0, 0, 0), { start, step, from: new T.Vector3(x, y, z) });
  const base = stage(.15, .08, 0, 3, 0);
  const walls = stage(.5, .07, 0, 3.6, 0);
  const beams = stage(1.3, 0, -7, 0, 0);
  const floors = stage(1.55, .09, 0, 2.4, 0);
  const decks = stage(2.0, .06, 0, 1.6, 0);
  const life = stage(2.55, .07, 0, .9, 0);

  // 庇の下に青い梁が通り、屋上の開口からも梁が見える。
  const frontRoof = [[0,1.06],[.47,1.06],[.47,3.51],[2.90,3.51],[2.90,3.79],[2.34,3.79],[2.34,4.69],[1.48,4.69],[.79,4.69],[.79,4.99],[0,4.99]];
  const gardenBridge = [[0,0],[2.90,0],[2.90,3.51],[2.09,3.51],[2.09,1.76],[.47,1.76],[.47,1.06],[2.08,1.06],[2.08,0]];

  // 下の仕事場と外階段は上部の構造とつながる。
  const workshop = [[-.50,1.43],[1.13,1.43],[1.13,3.39],[.86,3.39],[.86,4.82],[-.50,4.82]];
  // 建物の土台。地面より一段高い縁が、建物が地面に据えられていることを示す。
  box(base, plinth, 1.2, GROUND / 2, 2.97, 3.84, -GROUND, 6.38);
  facade(base, blue, -.50, 0, 1.43, 3.39, 3.10, .21, [[.51,1.77,2.54,.98],[.83,.29,1.17,.68]]);
  facade(base, blue, -.50, 0, 4.82, 1.36, 3.10, .19, [[.69,1.46,.112,.48]], false);
  box(base, blue, 4.04, 1.14, 4.24, 3.7, .76, .72);
  box(base, warm, 4.18, 1.545, 4.46, 3.66, .055, 1.15);

  facade(walls, green, 0, 0, 0, 1.24, 5.15, .23, [[.64,4.11,.116,.32],[.65,.88,.12,.31]]);
  facade(walls, green, 2.63, 0, 0, 1.62, 5.15, .27, [[.38,3.91,.14,.35]]);
  facade(walls, green, 0, 0, 4.55, .44, 3.67, .29, []);
  facade(walls, green, .79, 0, 4.99, .44, 5.16, .28, [[.15,4.07,.10,.31]], false);
  box(walls, green, 2.773, 3.04, 3.37, .255, 4.31, .62);
  box(walls, green, .85, 2.01, 3.09, .23, 1.48, 2.74);
  for (const z of [2.01,2.47,3.74,4.26]) box(walls, green, .23, 2.07, z, .17, 1.25, .10);
  facade(walls, green, 1.46, 0, 5.66, 1.44, 5.16, .28, [[.43,3.78,.35,.79]], false);
  box(walls, green, 2.76, 2.575, 5.07, .3, 5.15, 1.19);
  facade(walls, green, 0, 3.66, 3.43, 1.56, 1.61, .29, [[.76,.23,.12,.49],[1.28,.96,.086,.27]]);
  box(walls, green, 1.42, 4.42, 5.40, .16, 1.46, .67);

  const blueTop = 4.735;
  const beamLeft = -3.62, beamRight = 5.94, beamZ = 2.18, beamDepth = .84, beamHeight = .82;
  const beam = group(beams, 0, blueTop - beamHeight / 2, beamZ);
  const length = beamRight - beamLeft;
  const beamX = (beamLeft + beamRight) / 2;
  for (const side of [-1, 1]) {
    const edgeY = side * (beamHeight / 2 - .048);
    box(beam, blue, beamX, edgeY, 0, length, .096, beamDepth);
    box(beam, blue, beamX, 0, side * (beamDepth / 2 - .048), length, beamHeight - .19, .096);
  }
  box(beam, dark, beamLeft + .51, 0, 0, .027, beamHeight - .19, beamDepth - .19);
  box(beam, dark, -3.12, -.02, beamDepth / 2 + .001, .091, .26, .008, false);

  slab(floors, blue, workshop, 3.10, .38);
  box(floors, warm, .20, 1.72, 3.13, 1.37, .105, 2.72);
  box(floors, green, -.16, 3.529, 3.74, .66, .10, 2.48);
  slab(floors, green, frontRoof, 5.30, .42);
  slab(floors, green, gardenBridge, 5.30, .42);

  terrace(decks, 2.29, 2.34, 4.61, 1.46, 1.44, ["left", "front", "right"]);
  box(decks, teal, 2.59, 2.94, 3.74, .073, 1.23, .065);
  for (let i = 0; i < 10; i++) {
    box(decks, warm, 2.28, 2.905 - i * .060, 3.71 + i * .081, .43, .043, .083);
  }
  terrace(decks, -.16, 3.62, 3.74, .66, 2.48, ["left", "back", "front"]);
  terrace(decks, 2.52, 3.61, 3.93, 1.24, .96, ["left"]);
  terrace(decks, 1.045, 5.155, .53, 2.08, 1.058, ["back", "left"]);
  terrace(decks, 2.275, 5.155, 4.755, 1.25, 1.80, ["right", "front"]);
  for (const z of [4.00,4.66,5.34]) box(decks, timber, 2.52, 5.39, z, .036, .48, .034);
  for (const y of [5.49,5.62]) box(decks, warm, 2.52, y, 4.70, .034, .04, 1.42);

  crops(life, .91, 5.18, .54, 1.63, .72, 11, 9);
  const bench = group(life, -.03, 1.775, 3.35);
  box(bench, timber, 0, .17, 0, .21, .03, .56);
  for (const x of [-.08,.08]) {
    for (const z of [-.23,.23]) box(bench, dark, x, .077, z, .018, .16, .021);
  }
  for (let i = 0; i < 3; i++) box(life, deck, -.09, 1.795 + .027 * i, 4.12, .23, .024, .56 - .02 * i);
  const gardener = person(life, .65, 5.165, .49, -.5);
  gardener.rotation.x = .25;
  person(life, 1.70, 5.155, .74, .6);
  person(life, -.055, 1.775, 2.99, .28);
  person(life, .19, 1.775, 3.64, -2.1);
  person(life, 2.38, 5.155, 4.49, -.5, dark);
  const worker = person(life, 1.91, 5.155, 5.17, -1.7);
  worker.scale.set(1, .69, 1);
  worker.rotation.x = .28;

  const pieces = [];
  for (const part of [base, walls, beams, floors, decks, life]) {
    instanceMeshes(part);
    part.children.forEach((object, index) => {
      pieces.push({ object, base: object.position.clone(), from: part.from, start: part.start + index * part.step });
    });
  }
  // 地面や土台に置かれる部材は、収まるのに合わせて足もとの影が濃くなる。
  const shades = group(p, 0, 0, 0);
  const bounds = new T.Box3();
  for (const piece of [...pieces]) {
    if (!piece.from.y) continue;
    bounds.setFromObject(piece.object);
    if (bounds.isEmpty() || bounds.min.y > .12) continue;
    const plane = shade(shades, (bounds.min.x + bounds.max.x) / 2, bounds.min.y + .004, (bounds.min.z + bounds.max.z) / 2,
      bounds.max.x - bounds.min.x + .35, bounds.max.z - bounds.min.z + .35, shadeMaterial(0));
    pieces.push({ object: plane, start: piece.start + PIECE_TIME * .45, opacity: .55 });
  }
  return pieces;
}
