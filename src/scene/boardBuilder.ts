import * as THREE from 'three';
import { XQ_COLS, XQ_ROWS } from '../engine/xiangqiEngine';

export const XQ_CELL = 1.14;

export interface XiangqiBoardVisuals {
  group: THREE.Group;
  intersectionMeshes: THREE.Mesh[][];
  highlightMeshes: THREE.Mesh[][];
  lastMoveMeshes: THREE.Mesh[][];
  checkHalo: THREE.Mesh;
  hintFromHalo: THREE.Mesh;
  hintToHalo: THREE.Mesh;
}

export function xiangqiToWorld(r: number, c: number): THREE.Vector3 {
  return new THREE.Vector3((c - 4) * XQ_CELL, 0, (r - 4.5) * XQ_CELL);
}

/**
 * Draws a crisp, high-resolution traditional Xiangqi board texture (9x10 intersections,
 * Palace diagonals, Sở Hà - Hán Giới river, and L-shaped position markers).
 */
function createXiangqiBoardTexture(): THREE.CanvasTexture {
  const W = 1024;
  const H = 1138;
  const cvs = document.createElement('canvas');
  cvs.width = W;
  cvs.height = H;
  const ctx = cvs.getContext('2d')!;

  // Warm Imperial Sandalwood / Rosewood surface
  const woodGrad = ctx.createLinearGradient(0, 0, W, H);
  woodGrad.addColorStop(0, '#efd3a2');
  woodGrad.addColorStop(0.5, '#e2be84');
  woodGrad.addColorStop(1, '#d7ae6e');
  ctx.fillStyle = woodGrad;
  ctx.fillRect(0, 0, W, H);

  // Subtle wood grain lines
  ctx.strokeStyle = 'rgba(130, 82, 36, 0.09)';
  ctx.lineWidth = 2;
  for (let y = 0; y < H; y += 10) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.bezierCurveTo(W * 0.33, y + 5, W * 0.66, y - 5, W, y);
    ctx.stroke();
  }

  // Exact grid mapping matching world plane dimensions (9.2 * XQ_CELL x 10.2 * XQ_CELL)
  // Top-left intersection (r=0, c=0) to bottom-right (r=9, c=8)
  const padX = W * (0.6 / 9.2);
  const padY = H * (0.6 / 10.2);
  const stepX = (W - padX * 2) / 8;
  const stepY = (H - padY * 2) / 9;

  const gx = (c: number): number => padX + c * stepX;
  const gy = (r: number): number => padY + r * stepY;

  // Shimmering Jade-Blue River Band between row 4 and row 5
  const riverGrad = ctx.createLinearGradient(gx(0), gy(4), gx(0), gy(5));
  riverGrad.addColorStop(0, 'rgba(14, 116, 144, 0.16)');
  riverGrad.addColorStop(0.5, 'rgba(56, 189, 248, 0.25)');
  riverGrad.addColorStop(1, 'rgba(14, 116, 144, 0.16)');
  ctx.fillStyle = riverGrad;
  ctx.fillRect(gx(0), gy(4), gx(8) - gx(0), stepY);

  // Outer decorative double frame
  ctx.strokeStyle = '#3b1d0e';
  ctx.lineWidth = 7;
  ctx.strokeRect(gx(0) - 14, gy(0) - 14, gx(8) - gx(0) + 28, gy(9) - gy(0) + 28);

  // Main grid lines
  ctx.strokeStyle = '#3b1d0e';
  ctx.lineWidth = 4;

  // 10 Horizontal lines
  for (let r = 0; r < XQ_ROWS; r++) {
    ctx.beginPath();
    ctx.moveTo(gx(0), gy(r));
    ctx.lineTo(gx(8), gy(r));
    ctx.stroke();
  }

  // 9 Vertical lines (outer borders cross river, inner 1..7 split across river)
  for (let c = 0; c < XQ_COLS; c++) {
    if (c === 0 || c === 8) {
      ctx.beginPath();
      ctx.moveTo(gx(c), gy(0));
      ctx.lineTo(gx(c), gy(9));
      ctx.stroke();
    } else {
      ctx.beginPath();
      ctx.moveTo(gx(c), gy(0));
      ctx.lineTo(gx(c), gy(4));
      ctx.stroke();

      ctx.beginPath();
      ctx.moveTo(gx(c), gy(5));
      ctx.lineTo(gx(c), gy(9));
      ctx.stroke();
    }
  }

  // Palace 3x3 Diagonals (Cửu Cung)
  ctx.lineWidth = 3.5;
  const drawPalace = (rTop: number, rBot: number): void => {
    ctx.beginPath();
    ctx.moveTo(gx(3), gy(rTop));
    ctx.lineTo(gx(5), gy(rBot));
    ctx.moveTo(gx(5), gy(rTop));
    ctx.lineTo(gx(3), gy(rBot));
    ctx.stroke();
  };
  drawPalace(0, 2);
  drawPalace(7, 9);

  // Traditional L-shaped Crosshair Markers for Cannons & Soldiers
  const drawCrosshair = (r: number, c: number): void => {
    const cx = gx(c);
    const cy = gy(r);
    const g = 9;
    const l = 18;
    ctx.lineWidth = 3;
    const sides: Array<[number, number]> = [
      [-1, -1],
      [1, -1],
      [-1, 1],
      [1, 1],
    ];
    for (const [sx, sy] of sides) {
      if ((c === 0 && sx < 0) || (c === 8 && sx > 0)) continue;
      ctx.beginPath();
      ctx.moveTo(cx + sx * g, cy + sy * (g + l));
      ctx.lineTo(cx + sx * g, cy + sy * g);
      ctx.lineTo(cx + sx * (g + l), cy + sy * g);
      ctx.stroke();
    }
  };

  drawCrosshair(2, 1);
  drawCrosshair(2, 7);
  drawCrosshair(7, 1);
  drawCrosshair(7, 7);
  for (let c = 0; c < XQ_COLS; c += 2) {
    drawCrosshair(3, c);
    drawCrosshair(6, c);
  }

  // River Inscription: 楚 河 (SỞ HÀ)  •  漢 界 (HÁN GIỚI)
  ctx.fillStyle = '#4a2410';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const riverY = (gy(4) + gy(5)) / 2;
  ctx.font = 'bold 42px "KaiTi", "Noto Serif SC", "Segoe UI", serif';
  ctx.fillText('楚 河  •  SỞ HÀ', (gx(1) + gx(3)) / 2, riverY);
  ctx.fillText('HÁN GIỚI  •  漢 界', (gx(5) + gx(7)) / 2, riverY);

  const tex = new THREE.CanvasTexture(cvs);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

export function buildXiangqiBoard(): XiangqiBoardVisuals {
  const group = new THREE.Group();

  const boardW = 9.2 * XQ_CELL;
  const boardD = 10.2 * XQ_CELL;

  // Mahogany Outer Pedestal
  const pedestal = new THREE.Mesh(
    new THREE.BoxGeometry(boardW + 0.9, 0.54, boardD + 0.9),
    new THREE.MeshStandardMaterial({ color: 0x26140c, roughness: 0.46, metalness: 0.16 })
  );
  pedestal.position.y = -0.32;
  pedestal.receiveShadow = true;
  group.add(pedestal);

  // Brushed Gold Rim
  const goldRim = new THREE.Mesh(
    new THREE.BoxGeometry(boardW + 0.22, 0.58, boardD + 0.22),
    new THREE.MeshStandardMaterial({ color: 0xe2b740, roughness: 0.22, metalness: 0.85 })
  );
  goldRim.position.y = -0.31;
  group.add(goldRim);

  // Top Engraved Xiangqi Surface
  const topBoard = new THREE.Mesh(
    new THREE.BoxGeometry(boardW, 0.12, boardD),
    new THREE.MeshStandardMaterial({
      map: createXiangqiBoardTexture(),
      roughness: 0.36,
      metalness: 0.05,
    })
  );
  topBoard.position.y = -0.06;
  topBoard.receiveShadow = true;
  group.add(topBoard);

  const intersectionMeshes: THREE.Mesh[][] = [];
  const highlightMeshes: THREE.Mesh[][] = [];
  const lastMoveMeshes: THREE.Mesh[][] = [];

  const hitGeo = new THREE.CylinderGeometry(XQ_CELL * 0.46, XQ_CELL * 0.46, 0.08, 16);
  const hitMat = new THREE.MeshBasicMaterial({ visible: false });

  for (let r = 0; r < XQ_ROWS; r++) {
    intersectionMeshes[r] = [];
    highlightMeshes[r] = [];
    lastMoveMeshes[r] = [];

    for (let c = 0; c < XQ_COLS; c++) {
      const pos = xiangqiToWorld(r, c);

      // Invisible clickable target on each grid intersection
      const hit = new THREE.Mesh(hitGeo, hitMat);
      hit.position.set(pos.x, 0.02, pos.z);
      hit.userData = { r, c };
      group.add(hit);
      intersectionMeshes[r][c] = hit;

      // Soft Last-Move glow disc
      const lm = new THREE.Mesh(
        new THREE.RingGeometry(0.12, 0.48, 28),
        new THREE.MeshBasicMaterial({
          color: 0xfacc15,
          side: THREE.DoubleSide,
          transparent: true,
          opacity: 0.36,
          depthWrite: false,
        })
      );
      lm.rotation.x = -Math.PI / 2;
      lm.position.set(pos.x, 0.008, pos.z);
      lm.visible = false;
      group.add(lm);
      lastMoveMeshes[r][c] = lm;

      // Legal-Move Glowing Ring
      const hl = new THREE.Mesh(
        new THREE.RingGeometry(0.22, 0.4, 32),
        new THREE.MeshBasicMaterial({
          color: 0x38bdf8,
          side: THREE.DoubleSide,
          transparent: true,
          opacity: 0.92,
          depthWrite: false,
        })
      );
      hl.rotation.x = -Math.PI / 2;
      hl.position.set(pos.x, 0.016, pos.z);
      hl.visible = false;
      group.add(hl);
      highlightMeshes[r][c] = hl;
    }
  }

  const makeSpecialHalo = (inner: number, outer: number, colorHex: number): THREE.Mesh => {
    const m = new THREE.Mesh(
      new THREE.RingGeometry(inner, outer, 32),
      new THREE.MeshBasicMaterial({
        color: colorHex,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.92,
        depthWrite: false,
      })
    );
    m.rotation.x = -Math.PI / 2;
    m.position.y = 0.025;
    m.visible = false;
    group.add(m);
    return m;
  };

  const checkHalo = makeSpecialHalo(0.42, 0.58, 0xef4444);
  const hintFromHalo = makeSpecialHalo(0.32, 0.52, 0x4ade80);
  const hintToHalo = makeSpecialHalo(0.32, 0.52, 0xfacc15);

  return {
    group,
    intersectionMeshes,
    highlightMeshes,
    lastMoveMeshes,
    checkHalo,
    hintFromHalo,
    hintToHalo,
  };
}
