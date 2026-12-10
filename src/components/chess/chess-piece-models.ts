import * as THREE from "three";
import type { PieceSymbol } from "chess.js";

export type ChessPieceColor = "w" | "b";

const SPRITE_SIZE = 256;
const ATLAS_COLUMNS = 4;

const SPRITE_LAYOUT: Array<{
  color: ChessPieceColor;
  type: PieceSymbol;
  column: number;
  row: number;
}> = [
  { color: "w", type: "k", column: 0, row: 0 },
  { color: "w", type: "q", column: 1, row: 0 },
  { color: "w", type: "b", column: 2, row: 0 },
  { color: "w", type: "n", column: 3, row: 0 },
  { color: "w", type: "r", column: 0, row: 1 },
  { color: "w", type: "p", column: 1, row: 1 },
  { color: "b", type: "k", column: 0, row: 2 },
  { color: "b", type: "q", column: 1, row: 2 },
  { color: "b", type: "b", column: 2, row: 2 },
  { color: "b", type: "n", column: 3, row: 2 },
  { color: "b", type: "r", column: 0, row: 3 },
  { color: "b", type: "p", column: 1, row: 3 },
];

function createMaterial(color: ChessPieceColor, accent = false, map?: THREE.Texture) {
  const white = color === "w";
  return new THREE.MeshPhysicalMaterial({
    color: accent
      ? white
        ? 0xb9a47e
        : 0x59463a
      : white
        ? 0xe9ddc3
        : 0x28201a,
    roughness: accent ? 0.4 : 0.31,
    metalness: 0.015,
    clearcoat: 0.18,
    clearcoatRoughness: 0.4,
    map,
  });
}

function addMesh(
  parent: THREE.Group,
  geometry: THREE.BufferGeometry,
  material: THREE.Material,
  position: THREE.Vector3,
  rotation?: THREE.Euler,
) {
  const mesh = new THREE.Mesh(geometry, material);
  mesh.position.copy(position);
  if (rotation) mesh.rotation.copy(rotation);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  parent.add(mesh);
  return mesh;
}

function addLathe(
  parent: THREE.Group,
  points: Array<[number, number]>,
  material: THREE.Material,
) {
  const geometry = new THREE.LatheGeometry(
    points.map(([radius, height]) => new THREE.Vector2(radius, height)),
    48,
  );
  geometry.computeVertexNormals();
  return addMesh(parent, geometry, material, new THREE.Vector3());
}

function addRing(
  parent: THREE.Group,
  radius: number,
  tube: number,
  height: number,
  material: THREE.Material,
) {
  return addMesh(
    parent,
    new THREE.TorusGeometry(radius, tube, 10, 48),
    material,
    new THREE.Vector3(0, height, 0),
    new THREE.Euler(Math.PI / 2, 0, 0),
  );
}

function addSphere(
  parent: THREE.Group,
  radius: number,
  position: THREE.Vector3,
  material: THREE.Material,
  segments = 32,
) {
  return addMesh(
    parent,
    new THREE.SphereGeometry(radius, segments, Math.max(12, segments / 2)),
    material,
    position,
  );
}

function addCommonBase(group: THREE.Group, body: THREE.Material, accent: THREE.Material) {
  addLathe(
    group,
    [
      [0, 0.015], [0.29, 0.015], [0.36, 0.035], [0.39, 0.075],
      [0.39, 0.105], [0.36, 0.135], [0.32, 0.15], [0.32, 0.185],
      [0.35, 0.21], [0.36, 0.245], [0.33, 0.275], [0.27, 0.29],
      [0, 0.29],
    ],
    body,
  );
  addRing(group, 0.375, 0.014, 0.105, accent);
  addRing(group, 0.33, 0.012, 0.185, accent);
  addRing(group, 0.345, 0.01, 0.25, accent);
}

function addKing(group: THREE.Group, body: THREE.Material, accent: THREE.Material) {
  addLathe(
    group,
    [
      [0, 0.24], [0.25, 0.24], [0.29, 0.29], [0.27, 0.34],
      [0.22, 0.39], [0.16, 0.53], [0.135, 0.76], [0.15, 0.93],
      [0.2, 1.08], [0.245, 1.19], [0.22, 1.24], [0.16, 1.28],
      [0, 1.28],
    ],
    body,
  );
  addRing(group, 0.215, 0.025, 1.235, accent);
  addLathe(
    group,
    [
      [0, 1.23], [0.17, 1.23], [0.23, 1.27], [0.25, 1.32],
      [0.23, 1.37], [0.18, 1.41], [0.12, 1.45], [0.055, 1.47],
      [0, 1.47],
    ],
    body,
  );
  addRing(group, 0.225, 0.018, 1.33, accent);
  addMesh(
    group,
    new THREE.CylinderGeometry(0.035, 0.045, 0.25, 16),
    body,
    new THREE.Vector3(0, 1.59, 0),
  );
  addMesh(
    group,
    new THREE.CylinderGeometry(0.035, 0.04, 0.22, 16),
    body,
    new THREE.Vector3(0, 1.64, 0),
    new THREE.Euler(0, 0, Math.PI / 2),
  );
  addSphere(group, 0.052, new THREE.Vector3(0, 1.64, 0), accent, 20);
}

function addQueen(group: THREE.Group, body: THREE.Material, accent: THREE.Material) {
  addLathe(
    group,
    [
      [0, 0.24], [0.25, 0.24], [0.29, 0.29], [0.26, 0.35],
      [0.2, 0.43], [0.155, 0.61], [0.14, 0.85], [0.17, 1.02],
      [0.23, 1.16], [0.2, 1.21], [0.15, 1.24], [0, 1.24],
    ],
    body,
  );
  addRing(group, 0.19, 0.022, 1.2, accent);
  addLathe(
    group,
    [
      [0, 1.19], [0.15, 1.19], [0.21, 1.23], [0.22, 1.29],
      [0.19, 1.34], [0.13, 1.38], [0.07, 1.4], [0, 1.4],
    ],
    body,
  );
  addRing(group, 0.195, 0.017, 1.31, accent);
  addSphere(group, 0.073, new THREE.Vector3(0, 1.43, 0), accent, 24);
  for (let index = 0; index < 5; index += 1) {
    const angle = (index / 5) * Math.PI * 2;
    const radius = index === 0 ? 0.095 : 0.17;
    addMesh(
      group,
      new THREE.ConeGeometry(index === 0 ? 0.035 : 0.029, index === 0 ? 0.15 : 0.12, 10),
      accent,
      new THREE.Vector3(Math.cos(angle) * radius, 1.47, Math.sin(angle) * radius),
    );
  }
}

function addBishop(group: THREE.Group, body: THREE.Material, accent: THREE.Material) {
  addLathe(
    group,
    [
      [0, 0.24], [0.25, 0.24], [0.29, 0.29], [0.25, 0.36],
      [0.19, 0.46], [0.145, 0.67], [0.135, 0.88], [0.17, 1.04],
      [0.2, 1.1], [0.17, 1.15], [0.11, 1.19], [0.055, 1.22],
      [0, 1.23],
    ],
    body,
  );
  addRing(group, 0.18, 0.02, 1.08, accent);
  addSphere(group, 0.11, new THREE.Vector3(0, 1.19, 0), body);

  const slit = new THREE.Shape();
  slit.moveTo(-0.018, 1.08);
  slit.lineTo(0.018, 1.08);
  slit.lineTo(0.075, 1.19);
  slit.lineTo(0.055, 1.205);
  slit.lineTo(-0.018, 1.12);
  slit.closePath();
  const slitGeometry = new THREE.ShapeGeometry(slit, 8);
  addMesh(
    group,
    slitGeometry,
    createMaterialForDetail(body),
    new THREE.Vector3(0, 0, 0.145),
  );
  addSphere(group, 0.028, new THREE.Vector3(0, 1.285, 0), accent, 16);
}

function createMaterialForDetail(body: THREE.Material) {
  const material = body.clone() as THREE.MeshPhysicalMaterial;
  material.color.offsetHSL(0, 0, -0.18);
  material.roughness = 0.48;
  return material;
}

function addRook(group: THREE.Group, body: THREE.Material, accent: THREE.Material) {
  addLathe(
    group,
    [
      [0, 0.24], [0.26, 0.24], [0.3, 0.29], [0.27, 0.35],
      [0.23, 0.4], [0.22, 0.98], [0.24, 1.04], [0.27, 1.07],
      [0.27, 1.14], [0.24, 1.18], [0, 1.18],
    ],
    body,
  );
  addRing(group, 0.255, 0.018, 1.12, accent);
  addMesh(
    group,
    new THREE.CylinderGeometry(0.255, 0.27, 0.07, 48),
    body,
    new THREE.Vector3(0, 1.17, 0),
  );
  for (let index = 0; index < 8; index += 1) {
    const angle = (index / 8) * Math.PI * 2;
    addMesh(
      group,
      new THREE.BoxGeometry(0.12, 0.16, 0.105),
      body,
      new THREE.Vector3(Math.cos(angle) * 0.2, 1.22, Math.sin(angle) * 0.2),
      new THREE.Euler(0, -angle, 0),
    );
  }
}

function addKnight(
  group: THREE.Group,
  body: THREE.Material,
  accent: THREE.Material,
  color: ChessPieceColor,
) {
  addLathe(
    group,
    [
      [0, 0.24], [0.25, 0.24], [0.29, 0.29], [0.24, 0.37],
      [0.19, 0.46], [0.15, 0.59], [0.12, 0.68], [0, 0.7],
    ],
    body,
  );
  addRing(group, 0.19, 0.02, 0.47, accent);

  const head = new THREE.Shape();
  head.moveTo(-0.25, 0.45);
  head.bezierCurveTo(-0.18, 0.66, -0.16, 0.94, -0.09, 1.12);
  head.lineTo(-0.13, 1.34);
  head.lineTo(-0.025, 1.26);
  head.bezierCurveTo(0.13, 1.3, 0.21, 1.2, 0.22, 1.07);
  head.bezierCurveTo(0.24, 0.94, 0.34, 0.78, 0.39, 0.7);
  head.bezierCurveTo(0.42, 0.65, 0.37, 0.61, 0.31, 0.63);
  head.lineTo(0.2, 0.66);
  head.bezierCurveTo(0.13, 0.61, 0.13, 0.54, 0.14, 0.46);
  head.closePath();
  const headGeometry = new THREE.ExtrudeGeometry(head, {
    depth: 0.24,
    bevelEnabled: true,
    bevelSegments: 3,
    steps: 1,
    bevelSize: 0.045,
    bevelThickness: 0.04,
    curveSegments: 10,
  });
  headGeometry.translate(0, 0, -0.12);
  addMesh(group, headGeometry, body, new THREE.Vector3());

  const detail = createMaterial(color);
  addSphere(group, 0.026, new THREE.Vector3(0.16, 1.02, 0.16), detail, 16);
  addSphere(group, 0.022, new THREE.Vector3(0.35, 0.71, 0.12), detail, 14);
  addMesh(
    group,
    new THREE.ConeGeometry(0.045, 0.18, 8),
    body,
    new THREE.Vector3(-0.08, 1.32, 0),
    new THREE.Euler(0, 0, -0.16),
  );

  const maneMaterial = createMaterialForDetail(body);
  for (let index = 0; index < 3; index += 1) {
    const offset = (index - 1) * 0.055;
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-0.18 + offset, 1.14, 0.145),
      new THREE.Vector3(-0.13 + offset, 0.98, 0.17),
      new THREE.Vector3(-0.11 + offset, 0.78, 0.18),
      new THREE.Vector3(-0.16 + offset, 0.57, 0.15),
    ]);
    addMesh(
      group,
      new THREE.TubeGeometry(curve, 16, 0.015, 8, false),
      maneMaterial,
      new THREE.Vector3(),
    );
  }
}

function addPawn(group: THREE.Group, body: THREE.Material, accent: THREE.Material) {
  addLathe(
    group,
    [
      [0, 0.24], [0.25, 0.24], [0.28, 0.29], [0.24, 0.34],
      [0.18, 0.4], [0.14, 0.5], [0.115, 0.62], [0.12, 0.68],
      [0.15, 0.7], [0, 0.7],
    ],
    body,
  );
  addRing(group, 0.14, 0.023, 0.68, accent);
  addSphere(group, 0.145, new THREE.Vector3(0, 0.84, 0), body, 40);
}

export function createChessPieceModel(
  color: ChessPieceColor,
  type: PieceSymbol,
  woodTexture?: THREE.Texture,
) {
  const group = new THREE.Group();
  const body = createMaterial(color, false, woodTexture);
  const accent = createMaterial(color, true, woodTexture);
  addCommonBase(group, body, accent);

  switch (type) {
    case "k":
      addKing(group, body, accent);
      break;
    case "q":
      addQueen(group, body, accent);
      break;
    case "b":
      addBishop(group, body, accent);
      break;
    case "n":
      addKnight(group, body, accent, color);
      break;
    case "r":
      addRook(group, body, accent);
      break;
    case "p":
      addPawn(group, body, accent);
      break;
  }

  return group;
}

function createContactShadowTexture() {
  const canvas = document.createElement("canvas");
  canvas.width = 128;
  canvas.height = 128;
  const context = canvas.getContext("2d");
  if (!context) return null;

  const gradient = context.createRadialGradient(64, 64, 5, 64, 64, 62);
  gradient.addColorStop(0, "rgba(255,255,255,0.72)");
  gradient.addColorStop(0.42, "rgba(255,255,255,0.32)");
  gradient.addColorStop(1, "rgba(255,255,255,0)");
  context.fillStyle = gradient;
  context.fillRect(0, 0, 128, 128);

  const texture = new THREE.CanvasTexture(canvas);
  texture.needsUpdate = true;
  return texture;
}

function createWoodTexture() {
  const canvas = document.createElement("canvas");
  canvas.width = 256;
  canvas.height = 512;
  const context = canvas.getContext("2d");
  if (!context) return null;

  context.fillStyle = "#f4f0e8";
  context.fillRect(0, 0, canvas.width, canvas.height);
  for (let index = 0; index < 38; index += 1) {
    const x = (index / 38) * canvas.width;
    const wave = ((index * 37) % 17) + 2;
    context.beginPath();
    context.moveTo(x, 0);
    context.bezierCurveTo(x + wave, 140, x - wave, 360, x + wave / 2, canvas.height);
    context.strokeStyle = index % 4 === 0 ? "rgba(80,54,30,0.07)" : "rgba(80,54,30,0.035)";
    context.lineWidth = index % 6 === 0 ? 2 : 1;
    context.stroke();
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(2, 1);
  return texture;
}

function disposeModel(group: THREE.Group) {
  const disposedMaterials = new Set<THREE.Material>();
  group.traverse((object) => {
    if (!(object instanceof THREE.Mesh)) return;
    object.geometry.dispose();
    const materials = Array.isArray(object.material) ? object.material : [object.material];
    for (const material of materials) {
      if (disposedMaterials.has(material)) continue;
      disposedMaterials.add(material);
      material.dispose();
    }
  });
}

export async function renderChessPieceAtlas(): Promise<string | null> {
  const atlas = document.createElement("canvas");
  atlas.width = SPRITE_SIZE * ATLAS_COLUMNS;
  atlas.height = SPRITE_SIZE * ATLAS_COLUMNS;
  const context = atlas.getContext("2d");
  if (!context) return null;

  let renderer: THREE.WebGLRenderer;
  try {
    renderer = new THREE.WebGLRenderer({
      alpha: true,
      antialias: true,
      preserveDrawingBuffer: true,
      powerPreference: "low-power",
    });
  } catch (error) {
    console.warn("WebGL indisponible : affichage de secours des pièces activé.", error);
    return null;
  }

  renderer.setSize(SPRITE_SIZE, SPRITE_SIZE, false);
  renderer.setPixelRatio(1);
  renderer.setClearColor(0x000000, 0);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;

  const scene = new THREE.Scene();
  scene.add(new THREE.HemisphereLight(0xfff2d8, 0x241a12, 1.8));
  const keyLight = new THREE.DirectionalLight(0xfff4df, 3.2);
  keyLight.position.set(-3, 5, 4);
  scene.add(keyLight);
  const fillLight = new THREE.DirectionalLight(0xc2d5ff, 1.15);
  fillLight.position.set(3, 2.5, -4);
  scene.add(fillLight);
  const rimLight = new THREE.DirectionalLight(0xffd7a1, 1.35);
  rimLight.position.set(1, 4, 3);
  scene.add(rimLight);

  const shadowTexture = createContactShadowTexture();
  const woodTexture = createWoodTexture();
  let shadow: THREE.Mesh | null = null;
  if (shadowTexture) {
    shadow = new THREE.Mesh(
      new THREE.PlaneGeometry(1.15, 1.15),
      new THREE.MeshBasicMaterial({
        color: 0x17110d,
        alphaMap: shadowTexture,
        transparent: true,
        opacity: 0.42,
        depthWrite: false,
        toneMapped: false,
      }),
    );
    shadow.rotation.x = -Math.PI / 2;
    shadow.position.y = 0.003;
    scene.add(shadow);
  }

  const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 30);
  camera.position.set(3.2, 2.6, 5.1);
  camera.lookAt(0, 0.88, 0);
  camera.updateProjectionMatrix();

  try {
    for (const sprite of SPRITE_LAYOUT) {
      const piece = createChessPieceModel(sprite.color, sprite.type, woodTexture ?? undefined);
      scene.add(piece);
      renderer.render(scene, camera);
      context.drawImage(
        renderer.domElement,
        sprite.column * SPRITE_SIZE,
        sprite.row * SPRITE_SIZE,
        SPRITE_SIZE,
        SPRITE_SIZE,
      );
      scene.remove(piece);
      disposeModel(piece);
    }

    if (typeof atlas.toBlob !== "function") return atlas.toDataURL("image/png");
    const blob = await new Promise<Blob>((resolve, reject) => {
      atlas.toBlob((result) => {
        if (result) resolve(result);
        else reject(new Error("Le navigateur n'a pas pu encoder l'atlas des pièces."));
      }, "image/png");
    });
    return URL.createObjectURL(blob);
  } finally {
    if (shadow) {
      shadow.geometry.dispose();
      const material = Array.isArray(shadow.material) ? shadow.material : [shadow.material];
      for (const item of material) item.dispose();
    }
    renderer.dispose();
    renderer.forceContextLoss();
    if (shadowTexture) shadowTexture.dispose();
    if (woodTexture) woodTexture.dispose();
  }
}

export function chessPieceSpritePosition(color: ChessPieceColor, type: PieceSymbol) {
  const sprite = SPRITE_LAYOUT.find((item) => item.color === color && item.type === type);
  if (!sprite) throw new Error(`Sprite d'échecs introuvable : ${color}-${type}`);
  return {
    backgroundSize: `${ATLAS_COLUMNS * 100}% ${ATLAS_COLUMNS * 100}%`,
    backgroundPosition: `${(sprite.column / (ATLAS_COLUMNS - 1)) * 100}% ${(sprite.row / (ATLAS_COLUMNS - 1)) * 100}%`,
  };
}
