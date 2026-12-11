import * as THREE from 'three';
import {
  DYNASTIES,
  DynastyKey,
  PieceSkinMode,
  SideColor,
  XIANGQI_UNITS,
  XiangqiType,
} from '../data/dynasties';

export interface PieceJoints {
  warriorRoot: THREE.Group;
  hips?: THREE.Group;
  torso?: THREE.Group;
  head?: THREE.Group;
  cape?: THREE.Mesh;
  flag?: THREE.Mesh;
  mountGroup?: THREE.Group;
  mountLegs?: THREE.Group[];
  trunk?: THREE.Group;
  wheels?: THREE.Mesh[];
  cannonBarrel?: THREE.Group;
  leftLeg?: THREE.Group;
  rightLeg?: THREE.Group;
  leftArm?: THREE.Group;
  rightArm?: THREE.Group;
  baseRing: THREE.Mesh;
}

export interface XiangqiPieceUserData {
  r: number;
  c: number;
  type: XiangqiType;
  color: SideColor;
  dynastyKey: DynastyKey;
  skinMode: PieceSkinMode;
  crossedRiver?: boolean;
  phaseOffset: number;
  selected?: boolean;
  joints: PieceJoints;
}

const classicDiscTexCache = new Map<string, THREE.CanvasTexture>();
const chibiBadgeCache = new Map<string, THREE.CanvasTexture>();
const chibiFaceCache = new Map<string, THREE.CanvasTexture>();

/**
 * Traditional Carved Wood / Jade Disc Top Texture (Classic Xiangqi Mode)
 */
function getClassicDiscTexture(type: XiangqiType, color: SideColor): THREE.CanvasTexture {
  const key = `${type}_${color}`;
  const cached = classicDiscTexCache.get(key);
  if (cached) return cached;

  const meta = XIANGQI_UNITS[type];
  const hanzi = color === 'r' ? meta.hanziRed : meta.hanziBlack;
  const inkColor = color === 'r' ? '#c81e1e' : '#0f172a';
  const accentRing = color === 'r' ? '#d97706' : '#0284c7';

  const cvs = document.createElement('canvas');
  cvs.width = 512;
  cvs.height = 512;
  const ctx = cvs.getContext('2d')!;

  // Warm polished Boxwood / Ivory grain radial gradient
  const grad = ctx.createRadialGradient(220, 200, 30, 256, 256, 250);
  grad.addColorStop(0, '#fff8e7');
  grad.addColorStop(0.7, '#f3dcb3');
  grad.addColorStop(1, '#d6b074');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 512, 512);

  // Double engraved traditional rings
  ctx.beginPath();
  ctx.arc(256, 256, 222, 0, Math.PI * 2);
  ctx.lineWidth = 14;
  ctx.strokeStyle = inkColor;
  ctx.stroke();

  ctx.beginPath();
  ctx.arc(256, 256, 198, 0, Math.PI * 2);
  ctx.lineWidth = 5;
  ctx.strokeStyle = accentRing;
  ctx.stroke();

  // Embossed gold highlight shadow under character
  ctx.fillStyle = 'rgba(255, 255, 255, 0.7)';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = '900 225px "KaiTi", "STKaiti", "Noto Serif SC", "Microsoft YaHei", serif';
  ctx.fillText(hanzi, 260, 234);

  // Main Calligraphy Character
  ctx.fillStyle = inkColor;
  ctx.fillText(hanzi, 256, 230);

  // Subtle Vietnamese label pill at bottom of disc so everyone reads pieces effortlessly!
  ctx.fillStyle = inkColor;
  ctx.font = '800 44px "Segoe UI", system-ui, sans-serif';
  ctx.fillText(meta.viTag, 256, 382);

  const tex = new THREE.CanvasTexture(cvs);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  classicDiscTexCache.set(key, tex);
  return tex;
}

/**
 * Pedestal Role Medallion Badge for Chibi 3D Mode (Hanzi + Vietnamese Tag!)
 */
function getChibiBadgeTexture(type: XiangqiType, color: SideColor): THREE.CanvasTexture {
  const key = `badge_${type}_${color}`;
  const cached = chibiBadgeCache.get(key);
  if (cached) return cached;

  const meta = XIANGQI_UNITS[type];
  const hanzi = color === 'r' ? meta.hanziRed : meta.hanziBlack;
  const rim = color === 'r' ? '#fbbf24' : '#38bdf8';

  const cvs = document.createElement('canvas');
  cvs.width = 128;
  cvs.height = 128;
  const ctx = cvs.getContext('2d')!;

  ctx.beginPath();
  ctx.arc(64, 64, 58, 0, Math.PI * 2);
  ctx.fillStyle = color === 'r' ? '#7f1d1d' : '#0f172a';
  ctx.fill();
  ctx.lineWidth = 8;
  ctx.strokeStyle = rim;
  ctx.stroke();

  ctx.fillStyle = '#fef08a';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = '900 54px "KaiTi", "Microsoft YaHei", serif';
  ctx.fillText(hanzi, 64, 48);

  ctx.fillStyle = '#ffffff';
  ctx.font = '800 20px "Segoe UI", sans-serif';
  ctx.fillText(meta.viTag, 64, 96);

  const tex = new THREE.CanvasTexture(cvs);
  tex.colorSpace = THREE.SRGBColorSpace;
  chibiBadgeCache.set(key, tex);
  return tex;
}

function getChibiFaceTexture(
  skinHex: number,
  hasBeard: boolean,
  isScholar: boolean
): THREE.CanvasTexture {
  const key = `${skinHex}_${hasBeard}_${isScholar}`;
  const cached = chibiFaceCache.get(key);
  if (cached) return cached;

  const cvs = document.createElement('canvas');
  cvs.width = 512;
  cvs.height = 256;
  const ctx = cvs.getContext('2d')!;

  ctx.fillStyle = `#${skinHex.toString(16).padStart(6, '0')}`;
  ctx.fillRect(0, 0, 512, 256);

  const cx = 256;
  const cy = 136;

  // Rosy Chibi cheeks
  ctx.fillStyle = 'rgba(244, 63, 94, 0.34)';
  ctx.beginPath();
  ctx.ellipse(cx - 56, cy + 20, 22, 12, 0, 0, Math.PI * 2);
  ctx.ellipse(cx + 56, cy + 20, 22, 12, 0, 0, Math.PI * 2);
  ctx.fill();

  // Expressive brows
  ctx.strokeStyle = '#241812';
  ctx.lineWidth = isScholar ? 5.5 : 7;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(cx - 60, cy - 42);
  ctx.lineTo(cx - 18, cy - 30);
  ctx.moveTo(cx + 60, cy - 42);
  ctx.lineTo(cx + 18, cy - 30);
  ctx.stroke();

  // Big Sparkling Anime Chibi Eyes
  const irisGlow = isScholar ? '#06b6d4' : '#f59e0b';
  for (const side of [-1, 1]) {
    const ex = cx + side * 38;
    const ey = cy - 4;
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.ellipse(ex, ey, 21, 25, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#18181b';
    ctx.beginPath();
    ctx.ellipse(ex, ey + 2, 15.5, 19.5, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = irisGlow;
    ctx.beginPath();
    ctx.ellipse(ex, ey + 10, 10, 7.5, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(ex - 6, ey - 8, 6.8, 0, Math.PI * 2);
    ctx.arc(ex + 6, ey + 8, 3.2, 0, Math.PI * 2);
    ctx.fill();
  }

  // Confident Chibi smile
  ctx.strokeStyle = '#7c2d12';
  ctx.lineWidth = 4.5;
  ctx.beginPath();
  ctx.arc(cx, cy + 28, 13, 0.15 * Math.PI, 0.85 * Math.PI);
  ctx.stroke();

  if (hasBeard) {
    ctx.fillStyle = '#271c15';
    ctx.beginPath();
    ctx.moveTo(cx - 46, cy + 34);
    ctx.quadraticCurveTo(cx, cy + 94, cx + 46, cy + 34);
    ctx.quadraticCurveTo(cx, cy + 58, cx - 46, cy + 34);
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(cvs);
  tex.colorSpace = THREE.SRGBColorSpace;
  chibiFaceCache.set(key, tex);
  return tex;
}

/**
 * Builds either:
 * 1) Classic 3D Carved Wooden/Jade Xiangqi Disc (`skinMode === 'classic'`), OR
 * 2) Adorable 3D Chibi Xiangqi Unit (`skinMode === 'chibi'`) with unmistakable 3D silhouettes:
 *    - k (Tướng): Tallest Emperor/General + Golden Dragon Crown + Glowing Sword
 *    - a (Sĩ): Mandarin Scholar Robe + Winged Hat + Feather Strategist Fan
 *    - e (Tượng): Cute Plump 3D War Elephant (Trunk, Ivory Tusks, Big Ears, Golden Saddle!)
 *    - r (Xe): Bronze-Armored Ancient War Chariot (2 Golden Wheels + Banner + Ram Shield!)
 *    - h (Mã): Plump Chibi Warhorse + Cavalry Rider with Red-Tasseled Spear!
 *    - c (Pháo): Golden Dragon Brass Siege Cannon on Wheeled Carriage + Glowing Fuse!
 *    - p (Tốt): Compact Foot-Soldier with Rattan Hat & Shield (+ Fiery Aura once Crossed River!)
 */
export function buildXiangqiPiece(
  type: XiangqiType,
  color: SideColor,
  dynastyKey: DynastyKey,
  skinMode: PieceSkinMode,
  crossedRiver = false
): THREE.Group {
  const dyn = DYNASTIES[dynastyKey];
  const root = new THREE.Group();

  // ==================== SKIN 1: CLASSIC 3D WOODEN XIANGQI DISC ====================
  if (skinMode === 'classic') {
    const warriorRoot = new THREE.Group();
    root.add(warriorRoot);

    const sideBodyMat = new THREE.MeshStandardMaterial({
      color: color === 'r' ? 0xe5be83 : 0xd4aa6a,
      roughness: 0.3,
      metalness: 0.12,
    });
    const topMat = new THREE.MeshStandardMaterial({
      map: getClassicDiscTexture(type, color),
      roughness: 0.28,
      metalness: 0.08,
    });

    const disc = new THREE.Mesh(
      new THREE.CylinderGeometry(0.45, 0.48, 0.21, 36),
      [sideBodyMat, topMat, sideBodyMat]
    );
    disc.position.y = 0.105;
    // Keep calligraphy upright toward the Red player at the bottom of the screen!
    disc.rotation.y = -Math.PI / 2;
    disc.castShadow = true;
    disc.receiveShadow = true;
    warriorRoot.add(disc);

    const baseRing = new THREE.Mesh(
      new THREE.TorusGeometry(0.47, 0.028, 12, 36),
      new THREE.MeshStandardMaterial({
        color: color === 'r' ? 0xef4444 : 0x38bdf8,
        emissive: color === 'r' ? 0x7f1d1d : 0x0c4a6e,
        emissiveIntensity: 0.35,
        roughness: 0.22,
        metalness: 0.85,
      })
    );
    baseRing.rotation.x = Math.PI / 2;
    baseRing.position.y = 0.03;
    root.add(baseRing);

    root.userData = {
      r: 0,
      c: 0,
      type,
      color,
      dynastyKey,
      skinMode,
      crossedRiver,
      phaseOffset: Math.random() * Math.PI * 2,
      joints: { warriorRoot, baseRing },
    } satisfies XiangqiPieceUserData;
    return root;
  }

  // ==================== SKIN 2: 3D CHIBI WARRIORS, ELEPHANTS, CANNONS & CHARIOTS ====================
  const isGeneral = type === 'k';
  const isAdvisor = type === 'a';
  const isElephant = type === 'e';
  const isChariot = type === 'r';
  const isHorse = type === 'h';
  const isCannon = type === 'c';
  const isPawn = type === 'p';

  // Side-distinct Pedestal (Warm Red-Gold vs Dark Slate-Cyan so Red vs Black is 100% unmistakable!)
  const pedHeight = isGeneral ? 0.2 : isPawn ? 0.1 : 0.14;
  const pedRadius = isGeneral ? 0.48 : isPawn ? 0.39 : 0.45;

  const pedMat = new THREE.MeshStandardMaterial({
    color: color === 'r' ? 0xfff1dc : 0x151d2e,
    roughness: 0.28,
    metalness: 0.55,
  });
  const ped = new THREE.Mesh(
    new THREE.CylinderGeometry(pedRadius * 0.92, pedRadius, pedHeight, 32),
    pedMat
  );
  ped.position.y = pedHeight / 2;
  ped.castShadow = true;
  ped.receiveShadow = true;
  root.add(ped);

  const ringColor = color === 'r' ? 0xef4444 : 0x38bdf8;
  const baseRing = new THREE.Mesh(
    new THREE.TorusGeometry(pedRadius * 0.95, isGeneral ? 0.038 : 0.028, 12, 36),
    new THREE.MeshStandardMaterial({
      color: isGeneral ? 0xfacc15 : ringColor,
      emissive: isGeneral ? 0xf59e0b : ringColor,
      emissiveIntensity: crossedRiver && isPawn ? 0.75 : 0.32,
      roughness: 0.2,
      metalness: 0.85,
    })
  );
  baseRing.rotation.x = Math.PI / 2;
  baseRing.position.y = pedHeight;
  root.add(baseRing);

  // Front & Back Hanzi + Vietnamese Role Medallions
  const badgeMat = new THREE.MeshBasicMaterial({
    map: getChibiBadgeTexture(type, color),
    transparent: true,
    side: THREE.DoubleSide,
  });
  for (const dir of [1, -1]) {
    const badge = new THREE.Mesh(new THREE.PlaneGeometry(0.27, 0.27), badgeMat);
    badge.position.set(0, pedHeight + 0.06, dir * (pedRadius * 0.96));
    badge.rotation.x = dir * -0.42;
    if (dir < 0) badge.rotation.y = Math.PI;
    root.add(badge);
  }

  // Materials tinted cleanly by side + dynasty
  const mainHex = color === 'r' ? dyn.primaryColor : dyn.secondaryColor;
  const trimHex = color === 'r' ? dyn.goldColor : 0x38bdf8;

  const primaryMat = new THREE.MeshStandardMaterial({
    color: mainHex,
    roughness: 0.35,
    metalness: 0.32,
  });
  const armorMat = new THREE.MeshStandardMaterial({
    color: color === 'r' ? 0x7f1d1d : 0x1e293b,
    roughness: 0.26,
    metalness: 0.72,
  });
  const goldMat = new THREE.MeshStandardMaterial({
    color: trimHex,
    roughness: 0.2,
    metalness: 0.9,
  });
  const woodMat = new THREE.MeshStandardMaterial({
    color: 0x5c361e,
    roughness: 0.6,
    metalness: 0.1,
  });
  const glowMat = new THREE.MeshStandardMaterial({
    color: color === 'r' ? 0xfef08a : 0x7dd3fc,
    emissive: color === 'r' ? 0xf59e0b : 0x0284c7,
    emissiveIntensity: 0.8,
    roughness: 0.15,
  });

  const warriorRoot = new THREE.Group();
  warriorRoot.position.y = pedHeight;
  root.add(warriorRoot);

  // ==================== 1. PHÁO (CANNON): GOLDEN DRAGON SIEGE CANNON ====================
  if (isCannon) {
    const carriage = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.22, 0.56), woodMat);
    carriage.position.y = 0.22;
    carriage.castShadow = true;
    warriorRoot.add(carriage);

    const wheels: THREE.Mesh[] = [];
    for (const wx of [-0.25, 0.25]) {
      const wheel = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, 0.07, 18), goldMat);
      wheel.rotation.z = Math.PI / 2;
      wheel.position.set(wx, 0.2, 0);
      wheel.castShadow = true;
      warriorRoot.add(wheel);
      wheels.push(wheel);
    }

    const cannonBarrel = new THREE.Group();
    cannonBarrel.position.set(0, 0.42, -0.05);
    warriorRoot.add(cannonBarrel);

    const barrelMat = new THREE.MeshStandardMaterial({
      color: color === 'r' ? 0xd97706 : 0x334155,
      roughness: 0.22,
      metalness: 0.9,
    });
    const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.19, 0.78, 18), barrelMat);
    barrel.rotation.x = Math.PI / 2 - 0.28;
    barrel.position.z = 0.12;
    barrel.castShadow = true;
    cannonBarrel.add(barrel);

    const muzzle = new THREE.Mesh(new THREE.TorusGeometry(0.145, 0.032, 10, 20), goldMat);
    muzzle.position.set(0, 0.11, 0.48);
    muzzle.rotation.x = -0.28;
    cannonBarrel.add(muzzle);

    // Glowing Fuse Spark at breech!
    const spark = new THREE.Mesh(new THREE.SphereGeometry(0.065, 10, 10), glowMat);
    spark.position.set(0, 0.08, -0.28);
    cannonBarrel.add(spark);

    // Cute stacked cannonballs beside carriage
    for (const bx of [-0.12, 0.12]) {
      const ball = new THREE.Mesh(new THREE.SphereGeometry(0.08, 10, 10), armorMat);
      ball.position.set(bx, 0.08, -0.26);
      warriorRoot.add(ball);
    }

    root.userData = {
      r: 0,
      c: 0,
      type,
      color,
      dynastyKey,
      skinMode,
      phaseOffset: Math.random() * Math.PI * 2,
      joints: { warriorRoot, cannonBarrel, wheels, baseRing },
    } satisfies XiangqiPieceUserData;
    return root;
  }

  // ==================== 2. XE (CHARIOT): ANCIENT ARMORED WAR CHARIOT ====================
  if (isChariot) {
    const hull = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.46, 0.58), primaryMat);
    hull.position.y = 0.34;
    hull.castShadow = true;
    warriorRoot.add(hull);

    // Armored Bronze Ram Shield in front
    const frontShield = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.32, 0.48, 8, 1, false, -Math.PI * 0.45, Math.PI * 0.9), goldMat);
    frontShield.position.set(0, 0.36, 0.14);
    frontShield.castShadow = true;
    warriorRoot.add(frontShield);

    const wheels: THREE.Mesh[] = [];
    for (const wx of [-0.31, 0.31]) {
      const wheel = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.26, 0.075, 20), goldMat);
      wheel.rotation.z = Math.PI / 2;
      wheel.position.set(wx, 0.26, 0);
      wheel.castShadow = true;
      warriorRoot.add(wheel);
      wheels.push(wheel);

      const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 0.11, 12), armorMat);
      hub.rotation.z = Math.PI / 2;
      hub.position.set(wx, 0.26, 0);
      warriorRoot.add(hub);
    }

    // Cute Chibi Charioteer peeking over the armored chariot!
    const head = new THREE.Group();
    head.position.set(0, 0.58, -0.02);
    warriorRoot.add(head);

    const face = new THREE.Mesh(
      new THREE.SphereGeometry(0.2, 24, 20),
      new THREE.MeshStandardMaterial({ map: getChibiFaceTexture(dyn.skinTone, false, false), roughness: 0.42 })
    );
    face.position.y = 0.16;
    face.rotation.y = -Math.PI / 2;
    head.add(face);

    const helm = new THREE.Mesh(new THREE.ConeGeometry(0.23, 0.18, 14), goldMat);
    helm.position.y = 0.32;
    head.add(helm);

    // Tall Waving Chariot War Banner!
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.78, 8), goldMat);
    pole.position.set(-0.18, 0.85, -0.2);
    warriorRoot.add(pole);

    const flag = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.18, 0.025), primaryMat);
    flag.position.set(-0.02, 1.12, -0.2);
    warriorRoot.add(flag);

    root.userData = {
      r: 0,
      c: 0,
      type,
      color,
      dynastyKey,
      skinMode,
      phaseOffset: Math.random() * Math.PI * 2,
      joints: { warriorRoot, head, wheels, flag, baseRing },
    } satisfies XiangqiPieceUserData;
    return root;
  }

  // ==================== 3. TƯỢNG (ELEPHANT): ADORABLE CHIBI WAR ELEPHANT ====================
  if (isElephant) {
    const mountGroup = new THREE.Group();
    warriorRoot.add(mountGroup);

    const eleMat = new THREE.MeshStandardMaterial({
      color: color === 'r' ? 0xe2e8f0 : 0x64748b,
      roughness: 0.48,
      metalness: 0.06,
    });

    // Chubby round elephant body
    const body = new THREE.Mesh(new THREE.SphereGeometry(0.34, 20, 18), eleMat);
    body.scale.set(0.95, 0.88, 1.12);
    body.position.set(0, 0.46, -0.04);
    body.castShadow = true;
    mountGroup.add(body);

    // Royal Gold-Trimmed Howdah Saddle Blanket + Tower Seat
    const blanket = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.24, 0.46), primaryMat);
    blanket.position.set(0, 0.52, -0.04);
    mountGroup.add(blanket);

    const seat = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.18, 0.22, 8), goldMat);
    seat.position.set(0, 0.78, -0.04);
    mountGroup.add(seat);

    // Cute Big Elephant Head + Floppy Ears + Twin White Tusks + Swinging Trunk!
    const head = new THREE.Group();
    head.position.set(0, 0.58, 0.3);
    mountGroup.add(head);

    const skull = new THREE.Mesh(new THREE.SphereGeometry(0.23, 18, 16), eleMat);
    skull.castShadow = true;
    head.add(skull);

    // Forehead Royal Gem Crown
    const gem = new THREE.Mesh(new THREE.OctahedronGeometry(0.075, 0), glowMat);
    gem.position.set(0, 0.14, 0.18);
    head.add(gem);

    // Big Floppy Chibi Ears
    for (const ex of [-0.24, 0.24]) {
      const ear = new THREE.Mesh(new THREE.SphereGeometry(0.16, 12, 12), eleMat);
      ear.scale.set(0.28, 1.1, 0.85);
      ear.position.set(ex, 0.02, -0.02);
      ear.rotation.y = ex > 0 ? -0.35 : 0.35;
      head.add(ear);
    }

    // Sparkling Cute Eyes
    const eyeMat = new THREE.MeshBasicMaterial({ color: 0x0f172a });
    for (const sx of [-0.12, 0.12]) {
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.035, 10, 10), eyeMat);
      eye.position.set(sx, 0.05, 0.19);
      head.add(eye);
    }

    // Twin Curved White Ivory Tusks!
    const ivoryMat = new THREE.MeshStandardMaterial({ color: 0xfffbeb, roughness: 0.2 });
    for (const tx of [-0.11, 0.11]) {
      const tusk = new THREE.Mesh(new THREE.ConeGeometry(0.038, 0.26, 10), ivoryMat);
      tusk.rotation.x = Math.PI * 0.62;
      tusk.position.set(tx, -0.1, 0.24);
      head.add(tusk);
    }

    // Articulated Cute Curved Trunk!
    const trunk = new THREE.Group();
    trunk.position.set(0, -0.04, 0.2);
    head.add(trunk);
    const trunkUpper = new THREE.Mesh(new THREE.CapsuleGeometry(0.068, 0.22, 8, 12), eleMat);
    trunkUpper.position.set(0, -0.14, 0.06);
    trunkUpper.rotation.x = 0.35;
    trunk.add(trunkUpper);
    const trunkTip = new THREE.Mesh(new THREE.SphereGeometry(0.065, 10, 10), eleMat);
    trunkTip.position.set(0, -0.25, 0.17);
    trunk.add(trunkTip);

    // 4 Stubby Elephant Pillar Legs
    const mountLegs: THREE.Group[] = [];
    const legCoords: Array<[number, number]> = [
      [-0.18, 0.18],
      [0.18, 0.18],
      [-0.18, -0.22],
      [0.18, -0.22],
    ];
    for (const [lx, lz] of legCoords) {
      const lp = new THREE.Group();
      lp.position.set(lx, 0.26, lz);
      const lm = new THREE.Mesh(new THREE.CylinderGeometry(0.088, 0.095, 0.26, 12), eleMat);
      lm.position.y = -0.13;
      lm.castShadow = true;
      lp.add(lm);
      mountGroup.add(lp);
      mountLegs.push(lp);
    }

    root.userData = {
      r: 0,
      c: 0,
      type,
      color,
      dynastyKey,
      skinMode,
      phaseOffset: Math.random() * Math.PI * 2,
      joints: { warriorRoot, mountGroup, mountLegs, head, trunk, baseRing },
    } satisfies XiangqiPieceUserData;
    return root;
  }

  // ==================== 4. HUMANOID & CAVALRY UNITS: TƯỚNG, SĨ, MÃ, TỐT ====================
  const scaleFactor = isGeneral ? 1.24 : isHorse ? 1.06 : isAdvisor ? 1.04 : 0.78;
  warriorRoot.scale.setScalar(scaleFactor);

  let mountGroup: THREE.Group | undefined;
  let mountLegs: THREE.Group[] | undefined;

  if (isHorse) {
    mountGroup = new THREE.Group();
    warriorRoot.add(mountGroup);

    const horseMat = new THREE.MeshStandardMaterial({
      color: color === 'r' ? 0xf8fafc : 0x3b2316,
      roughness: 0.45,
    });

    const hBody = new THREE.Mesh(new THREE.CapsuleGeometry(0.23, 0.4, 10, 16), horseMat);
    hBody.rotation.x = Math.PI / 2;
    hBody.position.set(0, 0.43, -0.02);
    hBody.castShadow = true;
    mountGroup.add(hBody);

    const saddle = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.26, 0.48), primaryMat);
    saddle.position.set(0, 0.41, -0.02);
    mountGroup.add(saddle);

    const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.15, 0.34, 12), horseMat);
    neck.position.set(0, 0.62, 0.22);
    neck.rotation.x = 0.35;
    mountGroup.add(neck);

    const hHead = new THREE.Group();
    hHead.position.set(0, 0.76, 0.35);
    mountGroup.add(hHead);

    const snout = new THREE.Mesh(new THREE.CapsuleGeometry(0.11, 0.19, 8, 12), horseMat);
    snout.rotation.x = Math.PI / 2.4;
    hHead.add(snout);

    for (const ex of [-0.07, 0.07]) {
      const ear = new THREE.Mesh(new THREE.ConeGeometry(0.04, 0.13, 8), horseMat);
      ear.position.set(ex, 0.15, -0.03);
      hHead.add(ear);
    }

    const eyeMat = new THREE.MeshBasicMaterial({ color: 0x0f172a });
    for (const sx of [-0.1, 0.1]) {
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.03, 8, 8), eyeMat);
      eye.position.set(sx, 0.05, 0.07);
      hHead.add(eye);
    }

    const mane = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.32, 0.13), goldMat);
    mane.position.set(0, 0.62, 0.1);
    mane.rotation.x = 0.3;
    mountGroup.add(mane);

    mountLegs = [];
    const offsets: Array<[number, number]> = [
      [-0.14, 0.21],
      [0.14, 0.21],
      [-0.14, -0.21],
      [0.14, -0.21],
    ];
    for (const [lx, lz] of offsets) {
      const lp = new THREE.Group();
      lp.position.set(lx, 0.31, lz);
      const lm = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.045, 0.31, 10), horseMat);
      lm.position.y = -0.155;
      lm.castShadow = true;
      lp.add(lm);
      mountGroup.add(lp);
      mountLegs.push(lp);
    }
  }

  const hips = new THREE.Group();
  hips.position.y = isHorse ? 0.63 : 0.26;
  if (isHorse) {
    hips.scale.setScalar(0.76);
    hips.position.z = -0.04;
  }
  warriorRoot.add(hips);

  const buildLeg = (sx: number): THREE.Group => {
    const leg = new THREE.Group();
    leg.position.set(sx, 0, 0);
    hips.add(leg);
    const boot = new THREE.Mesh(new THREE.CapsuleGeometry(0.08, 0.11, 8, 12), woodMat);
    boot.position.set(0, -0.14, 0.02);
    boot.castShadow = true;
    leg.add(boot);
    if (isHorse) {
      leg.rotation.z = sx > 0 ? -0.6 : 0.6;
      leg.rotation.x = -0.22;
    }
    return leg;
  };
  const leftLeg = buildLeg(-0.11);
  const rightLeg = buildLeg(0.11);

  const torso = new THREE.Group();
  torso.position.y = 0.02;
  hips.add(torso);

  let cape: THREE.Mesh | undefined;

  if (isGeneral) {
    const body = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.27, 0.42, 18), primaryMat);
    body.position.y = 0.2;
    body.castShadow = true;
    torso.add(body);

    const breastplate = new THREE.Mesh(new THREE.CylinderGeometry(0.23, 0.21, 0.24, 16), goldMat);
    breastplate.position.set(0, 0.24, 0.02);
    torso.add(breastplate);

    const fur = new THREE.Mesh(
      new THREE.TorusGeometry(0.23, 0.06, 10, 20),
      new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.85 })
    );
    fur.rotation.x = Math.PI / 2;
    fur.position.y = 0.37;
    torso.add(fur);

    cape = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.48, 0.03), primaryMat);
    cape.position.set(0, 0.16, -0.22);
    cape.rotation.x = 0.22;
    cape.castShadow = true;
    torso.add(cape);
  } else if (isAdvisor) {
    // Flowing Mandarin Scholar Robe
    const robe = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.29, 0.46, 18), primaryMat);
    robe.position.y = 0.14;
    robe.castShadow = true;
    torso.add(robe);

    const sash = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.46, 0.06), goldMat);
    sash.position.set(0, 0.14, 0.2);
    torso.add(sash);
  } else {
    const tunic = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.22, 0.32, 16), primaryMat);
    tunic.position.y = 0.17;
    tunic.castShadow = true;
    torso.add(tunic);

    const armor = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.17, 0.18, 16), armorMat);
    armor.position.set(0, 0.2, 0.02);
    torso.add(armor);

    if (isHorse) {
      cape = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.36, 0.025), primaryMat);
      cape.position.set(0, 0.16, -0.19);
      cape.rotation.x = 0.28;
      torso.add(cape);
    }
  }

  // Oversized Chibi Head
  const head = new THREE.Group();
  head.position.y = isGeneral ? 0.42 : 0.38;
  torso.add(head);

  const faceMesh = new THREE.Mesh(
    new THREE.SphereGeometry(0.255, 28, 24),
    new THREE.MeshStandardMaterial({
      map: getChibiFaceTexture(dyn.skinTone, isGeneral, isAdvisor),
      roughness: 0.4,
    })
  );
  faceMesh.position.y = 0.22;
  faceMesh.rotation.y = -Math.PI / 2;
  faceMesh.castShadow = true;
  head.add(faceMesh);

  // Distinct Headgear per Role!
  const helmGroup = new THREE.Group();
  helmGroup.position.y = 0.25;
  head.add(helmGroup);

  if (isGeneral) {
    // Imperial Miện Lưu / Winged Golden General Crown!
    const crown = new THREE.Mesh(new THREE.CylinderGeometry(0.23, 0.2, 0.18, 16), goldMat);
    crown.position.y = 0.21;
    helmGroup.add(crown);

    const topBoard = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.045, 0.48), armorMat);
    topBoard.position.y = 0.31;
    helmGroup.add(topBoard);

    const finial = new THREE.Mesh(new THREE.OctahedronGeometry(0.09, 0), glowMat);
    finial.position.y = 0.42;
    helmGroup.add(finial);
  } else if (isAdvisor) {
    // Iconic Winged Mandarin Hat (Mũ Cánh Chuồn / Ô Sa)!
    const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.19, 0.21, 0.2, 16), armorMat);
    cap.position.y = 0.2;
    helmGroup.add(cap);

    const wings = new THREE.Mesh(new THREE.BoxGeometry(0.72, 0.055, 0.03), goldMat);
    wings.position.set(0, 0.2, -0.08);
    helmGroup.add(wings);
  } else if (isHorse) {
    const helm = new THREE.Mesh(
      new THREE.SphereGeometry(0.27, 18, 14, 0, Math.PI * 2, 0, Math.PI * 0.56),
      armorMat
    );
    helmGroup.add(helm);
    const plume = new THREE.Mesh(new THREE.ConeGeometry(0.08, 0.26, 10), primaryMat);
    plume.position.y = 0.35;
    helmGroup.add(plume);
  } else {
    // Pawn (Tốt): Classic Conical Rattan Soldier Hat (Nón Lính)!
    const coneHat = new THREE.Mesh(new THREE.ConeGeometry(0.37, 0.18, 18), woodMat);
    coneHat.position.y = 0.21;
    helmGroup.add(coneHat);

    const hatRim = new THREE.Mesh(new THREE.TorusGeometry(0.36, 0.022, 8, 22), primaryMat);
    hatRim.rotation.x = Math.PI / 2;
    hatRim.position.y = 0.13;
    helmGroup.add(hatRim);
  }

  // Arms & Signature Weapons
  const buildArm = (sx: number, isWeapon: boolean): THREE.Group => {
    const arm = new THREE.Group();
    arm.position.set(sx, 0.28, 0);
    torso.add(arm);

    const pauldron = new THREE.Mesh(new THREE.SphereGeometry(0.09, 10, 10), isGeneral ? goldMat : armorMat);
    arm.add(pauldron);

    const sleeve = new THREE.Mesh(new THREE.CapsuleGeometry(0.055, 0.14, 8, 10), primaryMat);
    sleeve.position.y = -0.11;
    arm.add(sleeve);

    if (isWeapon) {
      const wp = new THREE.Group();
      wp.position.set(0, -0.21, 0.05);
      arm.add(wp);

      if (isGeneral) {
        // Thượng Phương Bảo Kiếm (Glowing Imperial Greatsword)
        const guard = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.05, 0.06), goldMat);
        guard.position.z = 0.08;
        wp.add(guard);
        const blade = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.03, 0.92), glowMat);
        blade.position.z = 0.54;
        wp.add(blade);
        arm.rotation.x = -0.75;
      } else if (isAdvisor) {
        // Strategist Feather Fan (Quạt Lông Vũ Khổng Minh)
        const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.28, 8), goldMat);
        handle.rotation.x = Math.PI / 2;
        wp.add(handle);
        const fan = new THREE.Mesh(
          new THREE.CircleGeometry(0.24, 14, 0, Math.PI * 0.85),
          new THREE.MeshStandardMaterial({ color: 0xf8fafc, side: THREE.DoubleSide })
        );
        fan.position.set(0, 0.05, 0.2);
        wp.add(fan);
        arm.rotation.x = -0.8;
      } else if (isHorse) {
        // Red-Tasseled Cavalry Spear (Thương Hồng Anh)
        const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.024, 1.45, 8), woodMat);
        shaft.rotation.x = Math.PI / 2;
        shaft.position.z = 0.52;
        wp.add(shaft);
        const tassel = new THREE.Mesh(new THREE.SphereGeometry(0.065, 10, 10), primaryMat);
        tassel.position.z = 1.15;
        wp.add(tassel);
        const tip = new THREE.Mesh(new THREE.ConeGeometry(0.055, 0.26, 6), glowMat);
        tip.rotation.x = Math.PI / 2;
        tip.position.z = 1.3;
        wp.add(tip);
        arm.rotation.x = -0.5;
      } else {
        // Pawn Broadsword (Đao Ngắn)
        const blade = new THREE.Mesh(new THREE.BoxGeometry(0.075, 0.025, 0.56), armorMat);
        blade.position.z = 0.3;
        wp.add(blade);
        arm.rotation.x = -0.55;
      }
    } else if (isPawn) {
      // Pawn Round Wooden Shield
      const shield = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 0.05, 16), primaryMat);
      shield.rotation.z = Math.PI / 2;
      shield.position.set(-0.08, -0.18, 0.12);
      arm.add(shield);
      const boss = new THREE.Mesh(new THREE.SphereGeometry(0.065, 10, 10), goldMat);
      boss.position.set(-0.11, -0.18, 0.12);
      arm.add(boss);
      arm.rotation.x = -0.45;
    }

    return arm;
  };

  const rightArm = buildArm(0.25, true);
  const leftArm = buildArm(-0.25, false);

  root.userData = {
    r: 0,
    c: 0,
    type,
    color,
    dynastyKey,
    skinMode,
    crossedRiver,
    phaseOffset: Math.random() * Math.PI * 2,
    joints: {
      warriorRoot,
      hips,
      torso,
      head,
      cape,
      mountGroup,
      mountLegs,
      leftLeg,
      rightLeg,
      leftArm,
      rightArm,
      baseRing,
    },
  } satisfies XiangqiPieceUserData;

  return root;
}
