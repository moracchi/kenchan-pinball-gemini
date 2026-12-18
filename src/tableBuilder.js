import * as THREE from '../vendor/three.module.min.js';
import {
  TABLE,
  FLIPPERS,
  SLINGSHOTS,
  BUMPERS,
  NUMBERBLOCKS,
  SOBU_LANES,
  PENCIL_ROLLOVERS,
  HIGHWAY_RAMP,
  KICKBACKS,
  SAVE_POST,
  MOVING_MINECART,
  PENCIL_SPINNER,
  PENCIL_PALETTE,
  buildOuterWalls,
} from './layout.js';
import {
  createMinecraftTextures,
  createNumberblockFaceTexture,
  createNumberBadgeTexture,
  createCornSoupTextures,
  createHighwayTextures,
  createSobuLineTextures,
  createPlayfieldTexture,
  createBackboxBannerTexture,
} from './textures.js';

// Helper: Build a detailed 3D hexagonal colored pencil oriented along local +Y
function createColoredPencilMesh(length, radius, colorHex) {
  const group = new THREE.Group();
  const tipLen = Math.min(length * 0.22, radius * 4.2);
  const bodyLen = Math.max(0.2, length - tipLen);

  // Hexagonal painted wood body
  const bodyGeo = new THREE.CylinderGeometry(radius, radius, bodyLen, 6);
  const bodyMat = new THREE.MeshStandardMaterial({
    color: colorHex,
    roughness: 0.35,
    metalness: 0.1,
    emissive: colorHex,
    emissiveIntensity: 0.14,
  });
  const body = new THREE.Mesh(bodyGeo, bodyMat);
  body.position.y = -tipLen * 0.5;
  group.add(body);

  // Golden end ferrule
  const endGeo = new THREE.CylinderGeometry(radius * 1.02, radius * 1.02, radius * 0.8, 6);
  const endMat = new THREE.MeshStandardMaterial({ color: 0xfacc15, metalness: 0.75, roughness: 0.25 });
  const endCap = new THREE.Mesh(endGeo, endMat);
  endCap.position.y = -length * 0.5 + radius * 0.4;
  group.add(endCap);

  // Sharpened wood cone
  const woodLen = tipLen * 0.65;
  const woodGeo = new THREE.CylinderGeometry(radius * 0.34, radius, woodLen, 6);
  const woodMat = new THREE.MeshStandardMaterial({ color: 0xf3d2a2, roughness: 0.7 });
  const wood = new THREE.Mesh(woodGeo, woodMat);
  wood.position.y = length * 0.5 - tipLen + woodLen * 0.5;
  group.add(wood);

  // Colored graphite lead tip
  const leadLen = tipLen * 0.38;
  const leadGeo = new THREE.ConeGeometry(radius * 0.35, leadLen, 6);
  const leadMat = new THREE.MeshStandardMaterial({
    color: colorHex,
    emissive: colorHex,
    emissiveIntensity: 0.35,
    roughness: 0.3,
  });
  const lead = new THREE.Mesh(leadGeo, leadMat);
  lead.position.y = length * 0.5 - leadLen * 0.5;
  group.add(lead);

  group.userData.bodyMat = bodyMat;
  return group;
}

// Helper: Place a colored pencil lying horizontally along the XZ plane from (x1,z1) to (x2,z2)
function placePencilAlongSegment(x1, z1, x2, z2, y, radius, colorHex) {
  const dx = x2 - x1;
  const dz = z2 - z1;
  const len = Math.hypot(dx, dz);
  const pencil = createColoredPencilMesh(len, radius, colorHex);
  pencil.position.set((x1 + x2) * 0.5, y, (z1 + z2) * 0.5);
  // Rotate local +Y to align with (dx, 0, dz)
  const dir = new THREE.Vector3(dx, 0, dz).normalize();
  pencil.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir);
  return pencil;
}

// Helper: Create sleek tapered flipper mesh
function createFlipperMesh(spec) {
  const group = new THREE.Group();
  const len = spec.length;
  const r0 = spec.baseRadius;
  const r1 = spec.tipRadius;

  // Build extruded 2D capsule shape in XY then rotate to XZ
  const shape = new THREE.Shape();
  shape.absarc(0, 0, r0, Math.PI * 0.5, Math.PI * 1.5, false);
  shape.absarc(len, 0, r1, -Math.PI * 0.5, Math.PI * 0.5, false);
  shape.closePath();

  const extrudeGeo = new THREE.ExtrudeGeometry(shape, {
    depth: 0.85,
    bevelEnabled: true,
    bevelThickness: 0.12,
    bevelSize: 0.08,
    bevelSegments: 2,
  });
  extrudeGeo.rotateX(Math.PI * 0.5);
  extrudeGeo.translate(0, 0.92, 0);

  const mainColor = spec.side === 'left' ? 0x38bdf8 : 0xf43f5e;
  const bodyMat = new THREE.MeshStandardMaterial({
    color: 0xf8fafc,
    roughness: 0.25,
    metalness: 0.35,
  });
  const bodyMesh = new THREE.Mesh(extrudeGeo, bodyMat);
  bodyMesh.castShadow = true;
  group.add(bodyMesh);

  // Glowing neon stripe on top of flipper
  const stripeGeo = new THREE.BoxGeometry(len * 0.82, 0.14, 0.26);
  const stripeMat = new THREE.MeshStandardMaterial({
    color: mainColor,
    emissive: mainColor,
    emissiveIntensity: 0.9,
    roughness: 0.2,
  });
  const stripe = new THREE.Mesh(stripeGeo, stripeMat);
  stripe.position.set(len * 0.48, 1.03, 0);
  group.add(stripe);

  // Pivot hub cap
  const capGeo = new THREE.CylinderGeometry(r0 * 0.65, r0 * 0.65, 1.12, 16);
  const capMat = new THREE.MeshStandardMaterial({
    color: 0xfacc15,
    metalness: 0.8,
    roughness: 0.2,
    emissive: 0xf59e0b,
    emissiveIntensity: 0.3,
  });
  const cap = new THREE.Mesh(capGeo, capMat);
  cap.position.y = 0.56;
  group.add(cap);

  group.position.set(spec.pivotX, 0, spec.pivotZ);
  return group;
}

export class PinballScene {
  constructor(canvas) {
    this.canvas = canvas;
    this.renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: true,
      powerPreference: 'high-performance',
      alpha: false,
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.18;

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x070b1a);
    this.scene.fog = new THREE.FogExp2(0x070b1a, 0.0085);

    this.camera = new THREE.PerspectiveCamera(42, 1, 0.5, 160);
    this.baseCamPos = new THREE.Vector3(-0.6, 36, 29);
    this.baseCamLook = new THREE.Vector3(-0.5, 0, 0.5);
    this.cameraShake = 0;

    // Animated object registries
    this.flipperMeshes = {};
    this.bumperVisuals = {};
    this.numberblockVisuals = {};
    this.sobuLaneVisuals = {};
    this.pencilRolloverVisuals = {};
    this.slingshotVisuals = {};
    this.kickbackVisuals = {};
    this.chaserBulbs = [];
    this.ledRails = [];
    this.steamPuffs = [];
    this.particles = [];
    this.shockwaves = [];
    this.ballMeshes = new Map();

    // Dynamic state
    this.time = 0;
    this.feverMode = false;
    this.reachMode = false;
    this.sobuTrainX = -6;
    this.sobuTrainSpeed = 4.2;
    this.sobuBoostTimer = 0;
    this.etcGateOpen = 0;
    this.nbTenCelebrate = 0;
    this.savePostHeight = 0;
    this.minecartHitAnim = 0;
    this.spinnerAngVel = 1.5;
    this.soupSwirlTimer = 0;

    // Build textures & scene
    this.mcTex = createMinecraftTextures();
    this.soupTex = createCornSoupTextures();
    this.hwTex = createHighwayTextures();
    this.sobuTex = createSobuLineTextures();

    this._setupLights();
    this._buildCabinetAndBoard();
    this._buildBackbox();
    this._buildWallsAndPencilRails();
    this._buildFlippersAndPlunger();
    this._buildSlingshots();
    this._buildMinecraftBumpersAndDecor();
    this._buildCornSoupZone();
    this._buildNumberblocksZone();
    this._buildHighwayZone();
    this._buildSobuLineZone();
    this._buildRolloversAndSaveDevices();
    this._buildNewGimmicks();
    this._initParticlePool();
    this._createBallMaterials();

    this.handleResize();
  }

  _setupLights() {
    const hemi = new THREE.HemisphereLight(0xc7d2fe, 0x1e1b4b, 0.95);
    this.scene.add(hemi);

    const dir = new THREE.DirectionalLight(0xffffff, 1.35);
    dir.position.set(10, 34, 16);
    dir.castShadow = true;
    dir.shadow.mapSize.set(1024, 1024);
    dir.shadow.camera.near = 6;
    dir.shadow.camera.far = 75;
    dir.shadow.camera.left = -18;
    dir.shadow.camera.right = 18;
    dir.shadow.camera.top = 26;
    dir.shadow.camera.bottom = -26;
    dir.shadow.bias = -0.001;
    this.scene.add(dir);

    // Warm Corn Soup glow
    this.soupLight = new THREE.PointLight(0xfbbf24, 2.2, 14);
    this.soupLight.position.set(2.45, 3.2, -3.7);
    this.scene.add(this.soupLight);

    // Cool Minecraft Diamond glow
    this.mcLight = new THREE.PointLight(0x38bdf8, 2.2, 16);
    this.mcLight.position.set(-2.5, 3.8, -8.5);
    this.scene.add(this.mcLight);

    // Dynamic Fever Disco Light
    this.feverLight = new THREE.PointLight(0xff00aa, 0, 42);
    this.feverLight.position.set(0, 12, 0);
    this.scene.add(this.feverLight);

    // Highway ETC purple-green accent
    this.etcLight = new THREE.PointLight(0xa855f7, 2.0, 12);
    this.etcLight.position.set(6.65, 3.4, 1.8);
    this.scene.add(this.etcLight);
  }

  _buildCabinetAndBoard() {
    // Playfield board surface
    const pfTex = createPlayfieldTexture();
    const boardGeo = new THREE.BoxGeometry(TABLE.width, 0.8, TABLE.length);
    const boardMats = [
      new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.5 }),
      new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.5 }),
      new THREE.MeshStandardMaterial({ map: pfTex, roughness: 0.28, metalness: 0.15 }),
      new THREE.MeshStandardMaterial({ color: 0x0f172a }),
      new THREE.MeshStandardMaterial({ color: 0x1e293b }),
      new THREE.MeshStandardMaterial({ color: 0x1e293b }),
    ];
    const board = new THREE.Mesh(boardGeo, boardMats);
    board.position.set(0, -0.4, 0);
    board.receiveShadow = true;
    this.scene.add(board);

    // Arcade outer cabinet frame (left, right, bottom, top)
    const frameMat = new THREE.MeshStandardMaterial({
      color: 0x1e1b4b,
      roughness: 0.35,
      metalness: 0.45,
    });

    const sideGeo = new THREE.BoxGeometry(1.1, 2.8, TABLE.length + 1.8);
    const leftFrame = new THREE.Mesh(sideGeo, frameMat);
    leftFrame.position.set(-TABLE.halfW - 0.55, 0.8, 0);
    leftFrame.castShadow = true;
    leftFrame.receiveShadow = true;
    this.scene.add(leftFrame);

    const rightFrame = new THREE.Mesh(sideGeo, frameMat);
    rightFrame.position.set(TABLE.halfW + 0.55, 0.8, 0);
    rightFrame.castShadow = true;
    rightFrame.receiveShadow = true;
    this.scene.add(rightFrame);

    const endGeo = new THREE.BoxGeometry(TABLE.width + 2.2, 2.8, 1.1);
    const topFrame = new THREE.Mesh(endGeo, frameMat);
    topFrame.position.set(0, 0.8, -TABLE.halfL - 0.55);
    this.scene.add(topFrame);

    const botFrame = new THREE.Mesh(endGeo, frameMat);
    botFrame.position.set(0, 0.5, TABLE.halfL + 0.55);
    this.scene.add(botFrame);

    // Glowing LED Strips running down both side rails
    [-TABLE.halfW + 0.08, TABLE.halfW - 0.08].forEach((xPos, idx) => {
      const stripGeo = new THREE.BoxGeometry(0.18, 0.24, TABLE.length);
      const stripMat = new THREE.MeshStandardMaterial({
        color: idx === 0 ? 0x38bdf8 : 0xfacc15,
        emissive: idx === 0 ? 0x38bdf8 : 0xfacc15,
        emissiveIntensity: 1.4,
      });
      const strip = new THREE.Mesh(stripGeo, stripMat);
      strip.position.set(xPos, 2.18, 0);
      this.scene.add(strip);
      this.ledRails.push(stripMat);
    });

    // Decorative Rainbow Colored Pencils mounted along outer left & right cabinet tops!
    PENCIL_PALETTE.forEach((col, i) => {
      const pL = createColoredPencilMesh(4.4, 0.34, col);
      pL.position.set(-TABLE.halfW - 0.55, 2.55, -13 + i * 4.5);
      pL.rotation.x = Math.PI * 0.5;
      this.scene.add(pL);

      const pR = createColoredPencilMesh(4.4, 0.34, PENCIL_PALETTE[6 - i]);
      pR.position.set(TABLE.halfW + 0.55, 2.55, -13 + i * 4.5);
      pR.rotation.x = Math.PI * 0.5;
      this.scene.add(pR);
    });

    // Subtle starry background dots outside table for arcade depth
    const starCount = 120;
    const starPositions = new Float32Array(starCount * 3);
    for (let i = 0; i < starCount; i++) {
      const side = i % 2 === 0 ? -1 : 1;
      starPositions[i * 3] = side * (16 + Math.random() * 28);
      starPositions[i * 3 + 1] = -8 + Math.random() * 22;
      starPositions[i * 3 + 2] = -32 + Math.random() * 64;
    }
    const starGeo = new THREE.BufferGeometry();
    starGeo.setAttribute('position', new THREE.BufferAttribute(starPositions, 3));
    const starMat = new THREE.PointsMaterial({ color: 0x93c5fd, size: 0.35, transparent: true, opacity: 0.7 });
    this.scene.add(new THREE.Points(starGeo, starMat));
  }

  _buildBackbox() {
    const group = new THREE.Group();
    group.position.set(0, 6.2, -TABLE.halfL - 1.5);

    const boxGeo = new THREE.BoxGeometry(25.2, 8.2, 2.2);
    const boxMat = new THREE.MeshStandardMaterial({ color: 0x17153b, roughness: 0.4, metalness: 0.4 });
    const box = new THREE.Mesh(boxGeo, boxMat);
    group.add(box);

    // Illuminated Title Marquee Banner ("けんちゃんピンボール GEMINI")
    const bannerTex = createBackboxBannerTexture();
    const bannerGeo = new THREE.PlaneGeometry(23.2, 5.8);
    const bannerMat = new THREE.MeshStandardMaterial({
      map: bannerTex,
      emissiveMap: bannerTex,
      emissive: new THREE.Color(0xffffff),
      emissiveIntensity: 0.55,
      roughness: 0.25,
    });
    const banner = new THREE.Mesh(bannerGeo, bannerMat);
    banner.position.set(0, 0.4, 1.15);
    group.add(banner);
    this.bannerMat = bannerMat;

    // 22 Arcade Chaser Bulbs bordering the backbox!
    const bulbGeo = new THREE.SphereGeometry(0.32, 10, 10);
    for (let i = 0; i < 12; i++) {
      const x = -11.5 + (i / 11) * 23;
      [3.6, -2.9].forEach((y) => {
        const mat = new THREE.MeshStandardMaterial({
          color: 0xfef08a,
          emissive: 0xfacc15,
          emissiveIntensity: 1.2,
        });
        const m = new THREE.Mesh(bulbGeo, mat);
        m.position.set(x, y, 1.25);
        group.add(m);
        this.chaserBulbs.push({ mat, idx: this.chaserBulbs.length });
      });
    }

    this.scene.add(group);
  }

  _buildWallsAndPencilRails() {
    const wallSegments = buildOuterWalls();
    const metalWallMat = new THREE.MeshStandardMaterial({
      color: 0x64748b,
      metalness: 0.65,
      roughness: 0.3,
    });
    const dividerMat = new THREE.MeshStandardMaterial({
      color: 0xfacc15,
      metalness: 0.5,
      roughness: 0.3,
      emissive: 0xca8a04,
      emissiveIntensity: 0.18,
    });
    const hwGuideMat = new THREE.MeshStandardMaterial({
      color: 0x22c55e,
      metalness: 0.4,
      roughness: 0.3,
      emissive: 0x16a34a,
      emissiveIntensity: 0.3,
    });

    wallSegments.forEach((seg) => {
      if (seg.kind === 'pencilRail') {
        const col = PENCIL_PALETTE[seg.colorIndex % PENCIL_PALETTE.length];
        const pencil = placePencilAlongSegment(seg.x1, seg.z1, seg.x2, seg.z2, 0.58, 0.3, col);
        pencil.castShadow = true;
        this.scene.add(pencil);
        return;
      }

      const dx = seg.x2 - seg.x1;
      const dz = seg.z2 - seg.z1;
      const len = Math.hypot(dx, dz);
      const angle = Math.atan2(dx, dz);
      const height = seg.kind === 'arch' ? 1.5 : 1.3;
      const thick = seg.kind === 'divider' ? 0.3 : 0.36;

      const geo = new THREE.BoxGeometry(thick, height, len + 0.15);
      const mat = seg.kind === 'divider' ? dividerMat : seg.kind === 'highwayGuide' ? hwGuideMat : metalWallMat;
      const mesh = new THREE.Mesh(geo, mat);
      mesh.position.set((seg.x1 + seg.x2) * 0.5, height * 0.5, (seg.z1 + seg.z2) * 0.5);
      mesh.rotation.y = angle;
      mesh.castShadow = true;
      this.scene.add(mesh);
    });

    // Plunger one-way flapper gate visual at top of divider
    const gateGeo = new THREE.BoxGeometry(0.16, 1.1, 2.2);
    const gateMat = new THREE.MeshStandardMaterial({
      color: 0x38bdf8,
      emissive: 0x0284c7,
      emissiveIntensity: 0.6,
      transparent: true,
      opacity: 0.55,
    });
    const gateMesh = new THREE.Mesh(gateGeo, gateMat);
    gateMesh.position.set(9.2, 0.65, -13.6);
    gateMesh.rotation.y = 0.25;
    this.scene.add(gateMesh);
  }

  _buildFlippersAndPlunger() {
    FLIPPERS.forEach((spec) => {
      const mesh = createFlipperMesh(spec);
      mesh.rotation.y = -spec.restAngle;
      this.scene.add(mesh);
      this.flipperMeshes[spec.id] = mesh;
    });

    // Plunger rod & spring in right launch lane
    this.plungerGroup = new THREE.Group();
    const headGeo = new THREE.CylinderGeometry(0.62, 0.62, 0.6, 16);
    headGeo.rotateX(Math.PI * 0.5);
    const headMat = new THREE.MeshStandardMaterial({
      color: 0xef4444,
      emissive: 0xdc2626,
      emissiveIntensity: 0.45,
      roughness: 0.25,
    });
    const head = new THREE.Mesh(headGeo, headMat);
    head.position.set(0, 0.62, 0);
    this.plungerGroup.add(head);

    const rodGeo = new THREE.CylinderGeometry(0.2, 0.2, 2.4, 10);
    rodGeo.rotateX(Math.PI * 0.5);
    const rodMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, metalness: 0.85, roughness: 0.2 });
    const rod = new THREE.Mesh(rodGeo, rodMat);
    rod.position.set(0, 0.62, 1.4);
    this.plungerGroup.add(rod);

    // Decorative coiled rings
    for (let i = 0; i < 4; i++) {
      const ringGeo = new THREE.TorusGeometry(0.42, 0.08, 8, 16);
      const ring = new THREE.Mesh(ringGeo, rodMat);
      ring.position.set(0, 0.62, 0.65 + i * 0.45);
      this.plungerGroup.add(ring);
    }

    this.plungerGroup.position.set(TABLE.plungerCenterX, 0, TABLE.plungerRestZ + 0.95);
    this.scene.add(this.plungerGroup);
  }

  _buildSlingshots() {
    SLINGSHOTS.forEach((sl) => {
      const group = new THREE.Group();
      const col = PENCIL_PALETTE[sl.colorIndex];

      // 3 colored pencils forming the slingshot triangle!
      const p01 = placePencilAlongSegment(sl.v0.x, sl.v0.z, sl.v1.x, sl.v1.z, 0.62, 0.28, col);
      const p12 = placePencilAlongSegment(sl.v1.x, sl.v1.z, sl.v2.x, sl.v2.z, 0.62, 0.24, PENCIL_PALETTE[(sl.colorIndex + 1) % 7]);
      const p20 = placePencilAlongSegment(sl.v2.x, sl.v2.z, sl.v0.x, sl.v0.z, 0.62, 0.24, PENCIL_PALETTE[(sl.colorIndex + 2) % 7]);
      group.add(p01, p12, p20);

      // Glowing inner triangle plate
      const shape = new THREE.Shape();
      shape.moveTo(sl.v0.x, -sl.v0.z);
      shape.lineTo(sl.v1.x, -sl.v1.z);
      shape.lineTo(sl.v2.x, -sl.v2.z);
      shape.closePath();
      const plateGeo = new THREE.ShapeGeometry(shape);
      plateGeo.rotateX(-Math.PI * 0.5);
      const plateMat = new THREE.MeshStandardMaterial({
        color: col,
        emissive: col,
        emissiveIntensity: 0.45,
        roughness: 0.3,
      });
      const plate = new THREE.Mesh(plateGeo, plateMat);
      plate.position.y = 0.85;
      group.add(plate);

      // Corner neon posts
      const postGeo = new THREE.CylinderGeometry(0.32, 0.36, 1.05, 12);
      const postMat = new THREE.MeshStandardMaterial({ color: 0xfef08a, emissive: 0xf59e0b, emissiveIntensity: 0.5 });
      [sl.v0, sl.v1, sl.v2].forEach((v) => {
        const post = new THREE.Mesh(postGeo, postMat);
        post.position.set(v.x, 0.52, v.z);
        group.add(post);
      });

      this.scene.add(group);
      this.slingshotVisuals[sl.id] = { plateMat, flash: 0 };
    });
  }

  _buildMinecraftBumpersAndDecor() {
    // 3 Minecraft Voxel Pop Bumpers
    BUMPERS.filter((b) => b.motif === 'minecraft').forEach((b) => {
      const group = new THREE.Group();
      group.position.set(b.x, 0, b.z);

      // Glowing cylindrical bumper ring base (matches physics collision circle)
      const baseGeo = new THREE.CylinderGeometry(b.radius * 0.96, b.radius, 0.65, 24);
      const baseMat = new THREE.MeshStandardMaterial({
        color: b.color,
        emissive: b.color,
        emissiveIntensity: 0.55,
        roughness: 0.25,
      });
      const base = new THREE.Mesh(baseGeo, baseMat);
      base.position.y = 0.33;
      base.castShadow = true;
      group.add(base);

      // Voxel cube crown on top!
      const cubeSize = b.radius * 1.48;
      const cubeGeo = new THREE.BoxGeometry(cubeSize, cubeSize, cubeSize);
      let cubeMats;
      if (b.kind === 'diamond') {
        cubeMats = new THREE.MeshStandardMaterial({
          map: this.mcTex.diamond,
          emissive: 0x0ea5e9,
          emissiveIntensity: 0.22,
          roughness: 0.35,
        });
      } else if (b.kind === 'tnt') {
        const sideM = new THREE.MeshStandardMaterial({ map: this.mcTex.tntSide, roughness: 0.45 });
        const topM = new THREE.MeshStandardMaterial({ map: this.mcTex.tntTop, roughness: 0.45 });
        cubeMats = [sideM, sideM, topM, topM, sideM, sideM];
      } else {
        // Creeper face on front + grass top!
        const grassTop = new THREE.MeshStandardMaterial({ map: this.mcTex.grassTop, roughness: 0.5 });
        const grassSide = new THREE.MeshStandardMaterial({ map: this.mcTex.grassSide, roughness: 0.5 });
        const creeperM = new THREE.MeshStandardMaterial({ map: this.mcTex.creeper, roughness: 0.4 });
        cubeMats = [creeperM, creeperM, grassTop, grassSide, creeperM, creeperM];
      }

      const cube = new THREE.Mesh(cubeGeo, cubeMats);
      cube.position.y = 0.62 + cubeSize * 0.5;
      cube.castShadow = true;
      group.add(cube);

      this.scene.add(group);
      this.bumperVisuals[b.id] = {
        group,
        cube,
        baseMat,
        hitAnim: 0,
        baseColor: b.color,
      };
    });

    // Decorative Minecraft Voxel Terrain + Tree + Torch outside top-left corner!
    const mcDecor = new THREE.Group();
    mcDecor.position.set(-13.8, 0.5, -16.5);
    const grassMats = [
      new THREE.MeshStandardMaterial({ map: this.mcTex.grassSide }),
      new THREE.MeshStandardMaterial({ map: this.mcTex.grassSide }),
      new THREE.MeshStandardMaterial({ map: this.mcTex.grassTop }),
      new THREE.MeshStandardMaterial({ map: this.mcTex.grassSide }),
      new THREE.MeshStandardMaterial({ map: this.mcTex.grassSide }),
      new THREE.MeshStandardMaterial({ map: this.mcTex.grassSide }),
    ];
    const blockGeo = new THREE.BoxGeometry(1.6, 1.6, 1.6);
    [[0, 0, 0], [0, 0, 1.6], [0, 1.6, 0]].forEach(([x, y, z]) => {
      const m = new THREE.Mesh(blockGeo, grassMats);
      m.position.set(x, y, z);
      mcDecor.add(m);
    });
    // Gold & Diamond stacked blocks on right upper ledge
    const goldBlock = new THREE.Mesh(blockGeo, new THREE.MeshStandardMaterial({ map: this.mcTex.gold, metalness: 0.5, roughness: 0.25 }));
    goldBlock.position.set(27.6, 0.8, 1.6);
    mcDecor.add(goldBlock);
    const diaBlock = new THREE.Mesh(blockGeo, new THREE.MeshStandardMaterial({ map: this.mcTex.diamond, emissive: 0x38bdf8, emissiveIntensity: 0.2 }));
    diaBlock.position.set(27.6, 2.4, 1.6);
    mcDecor.add(diaBlock);

    // Cute Voxel Tree on left grass ledge
    const trunkGeo = new THREE.BoxGeometry(0.85, 2.8, 0.85);
    const trunk = new THREE.Mesh(trunkGeo, new THREE.MeshStandardMaterial({ color: 0x78350f, roughness: 0.85 }));
    trunk.position.set(0, 3.6, 0);
    mcDecor.add(trunk);
    const leafGeo = new THREE.BoxGeometry(2.6, 2.0, 2.6);
    const leaf = new THREE.Mesh(leafGeo, new THREE.MeshStandardMaterial({ map: this.mcTex.grassTop, roughness: 0.7 }));
    leaf.position.set(0, 5.4, 0);
    mcDecor.add(leaf);

    this.scene.add(mcDecor);
  }

  _buildCornSoupZone() {
    const b = BUMPERS.find((x) => x.id === 'corn_soup');
    const group = new THREE.Group();
    group.position.set(b.x, 0, b.z);

    // Glowing saucer plate under the mug
    const saucerGeo = new THREE.CylinderGeometry(b.radius * 1.04, b.radius * 1.08, 0.25, 28);
    const saucerMat = new THREE.MeshStandardMaterial({
      color: 0xfef08a,
      emissive: 0xf59e0b,
      emissiveIntensity: 0.55,
      roughness: 0.25,
    });
    const saucer = new THREE.Mesh(saucerGeo, saucerMat);
    saucer.position.y = 0.13;
    group.add(saucer);

    // Warm Ceramic Mug Body
    const mugGeo = new THREE.CylinderGeometry(b.radius * 0.92, b.radius * 0.82, 2.0, 28, 1, false);
    const mugSideMat = new THREE.MeshStandardMaterial({ map: this.soupTex.mug, roughness: 0.28 });
    const mugTopMat = new THREE.MeshStandardMaterial({ color: 0xfffbeb, roughness: 0.25 });
    const mug = new THREE.Mesh(mugGeo, [mugSideMat, mugTopMat, mugTopMat]);
    mug.position.y = 1.15;
    mug.castShadow = true;
    group.add(mug);

    // Mug Handle (decorative torus on upper right side, above ball height)
    const handleGeo = new THREE.TorusGeometry(0.68, 0.17, 10, 18, Math.PI * 1.15);
    const handleMat = new THREE.MeshStandardMaterial({ color: 0xf97316, roughness: 0.3 });
    const handle = new THREE.Mesh(handleGeo, handleMat);
    handle.position.set(b.radius * 0.88, 1.4, 0);
    handle.rotation.z = -Math.PI * 0.57;
    group.add(handle);

    // Creamy Golden Corn Soup Surface Disc inside top rim
    const soupGeo = new THREE.CircleGeometry(b.radius * 0.84, 28);
    soupGeo.rotateX(-Math.PI * 0.5);
    const soupMat = new THREE.MeshStandardMaterial({
      map: this.soupTex.soup,
      emissive: 0xfbbf24,
      emissiveIntensity: 0.25,
      roughness: 0.15,
    });
    const soup = new THREE.Mesh(soupGeo, soupMat);
    soup.position.y = 2.18;
    group.add(soup);

    // Floating 3D Corn Kernels & Croutons bobbing on top!
    const floatingGroup = new THREE.Group();
    floatingGroup.position.y = 2.24;
    const cornGeo = new THREE.SphereGeometry(0.18, 10, 8);
    cornGeo.scale(1.25, 0.7, 0.9);
    const cornMat = new THREE.MeshStandardMaterial({ color: 0xfde047, emissive: 0xeab308, emissiveIntensity: 0.25, roughness: 0.2 });
    const croutonGeo = new THREE.BoxGeometry(0.28, 0.2, 0.28);
    const croutonMat = new THREE.MeshStandardMaterial({ color: 0xd97706, roughness: 0.8 });

    for (let i = 0; i < 6; i++) {
      const ang = (i / 6) * Math.PI * 2;
      const dist = 0.52 + (i % 2) * 0.35;
      const kernel = new THREE.Mesh(cornGeo, cornMat);
      kernel.position.set(Math.cos(ang) * dist, 0, Math.sin(ang) * dist);
      floatingGroup.add(kernel);
    }
    for (let i = 0; i < 3; i++) {
      const ang = i * 2.1 + 0.5;
      const cr = new THREE.Mesh(croutonGeo, croutonMat);
      cr.position.set(Math.cos(ang) * 0.45, 0.04, Math.sin(ang) * 0.45);
      cr.rotation.y = ang;
      floatingGroup.add(cr);
    }
    group.add(floatingGroup);

    // Rising Soft White Steam Puffs above the hot corn soup!
    const steamGeo = new THREE.SphereGeometry(0.38, 10, 10);
    for (let i = 0; i < 6; i++) {
      const steamMat = new THREE.MeshStandardMaterial({
        color: 0xffffff,
        transparent: true,
        opacity: 0.42,
        roughness: 1,
        depthWrite: false,
      });
      const puff = new THREE.Mesh(steamGeo, steamMat);
      puff.position.set((Math.random() - 0.5) * 1.1, 2.5 + i * 0.45, (Math.random() - 0.5) * 1.1);
      group.add(puff);
      this.steamPuffs.push({ mesh: puff, phase: i * 1.05, mat: steamMat });
    }

    this.scene.add(group);
    this.bumperVisuals[b.id] = {
      group,
      cube: floatingGroup,
      baseMat: saucerMat,
      soupMat,
      hitAnim: 0,
      baseColor: b.color,
    };
  }

  _buildNumberblocksZone() {
    NUMBERBLOCKS.forEach((nb) => {
      const group = new THREE.Group();
      group.position.set(nb.x, 0, nb.z);

      const blockSize = 0.72;
      const faceTex = createNumberblockFaceTexture(nb.num, nb.color);
      const bodyMat = new THREE.MeshStandardMaterial({
        color: nb.hex,
        emissive: nb.hex,
        emissiveIntensity: 0.16,
        roughness: 0.3,
      });
      const faceMat = new THREE.MeshStandardMaterial({
        map: faceTex,
        emissive: nb.hex,
        emissiveIntensity: 0.15,
        roughness: 0.25,
      });

      const stack = new THREE.Group();
      const blockGeo = new THREE.BoxGeometry(blockSize, blockSize, blockSize);
      // Stack `nb.num` cute vertical blocks (scaled gently so 5 is tall and proud without blocking camera!)
      const hStep = blockSize * 0.82;
      for (let i = 0; i < nb.num; i++) {
        const isTop = i === nb.num - 1;
        const mats = isTop ? [faceMat, bodyMat, bodyMat, bodyMat, faceMat, bodyMat] : bodyMat;
        const bMesh = new THREE.Mesh(blockGeo, mats);
        bMesh.scale.y = 0.8;
        bMesh.position.y = 0.35 + i * hStep;
        bMesh.castShadow = true;
        stack.add(bMesh);
      }
      group.add(stack);

      // Floating Numberling Badge above character's head
      const badgeTex = createNumberBadgeTexture(nb.num, nb.color);
      const badgeGeo = new THREE.PlaneGeometry(0.95, 0.95);
      const badgeMat = new THREE.MeshBasicMaterial({ map: badgeTex, transparent: true, side: THREE.DoubleSide });
      const badge = new THREE.Mesh(badgeGeo, badgeMat);
      badge.position.set(0.25, 0.95 + nb.num * hStep, 0);
      badge.rotation.x = -0.65;
      group.add(badge);

      // Glowing indicator pad on playfield in front of block
      const padGeo = new THREE.CircleGeometry(0.55, 16);
      padGeo.rotateX(-Math.PI * 0.5);
      const padMat = new THREE.MeshStandardMaterial({
        color: nb.hex,
        emissive: nb.hex,
        emissiveIntensity: 0.2,
      });
      const pad = new THREE.Mesh(padGeo, padMat);
      pad.position.set(0.85, 0.04, 0);
      group.add(pad);

      this.scene.add(group);
      this.numberblockVisuals[nb.id] = {
        group,
        stack,
        badge,
        bodyMat,
        faceMat,
        padMat,
        lit: false,
        jumpAnim: 0,
      };
    });

    // Giant Numberblock "10" Rocket Statue perched proudly on left cabinet ledge!
    const tenGroup = new THREE.Group();
    tenGroup.position.set(-13.15, 0.8, 1.8);
    const whiteMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      emissive: 0xef4444,
      emissiveIntensity: 0.14,
      roughness: 0.25,
    });
    const tenFaceTex = createNumberblockFaceTexture(10, '#ffffff', '#ef4444');
    const tenFaceMat = new THREE.MeshStandardMaterial({ map: tenFaceTex, roughness: 0.25 });
    const unitGeo = new THREE.BoxGeometry(0.95, 0.72, 0.95);

    // 2x5 tower of white red-bordered blocks = 10!
    for (let row = 0; row < 5; row++) {
      for (let col = 0; col < 2; col++) {
        const isFace = row === 4 && col === 1;
        const m = new THREE.Mesh(unitGeo, isFace ? [tenFaceMat, whiteMat, whiteMat, whiteMat, tenFaceMat, whiteMat] : whiteMat);
        m.position.set(col * 0.98 - 0.49, row * 0.76, 0);
        tenGroup.add(m);
      }
    }
    const tenBadge = new THREE.Mesh(
      new THREE.PlaneGeometry(1.6, 1.6),
      new THREE.MeshBasicMaterial({ map: createNumberBadgeTexture(10, '#ef4444'), transparent: true, side: THREE.DoubleSide })
    );
    tenBadge.position.set(0, 4.6, 0.2);
    tenBadge.rotation.x = -0.5;
    tenGroup.add(tenBadge);

    this.scene.add(tenGroup);
    this.nbTenGroup = tenGroup;
    this.nbTenMat = whiteMat;
  }

  _buildHighwayZone() {
    // 1. Elevated 3D Expressway Deck along HIGHWAY_RAMP.waypoints
    const pts = HIGHWAY_RAMP.waypoints.map((p) => new THREE.Vector3(p.x, p.y - 0.55, p.z));
    this.highwayCurve = new THREE.CatmullRomCurve3(pts, false, 'catmullrom', 0.35);

    // Build custom ribbon road geometry along spline so it stays flat horizontally!
    const segs = 72;
    const roadHalfW = 0.88;
    const positions = [];
    const uvs = [];
    const indices = [];

    for (let i = 0; i <= segs; i++) {
      const t = i / segs;
      const p = this.highwayCurve.getPoint(t);
      const tangent = this.highwayCurve.getTangent(t);
      const right = new THREE.Vector3(-tangent.z, 0, tangent.x).normalize();

      const leftPt = p.clone().addScaledVector(right, -roadHalfW);
      const rightPt = p.clone().addScaledVector(right, roadHalfW);

      positions.push(leftPt.x, leftPt.y, leftPt.z);
      positions.push(rightPt.x, rightPt.y, rightPt.z);
      uvs.push(0, t * 8);
      uvs.push(1, t * 8);

      if (i < segs) {
        const a = i * 2;
        const b = a + 1;
        const c = a + 2;
        const d = a + 3;
        indices.push(a, c, b, b, c, d);
      }
    }

    const roadGeo = new THREE.BufferGeometry();
    roadGeo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    roadGeo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    roadGeo.setIndex(indices);
    roadGeo.computeVertexNormals();

    const roadMat = new THREE.MeshStandardMaterial({
      map: this.hwTex.road,
      roughness: 0.65,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.88,
    });
    const roadMesh = new THREE.Mesh(roadGeo, roadMat);
    this.scene.add(roadMesh);

    // Glowing neon side guardrails along the highway ramp
    [-roadHalfW, roadHalfW].forEach((offset) => {
      const railPts = [];
      for (let i = 0; i <= 48; i++) {
        const t = i / 48;
        const p = this.highwayCurve.getPoint(t);
        const tan = this.highwayCurve.getTangent(t);
        const r = new THREE.Vector3(-tan.z, 0, tan.x).normalize();
        railPts.push(p.clone().addScaledVector(r, offset).add(new THREE.Vector3(0, 0.32, 0)));
      }
      const railCurve = new THREE.CatmullRomCurve3(railPts);
      const tubeGeo = new THREE.TubeGeometry(railCurve, 48, 0.08, 6, false);
      const tubeMat = new THREE.MeshStandardMaterial({
        color: 0xfacc15,
        emissive: 0xeab308,
        emissiveIntensity: 0.65,
        metalness: 0.6,
        roughness: 0.25,
      });
      this.scene.add(new THREE.Mesh(tubeGeo, tubeMat));
    });

    // Support pillars under elevated sections
    const pillarMat = new THREE.MeshStandardMaterial({ color: 0x64748b, metalness: 0.5, roughness: 0.4 });
    [0.24, 0.42, 0.62, 0.8].forEach((t) => {
      const p = this.highwayCurve.getPoint(t);
      if (p.y > 0.8) {
        const pilGeo = new THREE.CylinderGeometry(0.18, 0.22, p.y, 8);
        const pil = new THREE.Mesh(pilGeo, pillarMat);
        pil.position.set(p.x, p.y * 0.5, p.z);
        this.scene.add(pil);
      }
    });

    // 2. Iconic Purple & Green ETC Gate at entrance (6.65, 1.8)
    const etcGroup = new THREE.Group();
    etcGroup.position.set(HIGHWAY_RAMP.entryX, 0, HIGHWAY_RAMP.entryZ);

    const etcPillarMat = new THREE.MeshStandardMaterial({
      color: 0x6d28d9,
      emissive: 0x7c3aed,
      emissiveIntensity: 0.55,
      roughness: 0.3,
    });
    [-1.4, 1.4].forEach((px) => {
      const p = new THREE.Mesh(new THREE.BoxGeometry(0.36, 3.2, 0.45), etcPillarMat);
      p.position.set(px, 1.6, 0);
      etcGroup.add(p);
    });

    // Overhead Expressway Green Signboard ("ETC専用 / けんちゃんIC / FEVER方面")
    const signBoard = new THREE.Mesh(
      new THREE.BoxGeometry(4.6, 1.72, 0.24),
      [
        etcPillarMat, etcPillarMat, etcPillarMat, etcPillarMat,
        new THREE.MeshStandardMaterial({ map: this.hwTex.sign, emissiveMap: this.hwTex.sign, emissive: 0xffffff, emissiveIntensity: 0.35 }),
        etcPillarMat,
      ]
    );
    signBoard.position.set(0, 3.65, 0);
    signBoard.rotation.x = -0.25;
    etcGroup.add(signBoard);

    // Animated ETC Barrier Arm (flips UP when ball blasts through!)
    this.etcBarPivot = new THREE.Group();
    this.etcBarPivot.position.set(-1.25, 1.35, 0.2);
    const barGeo = new THREE.BoxGeometry(2.35, 0.16, 0.16);
    barGeo.translate(1.175, 0, 0);
    const barMat = new THREE.MeshStandardMaterial({
      color: 0xfef08a,
      emissive: 0xfacc15,
      emissiveIntensity: 0.85,
    });
    this.etcBarPivot.add(new THREE.Mesh(barGeo, barMat));
    etcGroup.add(this.etcBarPivot);

    // Glowing floor chevron arrow pad at ETC entrance
    const padGeo = new THREE.PlaneGeometry(2.1, 2.2);
    padGeo.rotateX(-Math.PI * 0.5);
    this.etcPadMat = new THREE.MeshStandardMaterial({
      color: 0x22c55e,
      emissive: 0x22c55e,
      emissiveIntensity: 0.75,
      transparent: true,
      opacity: 0.65,
    });
    const etcPad = new THREE.Mesh(padGeo, this.etcPadMat);
    etcPad.position.set(0, 0.05, 0.2);
    etcGroup.add(etcPad);

    this.scene.add(etcGroup);
  }

  _buildSobuLineZone() {
    // 1. Elevated Steel Railway Viaduct spanning across the top of the table (prominently visible below top HUD!)
    const bridgeGroup = new THREE.Group();
    bridgeGroup.position.set(0, 3.85, -17.8);

    const steelMat = new THREE.MeshStandardMaterial({ color: 0x475569, metalness: 0.75, roughness: 0.35 });
    const deck = new THREE.Mesh(new THREE.BoxGeometry(27, 0.35, 2.5), steelMat);
    bridgeGroup.add(deck);

    // Metallic train rails
    const railMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, metalness: 0.9, roughness: 0.2 });
    [-0.62, 0.62].forEach((rz) => {
      const rail = new THREE.Mesh(new THREE.BoxGeometry(27, 0.14, 0.12), railMat);
      rail.position.set(0, 0.24, rz);
      bridgeGroup.add(rail);
    });

    // Yellow Sobu Line safety bridge fence
    const yellowFenceMat = new THREE.MeshStandardMaterial({
      color: 0xffd400,
      emissive: 0xeab308,
      emissiveIntensity: 0.45,
      roughness: 0.3,
    });
    const frontRail = new THREE.Mesh(new THREE.BoxGeometry(27, 0.24, 0.14), yellowFenceMat);
    frontRail.position.set(0, 0.72, 1.2);
    bridgeGroup.add(frontRail);

    // Bridge truss pillars
    for (let x = -12; x <= 12; x += 6) {
      const col = new THREE.Mesh(new THREE.BoxGeometry(0.42, 3.85, 0.42), steelMat);
      col.position.set(x, -1.92, -0.9);
      bridgeGroup.add(col);
    }

    // JR East Sobu Line Station Sign ("けんちゃん駅") tilted clearly toward player camera!
    const stationSign = new THREE.Mesh(
      new THREE.BoxGeometry(6.6, 1.85, 0.22),
      [
        steelMat, steelMat, steelMat, steelMat,
        new THREE.MeshStandardMaterial({ map: this.sobuTex.station, emissiveMap: this.sobuTex.station, emissive: 0xffffff, emissiveIntensity: 0.32 }),
        steelMat,
      ]
    );
    stationSign.position.set(-1.1, 2.15, -1.15);
    stationSign.rotation.x = -0.32;
    bridgeGroup.add(stationSign);

    this.scene.add(bridgeGroup);

    // 2. 3-Car Animated JR Sobu Line E231 Canary Yellow Train!
    this.sobuTrain = new THREE.Group();
    this.sobuTrain.position.set(-4, 4.72, -17.8);

    const sideMat = new THREE.MeshStandardMaterial({ map: this.sobuTex.side, roughness: 0.28, metalness: 0.4 });
    const frontMat = new THREE.MeshStandardMaterial({ map: this.sobuTex.front, roughness: 0.28, metalness: 0.35 });
    const roofMat = new THREE.MeshStandardMaterial({ color: 0xcbd5e1, metalness: 0.5, roughness: 0.4 });
    const underMat = new THREE.MeshStandardMaterial({ color: 0x1e293b });

    const carW = 4.6;
    const carH = 1.48;
    const carD = 1.42;

    for (let i = 0; i < 3; i++) {
      const car = new THREE.Mesh(
        new THREE.BoxGeometry(carW, carH, carD),
        [frontMat, frontMat, roofMat, underMat, sideMat, sideMat]
      );
      car.position.x = (i - 1) * (carW + 0.28);
      car.castShadow = true;
      this.sobuTrain.add(car);

      // Rooftop AC unit
      const ac = new THREE.Mesh(new THREE.BoxGeometry(1.8, 0.22, 0.8), roofMat);
      ac.position.set(car.position.x, carH * 0.5 + 0.11, 0);
      this.sobuTrain.add(ac);

      // Pantograph on middle car
      if (i === 1) {
        const panto = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.45, 0.6), steelMat);
        panto.position.set(car.position.x, carH * 0.5 + 0.32, 0);
        this.sobuTrain.add(panto);
      }
    }

    // Glowing headlight on train nose
    const headLight = new THREE.PointLight(0xffd400, 2.5, 10);
    headLight.position.set(7.6, 0.2, 0.6);
    this.sobuTrain.add(headLight);
    this.sobuTrainLight = headLight;

    this.scene.add(this.sobuTrain);
  }

  _buildRolloversAndSaveDevices() {
    // 1. Top Sobu Line Rollover Lanes (3 glowing canary-yellow station buttons)
    SOBU_LANES.forEach((lane) => {
      const geo = new THREE.CylinderGeometry(0.65, 0.72, 0.12, 16);
      const mat = new THREE.MeshStandardMaterial({
        color: 0xffd400,
        emissive: 0xffd400,
        emissiveIntensity: 0.25,
        roughness: 0.25,
      });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.position.set(lane.x, 0.06, lane.z);
      this.scene.add(mesh);
      this.sobuLaneVisuals[lane.id] = { mesh, mat, lit: false };
    });

    // 2. 7 Rainbow Colored Pencil Rollover Stars
    PENCIL_ROLLOVERS.forEach((pr) => {
      const geo = new THREE.CylinderGeometry(0.58, 0.62, 0.1, 6);
      const mat = new THREE.MeshStandardMaterial({
        color: pr.color,
        emissive: pr.color,
        emissiveIntensity: 0.25,
        roughness: 0.2,
      });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.position.set(pr.x, 0.05, pr.z);
      this.scene.add(mesh);
      this.pencilRolloverVisuals[pr.id] = { mesh, mat, lit: false, color: pr.color };
    });

    // 3. Outlane Auto-Kickback Pads (Left = TNT save, Right = ETC save)
    KICKBACKS.forEach((kb) => {
      const geo = new THREE.BoxGeometry(1.5, 0.18, 1.2);
      const col = kb.side === 'left' ? 0xef4444 : 0x8b5cf6;
      const mat = new THREE.MeshStandardMaterial({
        color: col,
        emissive: col,
        emissiveIntensity: 0.9,
      });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.position.set(kb.x, 0.09, kb.z);
      this.scene.add(mesh);
      this.kickbackVisuals[kb.id] = { mesh, mat, active: true };
    });

    // 4. Center Pop-up Save Post (Golden Minecraft Shield Column between flippers!)
    const postGeo = new THREE.CylinderGeometry(SAVE_POST.radius, SAVE_POST.radius * 1.05, 1.35, 16);
    this.savePostMat = new THREE.MeshStandardMaterial({
      map: this.mcTex.gold,
      color: 0xfef08a,
      emissive: 0xf59e0b,
      emissiveIntensity: 0.85,
      metalness: 0.5,
      roughness: 0.2,
    });
    this.savePostMesh = new THREE.Mesh(postGeo, this.savePostMat);
    this.savePostMesh.position.set(SAVE_POST.x, -0.7, SAVE_POST.z);
    this.scene.add(this.savePostMesh);
  }

  _buildNewGimmicks() {
    // 1. Moving Minecraft Gold & Diamond Minecart on mini railway track across open center!
    const trackLen = MOVING_MINECART.amplitude * 2 + 1.8;
    const trackGroup = new THREE.Group();
    trackGroup.position.set(MOVING_MINECART.centerX, 0.03, MOVING_MINECART.z);

    const railMat = new THREE.MeshStandardMaterial({ color: 0x94a3b8, metalness: 0.85, roughness: 0.25 });
    const tieMat = new THREE.MeshStandardMaterial({ color: 0x78350f, roughness: 0.8 });
    [-0.36, 0.36].forEach((rz) => {
      const r = new THREE.Mesh(new THREE.BoxGeometry(trackLen, 0.07, 0.09), railMat);
      r.position.z = rz;
      trackGroup.add(r);
    });
    for (let x = -trackLen * 0.46; x <= trackLen * 0.46; x += 0.65) {
      const tie = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.04, 0.96), tieMat);
      tie.position.set(x, -0.01, 0);
      trackGroup.add(tie);
    }
    this.scene.add(trackGroup);

    // Minecart vehicle mesh
    this.minecartGroup = new THREE.Group();
    this.minecartGroup.position.set(MOVING_MINECART.centerX, 0.06, MOVING_MINECART.z);

    const cartBodyMat = new THREE.MeshStandardMaterial({
      map: this.mcTex.gold,
      emissive: 0xf59e0b,
      emissiveIntensity: 0.35,
      metalness: 0.45,
      roughness: 0.25,
    });
    this.minecartBodyMat = cartBodyMat;
    const cartBase = new THREE.Mesh(new THREE.BoxGeometry(1.55, 0.68, 1.15), cartBodyMat);
    cartBase.position.y = 0.5;
    cartBase.castShadow = true;
    this.minecartGroup.add(cartBase);

    // Sparkling Diamond Ore cargo perched inside the minecart!
    const cargoMat = new THREE.MeshStandardMaterial({
      map: this.mcTex.diamond,
      emissive: 0x38bdf8,
      emissiveIntensity: 0.55,
      roughness: 0.2,
    });
    this.minecartCargo = new THREE.Mesh(new THREE.BoxGeometry(0.88, 0.88, 0.88), cargoMat);
    this.minecartCargo.position.y = 1.05;
    this.minecartCargo.rotation.y = 0.4;
    this.minecartCargo.castShadow = true;
    this.minecartGroup.add(this.minecartCargo);

    // 4 cute dark wheels
    const wheelGeo = new THREE.CylinderGeometry(0.22, 0.22, 0.14, 12);
    wheelGeo.rotateX(Math.PI * 0.5);
    const wheelMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, metalness: 0.6 });
    [[-0.48, -0.58], [0.48, -0.58], [-0.48, 0.58], [0.48, 0.58]].forEach(([wx, wz]) => {
      const w = new THREE.Mesh(wheelGeo, wheelMat);
      w.position.set(wx, 0.22, wz);
      this.minecartGroup.add(w);
    });
    this.scene.add(this.minecartGroup);

    // 2. Rainbow Colored-Pencil Spinner Gate at upper-left orbit!
    const spinGate = new THREE.Group();
    spinGate.position.set(PENCIL_SPINNER.x, 0, PENCIL_SPINNER.z);

    const postMat = new THREE.MeshStandardMaterial({
      color: 0xfef08a,
      emissive: 0xf59e0b,
      emissiveIntensity: 0.45,
      metalness: 0.6,
    });
    [-1.15, 1.15].forEach((px) => {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.14, 2.2, 10), postMat);
      post.position.set(px, 1.1, 0);
      spinGate.add(post);
    });
    const axle = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 2.35, 8), railMat);
    axle.rotation.z = Math.PI * 0.5;
    axle.position.y = 1.9;
    spinGate.add(axle);

    // Spinning rainbow pencil blade mounted on axle!
    this.spinnerPivot = new THREE.Group();
    this.spinnerPivot.position.set(0, 1.9, 0);
    const bladeGeo = new THREE.BoxGeometry(1.75, 0.95, 0.14);
    this.spinnerBladeMat = new THREE.MeshStandardMaterial({
      color: 0xec4899,
      emissive: 0xec4899,
      emissiveIntensity: 0.65,
      roughness: 0.25,
    });
    const blade = new THREE.Mesh(bladeGeo, this.spinnerBladeMat);
    this.spinnerPivot.add(blade);
    const miniPen1 = createColoredPencilMesh(1.9, 0.14, 0x38bdf8);
    miniPen1.rotation.z = Math.PI * 0.5;
    miniPen1.position.y = 0.46;
    this.spinnerPivot.add(miniPen1);
    const miniPen2 = createColoredPencilMesh(1.9, 0.14, 0xfacc15);
    miniPen2.rotation.z = -Math.PI * 0.5;
    miniPen2.position.y = -0.46;
    this.spinnerPivot.add(miniPen2);

    spinGate.add(this.spinnerPivot);
    this.scene.add(spinGate);
  }

  _initParticlePool() {
    const pGeo = new THREE.OctahedronGeometry(0.24, 0);
    for (let i = 0; i < 200; i++) {
      const mat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 1 });
      const mesh = new THREE.Mesh(pGeo, mat);
      mesh.visible = false;
      this.scene.add(mesh);
      this.particles.push({
        mesh,
        mat,
        active: false,
        vx: 0, vy: 0, vz: 0,
        life: 0, maxLife: 1,
        spin: 0,
      });
    }

    const ringGeo = new THREE.RingGeometry(0.4, 0.72, 24);
    ringGeo.rotateX(-Math.PI * 0.5);
    for (let i = 0; i < 16; i++) {
      const mat = new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.9, side: THREE.DoubleSide });
      const mesh = new THREE.Mesh(ringGeo, mat);
      mesh.visible = false;
      this.scene.add(mesh);
      this.shockwaves.push({ mesh, mat, active: false, life: 0, maxLife: 0.4, maxScale: 4 });
    }
  }

  _createBallMaterials() {
    this.ballGeo = new THREE.SphereGeometry(TABLE.ballRadius, 24, 24);
    // High-contrast bright platinum-white silver ball so it stays crystal-clear even during Fever!
    this.ballMatNormal = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      metalness: 0.78,
      roughness: 0.08,
      emissive: 0x7dd3fc,
      emissiveIntensity: 0.36,
    });
    this.ballMatFever = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      metalness: 0.75,
      roughness: 0.06,
      emissive: 0xfacc15,
      emissiveIntensity: 0.78,
    });
    this.trailGeo = new THREE.SphereGeometry(TABLE.ballRadius * 0.55, 8, 8);
    this.ballHaloGeo = new THREE.RingGeometry(TABLE.ballRadius * 1.05, TABLE.ballRadius * 1.48, 20);
    this.ballHaloGeo.rotateX(-Math.PI * 0.5);
  }

  // Trigger particle burst at world position
  spawnBurst(x, y, z, colorHex, count = 14, speed = 10) {
    let spawned = 0;
    for (let i = 0; i < this.particles.length && spawned < count; i++) {
      const p = this.particles[i];
      if (!p.active) {
        p.active = true;
        p.mesh.visible = true;
        p.mesh.position.set(x, y, z);
        const angle = Math.random() * Math.PI * 2;
        const spd = speed * (0.4 + Math.random() * 0.9);
        p.vx = Math.cos(angle) * spd;
        p.vy = 4.5 + Math.random() * 8.5;
        p.vz = Math.sin(angle) * spd;
        p.life = 0;
        p.maxLife = 0.45 + Math.random() * 0.4;
        p.spin = (Math.random() - 0.5) * 14;
        p.mat.color.setHex(colorHex);
        p.mat.opacity = 1;
        const s = 0.65 + Math.random() * 0.95;
        p.mesh.scale.setScalar(s);
        spawned++;
      }
    }
  }

  spawnRainbowShower(count = 45) {
    for (let i = 0; i < count; i++) {
      const col = PENCIL_PALETTE[i % PENCIL_PALETTE.length];
      this.spawnBurst(
        (Math.random() - 0.5) * 16,
        5 + Math.random() * 6,
        (Math.random() - 0.5) * 20,
        col,
        1,
        11
      );
    }
  }

  spawnShockwave(x, z, colorHex, maxScale = 4.2) {
    for (let i = 0; i < this.shockwaves.length; i++) {
      const sw = this.shockwaves[i];
      if (!sw.active) {
        sw.active = true;
        sw.mesh.visible = true;
        sw.mesh.position.set(x, 0.14, z);
        sw.mesh.scale.setScalar(0.5);
        sw.life = 0;
        sw.maxLife = 0.36;
        sw.maxScale = maxScale;
        sw.mat.color.setHex(colorHex);
        sw.mat.opacity = 0.92;
        break;
      }
    }
  }

  addShake(amount = 0.45) {
    this.cameraShake = Math.min(1.6, Math.max(this.cameraShake, amount));
  }

  triggerBumperHit(id) {
    const v = this.bumperVisuals[id];
    if (v) v.hitAnim = 1.0;
  }

  triggerSlingshotHit(id) {
    const v = this.slingshotVisuals[id];
    if (v) v.flash = 1.0;
  }

  triggerNumberblockHit(id, lit) {
    const v = this.numberblockVisuals[id];
    if (v) {
      v.lit = lit;
      v.jumpAnim = 1.0;
    }
  }

  triggerNumberblockTenCelebrate() {
    this.nbTenCelebrate = 2.4;
  }

  triggerETCGate() {
    this.etcGateOpen = 1.8;
  }

  triggerSobuBoost() {
    this.sobuBoostTimer = 4.5;
  }

  triggerMinecartHit() {
    this.minecartHitAnim = 1.0;
  }

  triggerSpinnerSpin(strength = 18) {
    this.spinnerAngVel = Math.min(34, this.spinnerAngVel + strength);
  }

  triggerSoupSwirl() {
    this.soupSwirlTimer = 0.85;
  }

  spawnTrainCoinDrop() {
    const tx = Math.max(-10, Math.min(10, this.sobuTrain.position.x));
    for (let i = 0; i < 24; i++) {
      this.spawnBurst(tx + (Math.random() - 0.5) * 9, 4.8, -17.5 + Math.random() * 2, i % 2 === 0 ? 0xffd400 : 0xfef08a, 1, 9);
    }
  }

  setSobuLaneLit(id, lit) {
    const v = this.sobuLaneVisuals[id];
    if (v) v.lit = lit;
  }

  setPencilLit(id, lit) {
    const v = this.pencilRolloverVisuals[id];
    if (v) v.lit = lit;
  }

  setKickbackActive(id, active) {
    const v = this.kickbackVisuals[id];
    if (v) v.active = active;
  }

  setFeverMode(active) {
    this.feverMode = active;
  }

  setReachMode(active) {
    this.reachMode = active;
  }

  // Synchronize 3D balls & trails with physics engine state
  syncBalls(balls) {
    const activeIds = new Set();
    balls.forEach((b) => {
      activeIds.add(b.id);
      let entry = this.ballMeshes.get(b.id);
      if (!entry) {
        const mesh = new THREE.Mesh(this.ballGeo, this.ballMatNormal);
        mesh.castShadow = true;
        this.scene.add(mesh);

        // 6 lightweight trail spheres
        const trail = [];
        for (let i = 0; i < 6; i++) {
          const tMat = new THREE.MeshBasicMaterial({
            color: 0x38bdf8,
            transparent: true,
            opacity: 0,
            depthWrite: false,
          });
          const tm = new THREE.Mesh(this.trailGeo, tMat);
          this.scene.add(tm);
          trail.push({ mesh: tm, mat: tMat, pos: new THREE.Vector3(b.x, b.y, b.z) });
        }
        // Glowing ground halo ring under ball for effortless tracking at all times!
        const haloMat = new THREE.MeshBasicMaterial({
          color: 0x38bdf8,
          transparent: true,
          opacity: 0.72,
          side: THREE.DoubleSide,
          depthWrite: false,
        });
        const halo = new THREE.Mesh(this.ballHaloGeo, haloMat);
        this.scene.add(halo);

        entry = { mesh, trail, halo, haloMat, history: [] };
        this.ballMeshes.set(b.id, entry);
      }

      entry.mesh.material = this.feverMode ? this.ballMatFever : this.ballMatNormal;
      entry.mesh.position.set(b.x, b.y, b.z);
      entry.halo.position.set(b.x, Math.max(0.08, b.y - TABLE.ballRadius + 0.08), b.z);
      entry.haloMat.color.setHex(this.feverMode ? 0xfef08a : b.onRamp ? 0x4ade80 : 0x38bdf8);
      entry.halo.scale.setScalar(1 + Math.sin(this.time * 12) * 0.08);

      // Update trail positions
      entry.history.unshift(new THREE.Vector3(b.x, b.y, b.z));
      if (entry.history.length > 7) entry.history.pop();
      const spd = Math.hypot(b.vx, b.vz);
      const trailStrength = b.onRamp ? 0.9 : Math.min(0.75, Math.max(0, (spd - 8) / 28));

      entry.trail.forEach((t, idx) => {
        const hp = entry.history[Math.min(idx + 1, entry.history.length - 1)];
        t.mesh.position.copy(hp);
        const frac = 1 - idx / entry.trail.length;
        t.mesh.scale.setScalar(frac * 0.95);
        t.mat.opacity = trailStrength * frac * 0.55;
        if (this.feverMode) {
          t.mat.color.setHSL((this.time * 1.4 + idx * 0.12) % 1, 1, 0.62);
        } else if (b.onRamp) {
          t.mat.color.setHex(0x4ade80);
        } else {
          t.mat.color.setHex(0x38bdf8);
        }
      });
    });

    // Remove meshes for drained balls
    for (const [id, entry] of this.ballMeshes.entries()) {
      if (!activeIds.has(id)) {
        this.scene.remove(entry.mesh);
        this.scene.remove(entry.halo);
        entry.haloMat.dispose();
        entry.trail.forEach((t) => {
          this.scene.remove(t.mesh);
          t.mat.dispose();
        });
        this.ballMeshes.delete(id);
      }
    }
  }

  // Project 3D world point to 2D screen coordinates for crisp floating score popups
  projectToScreen(x, y, z) {
    const v = new THREE.Vector3(x, y, z);
    v.project(this.camera);
    const rect = this.canvas.getBoundingClientRect();
    return {
      x: (v.x * 0.5 + 0.5) * rect.width,
      y: (-v.y * 0.5 + 0.5) * rect.height,
    };
  }

  // Responsive iPad Portrait & Landscape Camera Fitting!
  handleResize() {
    const w = window.innerWidth;
    const h = window.innerHeight;
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / Math.max(1, h);

    const aspect = this.camera.aspect;
    if (aspect < 0.85) {
      // Portrait iPad (768x1024 etc.) / mobile: full table from Sobu viaduct to flippers with zero clipping!
      this.camera.fov = 45;
      const zoomOut = Math.max(0, (0.82 - aspect) * 28);
      this.baseCamPos.set(-0.3, 44.5 + zoomOut * 0.75, 34.5 + zoomOut * 0.65);
      this.baseCamLook.set(-0.3, 0.0, 0.4);
    } else if (aspect < 1.25) {
      // Square / iPad split-view
      this.camera.fov = 43;
      this.baseCamPos.set(-0.2, 42.5, 34.0);
      this.baseCamLook.set(-0.2, 0.0, 0.5);
    } else {
      // Landscape iPad / Desktop widescreen: full board + Sobu viaduct + flippers cleanly visible!
      this.camera.fov = 41;
      this.baseCamPos.set(-0.2, 39.5, 36.0);
      this.baseCamLook.set(-0.2, 0.2, 0.2);
    }

    this.camera.updateProjectionMatrix();
  }

  update(dt, physicsState) {
    this.time += dt;

    // 1. Sync Flippers & Plunger & Save Post
    FLIPPERS.forEach((f) => {
      const m = this.flipperMeshes[f.id];
      const angle = physicsState.flipperAngles[f.id];
      if (m && angle !== undefined) {
        m.rotation.y = -angle;
      }
    });

    if (this.plungerGroup) {
      this.plungerGroup.position.z = TABLE.plungerRestZ + 0.95 + physicsState.plungerPull * 2.1;
    }

    const targetPostY = physicsState.savePostUp ? 0.68 : -0.75;
    this.savePostHeight += (targetPostY - this.savePostHeight) * Math.min(1, dt * 14);
    if (this.savePostMesh) {
      this.savePostMesh.position.y = this.savePostHeight;
      this.savePostMat.emissiveIntensity = physicsState.savePostUp ? 0.8 + Math.sin(this.time * 10) * 0.35 : 0.1;
    }

    // 1.5 Animate Moving Minecraft Gold Minecart & Rainbow Pencil Spinner!
    if (this.minecartGroup && physicsState.minecartX !== undefined) {
      if (this.minecartHitAnim > 0) this.minecartHitAnim = Math.max(0, this.minecartHitAnim - dt * 4.2);
      const hopY = Math.sin(this.minecartHitAnim * Math.PI) * 0.9;
      this.minecartGroup.position.set(physicsState.minecartX, 0.06 + hopY, MOVING_MINECART.z);
      this.minecartCargo.rotation.y += dt * (1.8 + this.minecartHitAnim * 9);
      this.minecartBodyMat.emissiveIntensity = 0.35 + this.minecartHitAnim * 2.0;
    }

    if (this.spinnerPivot) {
      this.spinnerPivot.rotation.x += this.spinnerAngVel * dt;
      this.spinnerAngVel = Math.max(1.2, this.spinnerAngVel - dt * 11.5);
      const hue = (this.time * (0.4 + this.spinnerAngVel * 0.08)) % 1;
      this.spinnerBladeMat.color.setHSL(hue, 0.95, 0.58);
      this.spinnerBladeMat.emissive.setHSL(hue, 0.95, 0.5);
      this.spinnerBladeMat.emissiveIntensity = this.spinnerAngVel > 4 ? 1.6 : 0.55;
    }

    if (this.soupSwirlTimer > 0) {
      this.soupSwirlTimer = Math.max(0, this.soupSwirlTimer - dt);
    }

    // 2. Animate Bumpers (Minecraft voxel spin/pop + Corn Soup bobbing & steam!)
    Object.entries(this.bumperVisuals).forEach(([id, v]) => {
      if (v.hitAnim > 0) {
        v.hitAnim = Math.max(0, v.hitAnim - dt * 5.5);
      }
      const scale = 1 + Math.sin(v.hitAnim * Math.PI) * 0.26;
      v.group.scale.set(scale, 1 + Math.sin(v.hitAnim * Math.PI) * 0.32, scale);
      v.baseMat.emissiveIntensity = 0.5 + v.hitAnim * 2.2 + (this.feverMode ? Math.sin(this.time * 12) * 0.4 : 0);

      if (id === 'corn_soup') {
        const swirlBoost = this.soupSwirlTimer > 0 ? 14.0 : 0;
        v.cube.rotation.y += dt * (0.45 + v.hitAnim * 5.0 + swirlBoost);
        v.cube.position.y = 2.24 + Math.sin(this.time * 3.2) * 0.05;
        if (v.soupMat) v.soupMat.emissiveIntensity = 0.25 + v.hitAnim * 1.4 + (this.soupSwirlTimer > 0 ? 1.1 : 0);
      } else {
        v.cube.rotation.y += dt * (0.65 + v.hitAnim * 6.5);
      }
    });

    // Corn Soup rising steam puffs
    this.steamPuffs.forEach((s) => {
      const cycle = (this.time * 0.55 + s.phase) % 1;
      s.mesh.position.y = 2.4 + cycle * 2.3;
      s.mesh.position.x = Math.sin(this.time * 1.8 + s.phase * 3) * 0.55;
      s.mesh.position.z = Math.cos(this.time * 1.5 + s.phase * 2) * 0.55;
      const sc = 0.45 + cycle * 1.1;
      s.mesh.scale.setScalar(sc);
      s.mat.opacity = Math.sin(cycle * Math.PI) * 0.38;
    });

    // 3. Animate Numberblocks 1..5 & Giant 10
    Object.values(this.numberblockVisuals).forEach((v) => {
      if (v.jumpAnim > 0) v.jumpAnim = Math.max(0, v.jumpAnim - dt * 3.8);
      const jumpY = Math.sin(v.jumpAnim * Math.PI) * 1.15;
      v.stack.position.y = jumpY + (v.lit ? Math.abs(Math.sin(this.time * 5.5)) * 0.18 : 0);
      v.bodyMat.emissiveIntensity = v.lit ? 0.65 + Math.sin(this.time * 8) * 0.2 : 0.14;
      v.padMat.emissiveIntensity = v.lit ? 1.4 : 0.15;
    });
    if (this.nbTenCelebrate > 0) {
      this.nbTenCelebrate = Math.max(0, this.nbTenCelebrate - dt);
      this.nbTenGroup.position.y = 0.8 + Math.abs(Math.sin(this.time * 14)) * 2.2;
      this.nbTenGroup.rotation.y = Math.sin(this.time * 10) * 0.35;
      this.nbTenMat.emissive.setHSL((this.time * 2) % 1, 1, 0.55);
      this.nbTenMat.emissiveIntensity = 0.9;
    } else {
      this.nbTenGroup.position.y = 0.8 + Math.sin(this.time * 2.2) * 0.15;
      this.nbTenGroup.rotation.y = 0;
      this.nbTenMat.emissive.setHex(0xef4444);
      this.nbTenMat.emissiveIntensity = 0.14;
    }

    // 4. Animate Slingshots
    Object.values(this.slingshotVisuals).forEach((v) => {
      if (v.flash > 0) v.flash = Math.max(0, v.flash - dt * 6);
      v.plateMat.emissiveIntensity = 0.4 + v.flash * 2.2;
    });

    // 5. Animate Highway ETC Gate Barrier
    if (this.etcGateOpen > 0) {
      this.etcGateOpen = Math.max(0, this.etcGateOpen - dt);
    }
    const targetBarRot = this.etcGateOpen > 0 ? 1.32 : 0.0;
    this.etcBarPivot.rotation.z += (targetBarRot - this.etcBarPivot.rotation.z) * Math.min(1, dt * 15);
    this.etcPadMat.emissiveIntensity = this.etcGateOpen > 0 ? 2.2 : 0.6 + Math.sin(this.time * 5) * 0.25;

    // 6. Animate JR Sobu Line Train running across top viaduct!
    if (this.sobuBoostTimer > 0) {
      this.sobuBoostTimer = Math.max(0, this.sobuBoostTimer - dt);
    }
    const trainSpeed = this.feverMode ? 22 : this.sobuBoostTimer > 0 ? 16 : 5.6;
    this.sobuTrainX += trainSpeed * dt;
    if (this.sobuTrainX > 18.5) this.sobuTrainX = -18.5;
    this.sobuTrain.position.x = this.sobuTrainX;
    this.sobuTrain.position.y = 4.72 + Math.sin(this.time * (trainSpeed * 1.8)) * 0.04;
    if (this.feverMode || this.sobuBoostTimer > 0) {
      this.sobuTrainLight.color.setHSL((this.time * 2.5) % 1, 1, 0.6);
      this.sobuTrainLight.intensity = 4.5;
    } else {
      this.sobuTrainLight.color.setHex(0xffd400);
      this.sobuTrainLight.intensity = 2.2;
    }

    // 7. Animate Rollovers & Kickbacks
    Object.values(this.sobuLaneVisuals).forEach((v) => {
      v.mat.emissiveIntensity = v.lit ? 1.8 + Math.sin(this.time * 10) * 0.4 : 0.22;
    });
    Object.values(this.pencilRolloverVisuals).forEach((v) => {
      v.mat.emissiveIntensity = v.lit ? 1.7 + Math.sin(this.time * 9) * 0.4 : 0.2;
      v.mesh.rotation.y += dt * (v.lit ? 3.5 : 0.7);
    });
    Object.values(this.kickbackVisuals).forEach((v) => {
      v.mat.emissiveIntensity = v.active ? 0.95 + Math.sin(this.time * 7) * 0.35 : 0.08;
    });

    // 8. Arcade Chaser Bulbs, LED Rails & Fever Disco Lighting!
    this.chaserBulbs.forEach((b) => {
      if (this.feverMode) {
        b.mat.emissive.setHSL(((this.time * 2.2) + b.idx * 0.08) % 1, 1, 0.55);
        b.mat.emissiveIntensity = 2.4;
      } else if (this.reachMode) {
        const flash = Math.sin(this.time * 24 + b.idx * 0.7) > 0;
        b.mat.emissive.setHex(flash ? 0xff0055 : 0xfacc15);
        b.mat.emissiveIntensity = flash ? 2.6 : 1.0;
      } else {
        const wave = (Math.sin(this.time * 5 + b.idx * 0.55) + 1) * 0.5;
        b.mat.emissive.setHex(0xfacc15);
        b.mat.emissiveIntensity = 0.35 + wave * 1.4;
      }
    });

    this.ledRails.forEach((mat, i) => {
      if (this.feverMode) {
        mat.emissive.setHSL((this.time * 1.5 + i * 0.5) % 1, 1, 0.55);
        mat.emissiveIntensity = 2.5;
      } else if (this.reachMode) {
        mat.emissive.setHex(Math.sin(this.time * 20) > 0 ? 0xf43f5e : 0xfacc15);
        mat.emissiveIntensity = 2.0;
      } else {
        mat.emissive.setHex(i === 0 ? 0x38bdf8 : 0xfacc15);
        mat.emissiveIntensity = 1.25;
      }
    });

    if (this.feverMode) {
      this.feverLight.color.setHSL((this.time * 1.2) % 1, 1, 0.55);
      this.feverLight.intensity = 4.2 + Math.sin(this.time * 14) * 1.4;
      this.feverLight.position.x = Math.sin(this.time * 3.5) * 8;
      this.feverLight.position.z = Math.cos(this.time * 2.8) * 10;
    } else if (this.reachMode) {
      this.feverLight.color.setHex(0xff1e56);
      this.feverLight.intensity = 2.2 + Math.sin(this.time * 18) * 1.5;
    } else {
      this.feverLight.intensity = Math.max(0, this.feverLight.intensity - dt * 6);
    }

    // 9. Update Particles & Shockwaves
    for (let i = 0; i < this.particles.length; i++) {
      const p = this.particles[i];
      if (!p.active) continue;
      p.life += dt;
      if (p.life >= p.maxLife) {
        p.active = false;
        p.mesh.visible = false;
        continue;
      }
      p.vy -= 18 * dt;
      p.mesh.position.x += p.vx * dt;
      p.mesh.position.y += p.vy * dt;
      p.mesh.position.z += p.vz * dt;
      p.mesh.rotation.x += p.spin * dt;
      p.mesh.rotation.y += p.spin * 0.8 * dt;
      p.mat.opacity = 1 - p.life / p.maxLife;
    }

    for (let i = 0; i < this.shockwaves.length; i++) {
      const sw = this.shockwaves[i];
      if (!sw.active) continue;
      sw.life += dt;
      if (sw.life >= sw.maxLife) {
        sw.active = false;
        sw.mesh.visible = false;
        continue;
      }
      const f = sw.life / sw.maxLife;
      sw.mesh.scale.setScalar(0.5 + f * sw.maxScale);
      sw.mat.opacity = (1 - f) * 0.88;
    }

    // 10. Camera micro-shake on big hits/TNT/Jackpots
    if (this.cameraShake > 0.001) {
      const sx = (Math.random() - 0.5) * this.cameraShake * 1.1;
      const sy = (Math.random() - 0.5) * this.cameraShake * 0.7;
      this.camera.position.set(this.baseCamPos.x + sx, this.baseCamPos.y + sy, this.baseCamPos.z);
      this.cameraShake = Math.max(0, this.cameraShake - dt * 3.8);
    } else {
      this.camera.position.copy(this.baseCamPos);
    }
    this.camera.lookAt(this.baseCamLook);

    this.renderer.render(this.scene, this.camera);
  }
}
