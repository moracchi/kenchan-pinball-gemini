import * as THREE from '../vendor/three.module.min.js';

function makeCanvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c;
}

function finalizeTexture(canvas, { pixel = false, repeatX = 1, repeatY = 1 } = {}) {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  if (pixel) {
    tex.magFilter = THREE.NearestFilter;
    tex.minFilter = THREE.NearestFilter;
    tex.generateMipmaps = false;
  } else {
    tex.anisotropy = 4;
  }
  if (repeatX !== 1 || repeatY !== 1) {
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(repeatX, repeatY);
  }
  tex.needsUpdate = true;
  return tex;
}

// Deterministic pseudo-random helper for crisp pixel textures
function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// 1. Minecraft-inspired Voxel Textures (16x16 sharp pixel art)
export function createMinecraftTextures() {
  const rand = mulberry32(1337);

  // Diamond Ore
  const diamondC = makeCanvas(16, 16);
  const dCtx = diamondC.getContext('2d');
  const stonePalette = ['#7d7d7d', '#8a8a8a', '#6f6f6f', '#757575', '#919191'];
  for (let y = 0; y < 16; y++) {
    for (let x = 0; x < 16; x++) {
      dCtx.fillStyle = stonePalette[Math.floor(rand() * stonePalette.length)];
      dCtx.fillRect(x, y, 1, 1);
    }
  }
  const gems = [
    [2, 3], [3, 3], [3, 4], [4, 4],
    [10, 2], [11, 2], [11, 3], [12, 3],
    [5, 9], [6, 9], [6, 10], [7, 10], [5, 10],
    [11, 11], [12, 11], [12, 12], [13, 12],
    [2, 12], [3, 12], [3, 13],
  ];
  gems.forEach(([x, y], i) => {
    dCtx.fillStyle = i % 3 === 0 ? '#a8ffff' : i % 2 === 0 ? '#3df5f0' : '#18c6cc';
    dCtx.fillRect(x, y, 1, 1);
  });

  // TNT Block Side
  const tntSideC = makeCanvas(16, 16);
  const tsCtx = tntSideC.getContext('2d');
  for (let y = 0; y < 16; y++) {
    for (let x = 0; x < 16; x++) {
      if (y >= 5 && y <= 10) {
        tsCtx.fillStyle = y === 5 || y === 10 ? '#e5e5e5' : '#ffffff';
      } else {
        const stripe = x % 2 === 0 ? '#dc2626' : '#b91c1c';
        tsCtx.fillStyle = rand() > 0.75 ? '#ef4444' : stripe;
      }
      tsCtx.fillRect(x, y, 1, 1);
    }
  }
  // Pixel "TNT" letters on white band
  tsCtx.fillStyle = '#111111';
  // T
  tsCtx.fillRect(2, 6, 3, 1);
  tsCtx.fillRect(3, 6, 1, 4);
  // N
  tsCtx.fillRect(6, 6, 1, 4);
  tsCtx.fillRect(7, 7, 1, 1);
  tsCtx.fillRect(8, 8, 1, 1);
  tsCtx.fillRect(9, 6, 1, 4);
  // T
  tsCtx.fillRect(11, 6, 3, 1);
  tsCtx.fillRect(12, 6, 1, 4);

  // TNT Top
  const tntTopC = makeCanvas(16, 16);
  const ttCtx = tntTopC.getContext('2d');
  for (let y = 0; y < 16; y++) {
    for (let x = 0; x < 16; x++) {
      const border = x === 0 || y === 0 || x === 15 || y === 15;
      ttCtx.fillStyle = border ? '#991b1b' : (x + y) % 2 === 0 ? '#dc2626' : '#ef4444';
      ttCtx.fillRect(x, y, 1, 1);
    }
  }
  ttCtx.fillStyle = '#222222';
  ttCtx.fillRect(6, 6, 4, 4);
  ttCtx.fillStyle = '#facc15';
  ttCtx.fillRect(7, 7, 2, 2);

  // Grass Top
  const grassTopC = makeCanvas(16, 16);
  const gtCtx = grassTopC.getContext('2d');
  const grassGreens = ['#4ade80', '#22c55e', '#16a34a', '#59c93c', '#65d646'];
  for (let y = 0; y < 16; y++) {
    for (let x = 0; x < 16; x++) {
      gtCtx.fillStyle = grassGreens[Math.floor(rand() * grassGreens.length)];
      gtCtx.fillRect(x, y, 1, 1);
    }
  }

  // Grass Side (dirt + green grass overhang)
  const grassSideC = makeCanvas(16, 16);
  const gsCtx = grassSideC.getContext('2d');
  const dirtBrowns = ['#8b5a2b', '#7c4d25', '#9c6838', '#6b4220'];
  for (let y = 0; y < 16; y++) {
    for (let x = 0; x < 16; x++) {
      const grassDepth = 3 + ((x * 7 + 3) % 3);
      if (y < grassDepth) {
        gsCtx.fillStyle = grassGreens[Math.floor(rand() * grassGreens.length)];
      } else {
        gsCtx.fillStyle = dirtBrowns[Math.floor(rand() * dirtBrowns.length)];
      }
      gsCtx.fillRect(x, y, 1, 1);
    }
  }

  // Creeper-inspired Pixel Face
  const creeperC = makeCanvas(16, 16);
  const crCtx = creeperC.getContext('2d');
  const crGreens = ['#3ec946', '#4ade52', '#2eb336', '#5ae660', '#279e2e'];
  for (let y = 0; y < 16; y++) {
    for (let x = 0; x < 16; x++) {
      crCtx.fillStyle = crGreens[Math.floor(rand() * crGreens.length)];
      crCtx.fillRect(x, y, 1, 1);
    }
  }
  crCtx.fillStyle = '#0f172a';
  // Eyes
  crCtx.fillRect(3, 4, 3, 3);
  crCtx.fillRect(10, 4, 3, 3);
  // Mouth
  crCtx.fillRect(6, 7, 4, 3);
  crCtx.fillRect(5, 9, 6, 4);
  crCtx.fillRect(5, 12, 2, 2);
  crCtx.fillRect(9, 12, 2, 2);

  // Gold Block
  const goldC = makeCanvas(16, 16);
  const gCtx = goldC.getContext('2d');
  for (let y = 0; y < 16; y++) {
    for (let x = 0; x < 16; x++) {
      const edge = x === 0 || y === 0 || x === 15 || y === 15;
      const hi = x <= 2 || y <= 2;
      gCtx.fillStyle = edge ? '#b45309' : hi ? '#fef08a' : (x + y) % 3 === 0 ? '#facc15' : '#eab308';
      gCtx.fillRect(x, y, 1, 1);
    }
  }

  return {
    diamond: finalizeTexture(diamondC, { pixel: true }),
    tntSide: finalizeTexture(tntSideC, { pixel: true }),
    tntTop: finalizeTexture(tntTopC, { pixel: true }),
    grassTop: finalizeTexture(grassTopC, { pixel: true }),
    grassSide: finalizeTexture(grassSideC, { pixel: true }),
    creeper: finalizeTexture(creeperC, { pixel: true }),
    gold: finalizeTexture(goldC, { pixel: true }),
  };
}

// 2. Numberblocks-inspired Cute Face & Number Badge Textures
export function createNumberblockFaceTexture(num, bgColor, borderColor = '#ffffff') {
  const c = makeCanvas(128, 128);
  const ctx = c.getContext('2d');

  // Block base
  ctx.fillStyle = bgColor;
  ctx.fillRect(0, 0, 128, 128);

  // Glossy bevel border
  ctx.strokeStyle = borderColor;
  ctx.lineWidth = 10;
  ctx.strokeRect(5, 5, 118, 118);

  // Inner highlight
  ctx.fillStyle = 'rgba(255,255,255,0.22)';
  ctx.fillRect(12, 12, 104, 24);

  if (num === 1) {
    // One iconic big cheerful cyclops eye
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(64, 52, 24, 0, Math.PI * 2);
    ctx.fill();
    ctx.lineWidth = 4;
    ctx.strokeStyle = '#1e293b';
    ctx.stroke();

    ctx.fillStyle = '#0f172a';
    ctx.beginPath();
    ctx.arc(64, 52, 11, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(59, 47, 4, 0, Math.PI * 2);
    ctx.fill();
  } else if (num === 10) {
    // Ten: star-rimmed rocket eyes!
    [40, 88].forEach((ex) => {
      ctx.fillStyle = '#ef4444';
      drawStar(ctx, ex, 50, 5, 22, 11);
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(ex, 50, 11, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#0f172a';
      ctx.beginPath();
      ctx.arc(ex, 50, 6, 0, Math.PI * 2);
      ctx.fill();
    });
  } else {
    // Two cheerful cute eyes
    [42, 86].forEach((ex) => {
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(ex, 50, 16, 0, Math.PI * 2);
      ctx.fill();
      ctx.lineWidth = 3.5;
      ctx.strokeStyle = '#1e293b';
      ctx.stroke();

      ctx.fillStyle = '#0f172a';
      ctx.beginPath();
      ctx.arc(ex, 51, 8, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(ex - 3, 47, 3, 0, Math.PI * 2);
      ctx.fill();
    });
  }

  // Cheerful smile
  ctx.strokeStyle = '#1e293b';
  ctx.lineWidth = 6;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.arc(64, 72, 20, 0.15 * Math.PI, 0.85 * Math.PI);
  ctx.stroke();

  // Rosy cheeks
  ctx.fillStyle = 'rgba(255, 120, 150, 0.45)';
  ctx.beginPath();
  ctx.arc(26, 76, 8, 0, Math.PI * 2);
  ctx.arc(102, 76, 8, 0, Math.PI * 2);
  ctx.fill();

  return finalizeTexture(c);
}

export function createNumberBadgeTexture(num, color) {
  const c = makeCanvas(128, 128);
  const ctx = c.getContext('2d');
  ctx.clearRect(0, 0, 128, 128);

  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(64, 64, 54, 0, Math.PI * 2);
  ctx.fill();

  ctx.lineWidth = 8;
  ctx.strokeStyle = color;
  ctx.stroke();

  ctx.fillStyle = color === '#facc15' ? '#ca8a04' : color === '#ffffff' ? '#ef4444' : color;
  ctx.font = '900 68px "Hiragino Maru Gothic ProN", "Rounded Mplus 1c", system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(String(num), 64, 68);

  return finalizeTexture(c);
}

function drawStar(ctx, cx, cy, spikes, outerR, innerR) {
  let rot = (Math.PI / 2) * 3;
  const step = Math.PI / spikes;
  ctx.beginPath();
  ctx.moveTo(cx, cy - outerR);
  for (let i = 0; i < spikes; i++) {
    ctx.lineTo(cx + Math.cos(rot) * outerR, cy + Math.sin(rot) * outerR);
    rot += step;
    ctx.lineTo(cx + Math.cos(rot) * innerR, cy + Math.sin(rot) * innerR);
    rot += step;
  }
  ctx.closePath();
  ctx.fill();
}

// 3. Corn Soup Surface & Mug Textures
export function createCornSoupTextures() {
  // Creamy golden soup surface with corn kernels, croutons & parsley
  const soupC = makeCanvas(256, 256);
  const sCtx = soupC.getContext('2d');
  const grad = sCtx.createRadialGradient(128, 128, 14, 128, 128, 128);
  grad.addColorStop(0, '#fff7b2');
  grad.addColorStop(0.55, '#fde047');
  grad.addColorStop(0.88, '#f59e0b');
  grad.addColorStop(1, '#d97706');
  sCtx.fillStyle = grad;
  sCtx.fillRect(0, 0, 256, 256);

  // Creamy swirl rings
  sCtx.strokeStyle = 'rgba(255, 253, 230, 0.55)';
  sCtx.lineWidth = 6;
  for (let r = 26; r < 110; r += 26) {
    sCtx.beginPath();
    sCtx.arc(128, 128, r, 0.2, 4.7);
    sCtx.stroke();
  }

  // Sweet corn kernels
  const rand = mulberry32(999);
  for (let i = 0; i < 24; i++) {
    const a = rand() * Math.PI * 2;
    const dist = 16 + rand() * 88;
    const x = 128 + Math.cos(a) * dist;
    const y = 128 + Math.sin(a) * dist;
    sCtx.save();
    sCtx.translate(x, y);
    sCtx.rotate(rand() * Math.PI);
    sCtx.fillStyle = '#facc15';
    sCtx.strokeStyle = '#ca8a04';
    sCtx.lineWidth = 2;
    sCtx.beginPath();
    sCtx.ellipse(0, 0, 10, 7, 0, 0, Math.PI * 2);
    sCtx.fill();
    sCtx.stroke();
    sCtx.fillStyle = '#fef9c3';
    sCtx.beginPath();
    sCtx.ellipse(-2, -2, 3.5, 2, 0, 0, Math.PI * 2);
    sCtx.fill();
    sCtx.restore();
  }

  // Crunchy croutons
  for (let i = 0; i < 7; i++) {
    const a = i * 0.92 + 0.4;
    const dist = 28 + (i % 3) * 24;
    const x = 128 + Math.cos(a) * dist;
    const y = 128 + Math.sin(a) * dist;
    sCtx.save();
    sCtx.translate(x, y);
    sCtx.rotate(a);
    sCtx.fillStyle = '#d97706';
    sCtx.fillRect(-10, -10, 20, 20);
    sCtx.fillStyle = '#f59e0b';
    sCtx.fillRect(-7, -7, 14, 14);
    sCtx.restore();
  }

  // Green parsley flakes
  sCtx.fillStyle = '#15803d';
  for (let i = 0; i < 18; i++) {
    const a = rand() * Math.PI * 2;
    const dist = rand() * 85;
    sCtx.beginPath();
    sCtx.arc(128 + Math.cos(a) * dist, 128 + Math.sin(a) * dist, 3.5, 0, Math.PI * 2);
    sCtx.fill();
  }

  // Mug wrap texture
  const mugC = makeCanvas(512, 192);
  const mCtx = mugC.getContext('2d');
  mCtx.fillStyle = '#fffbeb';
  mCtx.fillRect(0, 0, 512, 192);
  // Warm terracotta/orange stripes
  mCtx.fillStyle = '#f97316';
  mCtx.fillRect(0, 0, 512, 22);
  mCtx.fillRect(0, 166, 512, 26);
  mCtx.fillStyle = '#fbbf24';
  mCtx.fillRect(0, 22, 512, 10);
  mCtx.fillRect(0, 156, 512, 10);

  mCtx.fillStyle = '#ea580c';
  mCtx.font = '900 44px "Hiragino Maru Gothic ProN", system-ui, sans-serif';
  mCtx.textAlign = 'center';
  mCtx.textBaseline = 'middle';
  mCtx.fillText('CORN SOUP', 256, 82);
  mCtx.fillStyle = '#ca8a04';
  mCtx.font = '800 30px "Hiragino Maru Gothic ProN", system-ui, sans-serif';
  mCtx.fillText('あったかポタージュ', 256, 126);

  return {
    soup: finalizeTexture(soupC),
    mug: finalizeTexture(mugC),
  };
}

// 4. Highway / Expressway Road & Japanese Green Signboard Textures
export function createHighwayTextures() {
  // Asphalt road with white dashed center line and yellow edge lines
  const roadC = makeCanvas(128, 256);
  const rCtx = roadC.getContext('2d');
  rCtx.fillStyle = '#334155';
  rCtx.fillRect(0, 0, 128, 256);
  // Subtle asphalt grain
  const rand = mulberry32(4242);
  for (let i = 0; i < 450; i++) {
    rCtx.fillStyle = rand() > 0.5 ? 'rgba(255,255,255,0.06)' : 'rgba(0,0,0,0.12)';
    rCtx.fillRect(rand() * 128, rand() * 256, 3, 3);
  }
  // Yellow side shoulders
  rCtx.fillStyle = '#facc15';
  rCtx.fillRect(6, 0, 8, 256);
  rCtx.fillRect(114, 0, 8, 256);
  // White dashed center lane
  rCtx.fillStyle = '#ffffff';
  for (let y = 12; y < 256; y += 64) {
    rCtx.fillRect(59, y, 10, 34);
  }

  // Japanese Expressway Green Overhead Sign
  const signC = makeCanvas(512, 192);
  const gCtx = signC.getContext('2d');
  gCtx.fillStyle = '#006e3a';
  gCtx.fillRect(0, 0, 512, 192);
  gCtx.strokeStyle = '#ffffff';
  gCtx.lineWidth = 10;
  gCtx.strokeRect(10, 10, 492, 172);

  // ETC purple badge on left
  gCtx.fillStyle = '#4c1d95';
  gCtx.fillRect(28, 30, 134, 132);
  gCtx.strokeStyle = '#c084fc';
  gCtx.lineWidth = 5;
  gCtx.strokeRect(28, 30, 134, 132);
  gCtx.fillStyle = '#ffffff';
  gCtx.font = '900 46px system-ui, sans-serif';
  gCtx.textAlign = 'center';
  gCtx.fillText('ETC', 95, 88);
  gCtx.fillStyle = '#fde047';
  gCtx.font = '900 28px system-ui, sans-serif';
  gCtx.fillText('専用レーン', 95, 132);

  // Expressway destination text
  gCtx.fillStyle = '#ffffff';
  gCtx.textAlign = 'left';
  gCtx.font = '900 46px "Hiragino Kaku Gothic ProN", system-ui, sans-serif';
  gCtx.fillText('けんちゃんIC', 184, 82);
  gCtx.fillStyle = '#bbf7d0';
  gCtx.font = '800 30px "Hiragino Kaku Gothic ProN", system-ui, sans-serif';
  gCtx.fillText('高速加速 ▶ FEVER方面', 184, 136);

  return {
    road: finalizeTexture(roadC, { repeatX: 1, repeatY: 6 }),
    sign: finalizeTexture(signC),
  };
}

// 5. JR Sobu Line (E231 Canary Yellow) Train & Station Sign Textures
export function createSobuLineTextures() {
  // Train side panel (Stainless silver + Canary Yellow stripe + doors & windows)
  const sideC = makeCanvas(512, 128);
  const sCtx = sideC.getContext('2d');

  // Metallic silver body
  const bodyGrad = sCtx.createLinearGradient(0, 0, 0, 128);
  bodyGrad.addColorStop(0, '#f8fafc');
  bodyGrad.addColorStop(0.5, '#cbd5e1');
  bodyGrad.addColorStop(1, '#94a3b8');
  sCtx.fillStyle = bodyGrad;
  sCtx.fillRect(0, 0, 512, 128);

  // Iconic Sobu Line Canary Yellow stripes!
  sCtx.fillStyle = '#ffd400';
  sCtx.fillRect(0, 8, 512, 16);
  sCtx.fillRect(0, 84, 512, 26);

  // Dark train windows & doors
  for (let i = 0; i < 4; i++) {
    const x = 18 + i * 124;
    // Door frame
    sCtx.fillStyle = '#e2e8f0';
    sCtx.fillRect(x, 26, 38, 86);
    sCtx.strokeStyle = '#64748b';
    sCtx.lineWidth = 2;
    sCtx.strokeRect(x, 26, 38, 86);
    // Door glass
    sCtx.fillStyle = '#1e293b';
    sCtx.fillRect(x + 5, 34, 12, 38);
    sCtx.fillRect(x + 21, 34, 12, 38);

    // Side passenger window
    sCtx.fillStyle = '#0f172a';
    sCtx.fillRect(x + 48, 32, 66, 44);
    sCtx.fillStyle = '#38bdf8';
    sCtx.globalAlpha = 0.25;
    sCtx.fillRect(x + 52, 36, 58, 12);
    sCtx.globalAlpha = 1;
  }

  // Destination LED display on side
  sCtx.fillStyle = '#111827';
  sCtx.fillRect(216, 12, 82, 16);
  sCtx.fillStyle = '#fb923c';
  sCtx.font = 'bold 12px monospace';
  sCtx.textAlign = 'center';
  sCtx.fillText('総武線 けんちゃん', 257, 24);

  // Train Front Face
  const frontC = makeCanvas(160, 160);
  const fCtx = frontC.getContext('2d');
  fCtx.fillStyle = '#e2e8f0';
  fCtx.fillRect(0, 0, 160, 160);
  // Canary yellow front wrap
  fCtx.fillStyle = '#ffd400';
  fCtx.fillRect(0, 102, 160, 38);
  fCtx.fillRect(0, 12, 160, 14);
  // Front windshield
  fCtx.fillStyle = '#0f172a';
  fCtx.fillRect(16, 28, 128, 66);
  // Destination sign
  fCtx.fillStyle = '#22c55e';
  fCtx.font = '900 18px system-ui, sans-serif';
  fCtx.textAlign = 'center';
  fCtx.fillText('各駅停車', 80, 48);
  // Headlights
  fCtx.fillStyle = '#fef08a';
  fCtx.beginPath();
  fCtx.arc(32, 118, 10, 0, Math.PI * 2);
  fCtx.arc(128, 118, 10, 0, Math.PI * 2);
  fCtx.fill();

  // JR East Sobu Line Station Sign ("けんちゃん駅")
  const stationC = makeCanvas(512, 144);
  const stCtx = stationC.getContext('2d');
  stCtx.fillStyle = '#ffffff';
  stCtx.fillRect(0, 0, 512, 144);
  stCtx.strokeStyle = '#334155';
  stCtx.lineWidth = 8;
  stCtx.strokeRect(4, 4, 504, 136);

  // Iconic JR Sobu yellow horizontal band with green square
  stCtx.fillStyle = '#ffd400';
  stCtx.fillRect(12, 82, 488, 22);
  stCtx.fillStyle = '#16a34a';
  stCtx.fillRect(228, 79, 56, 28);

  // Station Name
  stCtx.fillStyle = '#0f172a';
  stCtx.textAlign = 'center';
  stCtx.font = '900 44px "Hiragino Kaku Gothic ProN", system-ui, sans-serif';
  stCtx.fillText('けんちゃん', 256, 54);
  stCtx.font = '700 18px system-ui, sans-serif';
  stCtx.fillStyle = '#475569';
  stCtx.fillText('KENCHAN STATION  [JB-77]', 256, 75);

  // Adjacent stations
  stCtx.fillStyle = '#1e293b';
  stCtx.font = '800 22px system-ui, sans-serif';
  stCtx.textAlign = 'left';
  stCtx.fillText('◀ マイクラ', 26, 128);
  stCtx.textAlign = 'right';
  stCtx.fillText('フィーバー ▶', 486, 128);

  return {
    side: finalizeTexture(sideC),
    front: finalizeTexture(frontC),
    station: finalizeTexture(stationC),
  };
}

// 6. Playfield Surface Art Texture (High-contrast arcade neon board)
export function createPlayfieldTexture() {
  const c = makeCanvas(1024, 1792);
  const ctx = c.getContext('2d');

  // Rich arcade midnight gradient so silver ball + vibrant motifs POP
  const bg = ctx.createLinearGradient(0, 0, 0, 1792);
  bg.addColorStop(0, '#0f172a');
  bg.addColorStop(0.38, '#172554');
  bg.addColorStop(0.72, '#1e1b4b');
  bg.addColorStop(1, '#090d1f');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 1024, 1792);

  // Subtle geometric arcade grid
  ctx.strokeStyle = 'rgba(56, 189, 248, 0.08)';
  ctx.lineWidth = 2;
  for (let x = 0; x < 1024; x += 64) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, 1792);
    ctx.stroke();
  }
  for (let y = 0; y < 1792; y += 64) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(1024, y);
    ctx.stroke();
  }

  // Rainbow Pencil Arc highlight at top-left
  const rainbow = ['#ef4444', '#f97316', '#facc15', '#22c55e', '#38bdf8', '#6366f1', '#ec4899'];
  rainbow.forEach((col, i) => {
    ctx.strokeStyle = col;
    ctx.globalAlpha = 0.28;
    ctx.lineWidth = 10;
    ctx.beginPath();
    ctx.arc(465, 520, 395 - i * 14, Math.PI * 1.05, Math.PI * 1.92);
    ctx.stroke();
  });
  ctx.globalAlpha = 1;

  // Center Jackpot Emblem ("けんちゃんピンボール GEMINI")
  ctx.save();
  ctx.translate(465, 1045);

  const ringGrad = ctx.createRadialGradient(0, 0, 40, 0, 0, 210);
  ringGrad.addColorStop(0, 'rgba(250, 204, 21, 0.34)');
  ringGrad.addColorStop(0.65, 'rgba(56, 189, 248, 0.16)');
  ringGrad.addColorStop(1, 'rgba(56, 189, 248, 0)');
  ctx.fillStyle = ringGrad;
  ctx.beginPath();
  ctx.arc(0, 0, 210, 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeStyle = '#facc15';
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.arc(0, 0, 155, 0, Math.PI * 2);
  ctx.stroke();

  ctx.strokeStyle = '#38bdf8';
  ctx.lineWidth = 4;
  ctx.setLineDash([14, 10]);
  ctx.beginPath();
  ctx.arc(0, 0, 174, 0, Math.PI * 2);
  ctx.stroke();
  ctx.setLineDash([]);

  ctx.fillStyle = '#fde047';
  ctx.font = '900 44px "Hiragino Maru Gothic ProN", system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('けんちゃん', 0, -24);
  ctx.fillStyle = '#ffffff';
  ctx.font = '900 46px system-ui, sans-serif';
  ctx.fillText('PINBALL', 0, 28);
  ctx.fillStyle = '#38bdf8';
  ctx.font = '800 22px system-ui, sans-serif';
  ctx.fillText('✦ GEMINI EDITION ✦', 0, 68);
  ctx.restore();

  // Directional glowing lane arrows toward key zones
  const drawLaneArrows = (x, y, angle, color, label) => {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(angle);
    for (let i = 0; i < 3; i++) {
      ctx.fillStyle = color;
      ctx.globalAlpha = 0.85 - i * 0.22;
      ctx.beginPath();
      ctx.moveTo(0, -i * 34 - 28);
      ctx.lineTo(24, -i * 34);
      ctx.lineTo(-24, -i * 34);
      ctx.closePath();
      ctx.fill();
    }
    ctx.globalAlpha = 0.95;
    ctx.fillStyle = '#ffffff';
    ctx.font = '900 22px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(label, 0, 32);
    ctx.restore();
  };

  // Left: Numberblocks target arrow
  drawLaneArrows(160, 1060, -0.45, '#ef4444', '1-5 BLOCKS');
  // Center-Left: Minecraft Bumper zone
  drawLaneArrows(330, 820, -0.18, '#38bdf8', 'MINECRAFT');
  // Center-Right: Corn Soup
  drawLaneArrows(645, 920, 0.2, '#facc15', 'CORN SOUP');
  // Right: Highway ETC Ramp
  drawLaneArrows(790, 990, 0.08, '#22c55e', 'ETC 高速');

  // Plunger lane stripes on far right (x ~ 920..1000)
  ctx.fillStyle = 'rgba(250, 204, 21, 0.14)';
  ctx.fillRect(910, 420, 96, 1340);
  for (let y = 520; y < 1700; y += 90) {
    ctx.fillStyle = 'rgba(250, 204, 21, 0.35)';
    ctx.beginPath();
    ctx.moveTo(958, y);
    ctx.lineTo(988, y + 36);
    ctx.lineTo(928, y + 36);
    ctx.closePath();
    ctx.fill();
  }

  // Flipper danger zone gentle guide
  ctx.strokeStyle = 'rgba(244, 63, 94, 0.38)';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.arc(465, 1630, 110, Math.PI * 1.15, Math.PI * 1.85);
  ctx.stroke();

  return finalizeTexture(c);
}

// 7. Backbox Header Sign ("けんちゃんピンボール GEMINI")
export function createBackboxBannerTexture() {
  const c = makeCanvas(1024, 256);
  const ctx = c.getContext('2d');

  const bg = ctx.createLinearGradient(0, 0, 1024, 256);
  bg.addColorStop(0, '#4f46e5');
  bg.addColorStop(0.5, '#db2777');
  bg.addColorStop(1, '#f59e0b');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 1024, 256);

  // Starburst rays
  ctx.save();
  ctx.translate(512, 128);
  for (let i = 0; i < 24; i++) {
    ctx.rotate((Math.PI * 2) / 24);
    ctx.fillStyle = 'rgba(255,255,255,0.08)';
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(600, -18);
    ctx.lineTo(600, 18);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();

  // Golden Arcade Border
  ctx.strokeStyle = '#fef08a';
  ctx.lineWidth = 14;
  ctx.strokeRect(10, 10, 1004, 236);

  // Title text with bold outline
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = '900 94px "Hiragino Maru Gothic ProN", system-ui, sans-serif';
  ctx.lineWidth = 18;
  ctx.strokeStyle = '#0f172a';
  ctx.strokeText('けんちゃんピンボール', 512, 108);

  const textGrad = ctx.createLinearGradient(0, 50, 0, 160);
  textGrad.addColorStop(0, '#ffffff');
  textGrad.addColorStop(0.5, '#fef08a');
  textGrad.addColorStop(1, '#fb923c');
  ctx.fillStyle = textGrad;
  ctx.fillText('けんちゃんピンボール', 512, 108);

  // Subtitle pills
  ctx.fillStyle = '#0f172a';
  ctx.fillRect(190, 178, 644, 48);
  ctx.strokeStyle = '#38bdf8';
  ctx.lineWidth = 4;
  ctx.strokeRect(190, 178, 644, 48);
  ctx.fillStyle = '#7dd3fc';
  ctx.font = '900 28px system-ui, sans-serif';
  ctx.fillText('★ GEMINI EDITION ★  SUPER JACKPOT 3D', 512, 204);

  return finalizeTexture(c);
}
