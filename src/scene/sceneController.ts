import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { DynastyKey, PieceSkinMode, SideColor, XiangqiType } from '../data/dynasties';
import { BoardCoord, XiangqiEngine, XiangqiMove, XiangqiPiece, XQ_COLS, XQ_ROWS } from '../engine/xiangqiEngine';
import { SoundEngine } from '../audio/soundEngine';
import { buildXiangqiBoard, XiangqiBoardVisuals, xiangqiToWorld, XQ_CELL } from './boardBuilder';
import { buildXiangqiPiece, XiangqiPieceUserData } from './pieceBuilder';

export type CameraPreset = 'red' | 'top' | 'black';

export interface XiangqiSceneCallbacks {
  onClickCoord: (r: number, c: number) => void;
  onHoverPiece: (data: XiangqiPieceUserData | null, clientX: number, clientY: number) => void;
}

interface RestPose {
  baseScale: number;
  warriorY: number;
  torsoY: number;
  headRotX: number;
  headRotZ: number;
  leftArmRotX: number;
  rightArmRotX: number;
  capeRotX: number;
  mountRotX: number;
}

interface ActiveAnim {
  duration: number;
  elapsed: number;
  onUpdate: (t: number, dt: number) => void;
  onComplete?: () => void;
}

interface SparkParticle {
  mesh: THREE.Mesh;
  vel: THREE.Vector3;
  life: number;
  maxLife: number;
}

interface ShockwaveVfx {
  mesh: THREE.Mesh;
  life: number;
  maxLife: number;
  maxScale: number;
}

interface SlashVfx {
  mesh: THREE.Mesh;
  life: number;
  maxLife: number;
  baseScale: number;
}

interface CameraLerpState {
  startPos: THREE.Vector3;
  endPos: THREE.Vector3;
  startTarget: THREE.Vector3;
  endTarget: THREE.Vector3;
  elapsed: number;
  duration: number;
}

const CAMERA_PRESETS: Record<CameraPreset, { pos: THREE.Vector3; target: THREE.Vector3 }> = {
  red: { pos: new THREE.Vector3(0, 14.2, 10.6), target: new THREE.Vector3(0, 0, 0.25) },
  top: { pos: new THREE.Vector3(0, 17.5, 0.01), target: new THREE.Vector3(0, 0, 0) },
  black: { pos: new THREE.Vector3(0, 14.2, -10.6), target: new THREE.Vector3(0, 0, -0.25) },
};

function easeOutCubic(t: number): number {
  return 1 - Math.pow(1 - t, 3);
}

function easeInOutQuad(t: number): number {
  return t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
}

function shortestAngleDelta(from: number, to: number): number {
  let diff = ((to - from + Math.PI) % (Math.PI * 2)) - Math.PI;
  if (diff < -Math.PI) diff += Math.PI * 2;
  return diff;
}

function keyOf(r: number, c: number): string {
  return `${r},${c}`;
}

export class XiangqiSceneController {
  private container: HTMLElement;
  private sound: SoundEngine;
  private callbacks: XiangqiSceneCallbacks;

  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private renderer: THREE.WebGLRenderer;
  private controls: OrbitControls;

  private boardVisuals: XiangqiBoardVisuals;
  private pieceLayer: THREE.Group;
  private vfxLayer: THREE.Group;
  private ambientDust: THREE.Points;

  private pieceMeshes = new Map<string, THREE.Group>();
  private restPoses = new WeakMap<THREE.Group, RestPose>();
  private animatingPieces = new WeakSet<THREE.Group>();

  private activeAnims: ActiveAnim[] = [];
  private sparks: SparkParticle[] = [];
  private shockwaves: ShockwaveVfx[] = [];
  private slashes: SlashVfx[] = [];
  private camLerp: CameraLerpState | null = null;
  private shakeTime = 0;
  private shakeIntensity = 0;
  private hitStopTime = 0;

  private raycaster = new THREE.Raycaster();
  private pointer = new THREE.Vector2();
  private downPos = { x: 0, y: 0 };

  private selectedCoord: BoardCoord | null = null;
  private legalMoves: XiangqiMove[] = [];
  private isMenuOrbit = true;
  private interactionEnabled = false;
  private cameraLocked = true; // Fixed steady view by default!

  private clock = new THREE.Clock();
  private elapsedTotal = 0;
  private rafId = 0;

  private sparkGeo = new THREE.OctahedronGeometry(0.075, 0);
  private ringGeo = new THREE.RingGeometry(0.28, 0.55, 32);
  private slashGeo = new THREE.TorusGeometry(0.75, 0.065, 8, 28, Math.PI * 1.05);

  constructor(container: HTMLElement, sound: SoundEngine, callbacks: XiangqiSceneCallbacks) {
    this.container = container;
    this.sound = sound;
    this.callbacks = callbacks;

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x0f1322);
    this.scene.fog = new THREE.FogExp2(0x0f1322, 0.01);

    const w = container.clientWidth || window.innerWidth;
    const h = container.clientHeight || window.innerHeight;
    this.camera = new THREE.PerspectiveCamera(42, w / h, 0.1, 120);
    this.camera.position.copy(CAMERA_PRESETS.red.pos);

    this.renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    this.renderer.setSize(w, h);
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.16;
    container.appendChild(this.renderer.domElement);

    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.075;
    this.controls.maxPolarAngle = Math.PI / 2 - 0.08;
    this.controls.minDistance = 5;
    this.controls.maxDistance = 50;
    this.controls.target.copy(CAMERA_PRESETS.red.target);
    this.controls.addEventListener('start', () => {
      this.camLerp = null;
    });

    this.setupLighting();

    this.boardVisuals = buildXiangqiBoard();
    this.scene.add(this.boardVisuals.group);

    this.pieceLayer = new THREE.Group();
    this.vfxLayer = new THREE.Group();
    this.scene.add(this.pieceLayer, this.vfxLayer);

    this.ambientDust = this.createAmbientDust();
    this.scene.add(this.ambientDust);

    this.bindEvents();
    this.startLoop();
  }

  private setupLighting(): void {
    const hemi = new THREE.HemisphereLight(0xfff7e6, 0x1e293b, 0.9);
    this.scene.add(hemi);

    const sun = new THREE.DirectionalLight(0xfff1d0, 2.05);
    sun.position.set(8.5, 17, 10);
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    sun.shadow.camera.near = 2;
    sun.shadow.camera.far = 45;
    const d = 9.0;
    sun.shadow.camera.left = -d;
    sun.shadow.camera.right = d;
    sun.shadow.camera.top = d;
    sun.shadow.camera.bottom = -d;
    sun.shadow.bias = -0.0005;
    this.scene.add(sun);

    const rim = new THREE.DirectionalLight(0x7dd3fc, 0.85);
    rim.position.set(-9, 9, -10);
    this.scene.add(rim);
  }

  private createAmbientDust(): THREE.Points {
    const count = 85;
    const positions = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      positions[i * 3] = (Math.random() - 0.5) * 22;
      positions[i * 3 + 1] = 0.5 + Math.random() * 8.5;
      positions[i * 3 + 2] = (Math.random() - 0.5) * 22;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    const mat = new THREE.PointsMaterial({
      color: 0xfde68a,
      size: 0.08,
      transparent: true,
      opacity: 0.42,
      depthWrite: false,
    });
    return new THREE.Points(geo, mat);
  }

  private bindEvents(): void {
    window.addEventListener('resize', this.handleResize);
    const dom = this.renderer.domElement;
    dom.addEventListener('pointerdown', this.handlePointerDown);
    dom.addEventListener('pointerup', this.handlePointerUp);
    dom.addEventListener('pointermove', this.handlePointerMove);
    dom.addEventListener('pointerleave', this.handlePointerLeave);
  }

  private currentPreset: CameraPreset = 'red';

  private handleResize = (): void => {
    const w = this.container.clientWidth || window.innerWidth;
    const h = this.container.clientHeight || window.innerHeight;
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
    if (!this.isMenuOrbit) {
      const fit = this.getFittedPreset(this.currentPreset);
      this.camLerp = null;
      this.camera.position.copy(fit.pos);
      this.controls.target.copy(fit.target);
      this.controls.update();
    }
  };

  /** Guarantees the full 9x10 Xiangqi board fits any screen (9:16 phone, 1:1, 16:9). */
  private getFittedPreset(preset: CameraPreset): { pos: THREE.Vector3; target: THREE.Vector3 } {
    const cfg = CAMERA_PRESETS[preset];
    const target = cfg.target.clone();
    const offset = cfg.pos.clone().sub(cfg.target);
    const aspect = this.camera.aspect || 1;

    if (aspect < 1 && preset !== 'top') {
      const len = offset.length();
      offset.z *= 0.4;
      offset.setLength(len);
    }

    const halfW = (9.2 * XQ_CELL) / 2 + 0.5;
    const halfD = (10.2 * XQ_CELL) / 2 + 0.5;
    const vHalf = THREE.MathUtils.degToRad(this.camera.fov / 2);
    const hHalf = Math.atan(Math.tan(vHalf) * aspect);
    const needH = halfW / Math.tan(hHalf) + halfW * 0.38;
    const needV = halfD / Math.tan(vHalf) + 0.8;
    const need = Math.max(needH, needV) * 1.03;
    const len = offset.length();
    if (need > len) offset.multiplyScalar(need / len);

    return { pos: target.clone().add(offset), target };
  }

  private updatePointerNDC(e: PointerEvent): void {
    const rect = this.renderer.domElement.getBoundingClientRect();
    this.pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    this.pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
  }

  private handlePointerDown = (e: PointerEvent): void => {
    this.downPos = { x: e.clientX, y: e.clientY };
  };

  private handlePointerUp = (e: PointerEvent): void => {
    if (!this.interactionEnabled) return;
    if (Math.hypot(e.clientX - this.downPos.x, e.clientY - this.downPos.y) > 7) return;

    this.updatePointerNDC(e);
    this.raycaster.setFromCamera(this.pointer, this.camera);

    const pieceHits = this.raycaster.intersectObjects(this.pieceLayer.children, true);
    if (pieceHits.length > 0) {
      const root = this.findPieceRoot(pieceHits[0].object);
      if (root) {
        const ud = root.userData as XiangqiPieceUserData;
        this.callbacks.onClickCoord(ud.r, ud.c);
        return;
      }
    }

    const targets: THREE.Object3D[] = [];
    for (let r = 0; r < XQ_ROWS; r++) {
      for (let c = 0; c < XQ_COLS; c++) {
        targets.push(this.boardVisuals.intersectionMeshes[r][c]);
      }
    }
    const hits = this.raycaster.intersectObjects(targets, false);
    if (hits.length > 0) {
      const ud = hits[0].object.userData as BoardCoord;
      this.callbacks.onClickCoord(ud.r, ud.c);
    }
  };

  private handlePointerMove = (e: PointerEvent): void => {
    if (!this.interactionEnabled) {
      this.callbacks.onHoverPiece(null, e.clientX, e.clientY);
      return;
    }
    this.updatePointerNDC(e);
    this.raycaster.setFromCamera(this.pointer, this.camera);
    const hits = this.raycaster.intersectObjects(this.pieceLayer.children, true);
    if (hits.length > 0) {
      const root = this.findPieceRoot(hits[0].object);
      if (root) {
        this.renderer.domElement.style.cursor = 'pointer';
        this.callbacks.onHoverPiece(root.userData as XiangqiPieceUserData, e.clientX, e.clientY);
        return;
      }
    }
    this.renderer.domElement.style.cursor = this.cameraLocked ? 'default' : 'grab';
    this.callbacks.onHoverPiece(null, e.clientX, e.clientY);
  };

  private handlePointerLeave = (): void => {
    this.callbacks.onHoverPiece(null, 0, 0);
  };

  private findPieceRoot(obj: THREE.Object3D): THREE.Group | null {
    let cur: THREE.Object3D | null = obj;
    while (cur) {
      if (cur.parent === this.pieceLayer) return cur as THREE.Group;
      cur = cur.parent;
    }
    return null;
  }

  private captureRestPose(piece: THREE.Group): RestPose {
    const existing = this.restPoses.get(piece);
    if (existing) return existing;
    const j = (piece.userData as XiangqiPieceUserData).joints;
    const pose: RestPose = {
      baseScale: j.warriorRoot.scale.x,
      warriorY: j.warriorRoot.position.y,
      torsoY: j.torso ? j.torso.position.y : 0,
      headRotX: j.head ? j.head.rotation.x : 0,
      headRotZ: j.head ? j.head.rotation.z : 0,
      leftArmRotX: j.leftArm ? j.leftArm.rotation.x : 0,
      rightArmRotX: j.rightArm ? j.rightArm.rotation.x : 0,
      capeRotX: j.cape ? j.cape.rotation.x : 0,
      mountRotX: j.mountGroup ? j.mountGroup.rotation.x : 0,
    };
    this.restPoses.set(piece, pose);
    return pose;
  }

  private resetPiecePose(piece: THREE.Group): void {
    const pose = this.captureRestPose(piece);
    const j = (piece.userData as XiangqiPieceUserData).joints;
    j.warriorRoot.position.set(0, pose.warriorY, 0);
    j.warriorRoot.rotation.set(0, 0, 0);
    j.warriorRoot.scale.setScalar(pose.baseScale);
    if (j.torso) {
      j.torso.position.y = pose.torsoY;
      j.torso.rotation.set(0, 0, 0);
    }
    if (j.head) j.head.rotation.set(pose.headRotX, 0, pose.headRotZ);
    if (j.leftArm) j.leftArm.rotation.set(pose.leftArmRotX, 0, 0);
    if (j.rightArm) j.rightArm.rotation.set(pose.rightArmRotX, 0, 0);
    if (j.leftLeg) j.leftLeg.rotation.set(0, 0, 0);
    if (j.rightLeg) j.rightLeg.rotation.set(0, 0, 0);
    if (j.cape) j.cape.rotation.x = pose.capeRotX;
    if (j.mountGroup) j.mountGroup.rotation.x = pose.mountRotX;
    if (j.mountLegs) {
      for (const leg of j.mountLegs) leg.rotation.x = 0;
    }
  }

  public syncBoard(
    engine: XiangqiEngine,
    redDynasty: DynastyKey,
    blackDynasty: DynastyKey,
    skinMode: PieceSkinMode
  ): void {
    while (this.pieceLayer.children.length > 0) {
      this.pieceLayer.remove(this.pieceLayer.children[0]);
    }
    this.pieceMeshes.clear();
    this.selectedCoord = null;
    this.legalMoves = [];
    this.clearHighlights();
    this.clearLastMove();
    this.setCheckSquare(null);
    this.setHintMove(null, null);

    for (let r = 0; r < XQ_ROWS; r++) {
      for (let c = 0; c < XQ_COLS; c++) {
        const cell = engine.board[r][c];
        if (!cell) continue;
        const dyn = cell.color === 'r' ? redDynasty : blackDynasty;
        const crossed = cell.type === 'p' && engine.hasCrossedRiver(r, cell.color);
        const mesh = buildXiangqiPiece(cell.type, cell.color, dyn, skinMode, crossed);
        const pos = xiangqiToWorld(r, c);
        mesh.position.set(pos.x, 0, pos.z);
        mesh.rotation.y = skinMode === 'classic' ? 0 : cell.color === 'r' ? Math.PI : 0;
        const ud = mesh.userData as XiangqiPieceUserData;
        ud.r = r;
        ud.c = c;
        this.captureRestPose(mesh);
        this.pieceLayer.add(mesh);
        this.pieceMeshes.set(keyOf(r, c), mesh);
      }
    }
  }

  public setSelection(coord: BoardCoord | null, moves: XiangqiMove[]): void {
    if (this.selectedCoord) {
      const prev = this.pieceMeshes.get(keyOf(this.selectedCoord.r, this.selectedCoord.c));
      if (prev) {
        (prev.userData as XiangqiPieceUserData).selected = false;
        this.resetPiecePose(prev);
      }
    }
    this.selectedCoord = coord;
    this.legalMoves = moves;
    this.clearHighlights();

    if (coord) {
      const m = this.pieceMeshes.get(keyOf(coord.r, coord.c));
      if (m) (m.userData as XiangqiPieceUserData).selected = true;
    }

    for (const m of moves) {
      const hl = this.boardVisuals.highlightMeshes[m.to.r][m.to.c];
      hl.visible = true;
      (hl.material as THREE.MeshBasicMaterial).color.setHex(m.isCapture ? 0xef4444 : 0x38bdf8);
    }
  }

  public clearHighlights(): void {
    for (let r = 0; r < XQ_ROWS; r++) {
      for (let c = 0; c < XQ_COLS; c++) {
        this.boardVisuals.highlightMeshes[r][c].visible = false;
      }
    }
  }

  public clearLastMove(): void {
    for (let r = 0; r < XQ_ROWS; r++) {
      for (let c = 0; c < XQ_COLS; c++) {
        this.boardVisuals.lastMoveMeshes[r][c].visible = false;
      }
    }
  }

  public setLastMove(from: BoardCoord | null, to: BoardCoord | null): void {
    this.clearLastMove();
    if (from) this.boardVisuals.lastMoveMeshes[from.r][from.c].visible = true;
    if (to) this.boardVisuals.lastMoveMeshes[to.r][to.c].visible = true;
  }

  public setCheckSquare(coord: BoardCoord | null): void {
    if (!coord) {
      this.boardVisuals.checkHalo.visible = false;
      return;
    }
    const p = xiangqiToWorld(coord.r, coord.c);
    this.boardVisuals.checkHalo.position.set(p.x, 0.025, p.z);
    this.boardVisuals.checkHalo.visible = true;
  }

  public setHintMove(from: BoardCoord | null, to: BoardCoord | null): void {
    if (!from || !to) {
      this.boardVisuals.hintFromHalo.visible = false;
      this.boardVisuals.hintToHalo.visible = false;
      return;
    }
    const fp = xiangqiToWorld(from.r, from.c);
    const tp = xiangqiToWorld(to.r, to.c);
    this.boardVisuals.hintFromHalo.position.set(fp.x, 0.03, fp.z);
    this.boardVisuals.hintToHalo.position.set(tp.x, 0.03, tp.z);
    this.boardVisuals.hintFromHalo.visible = true;
    this.boardVisuals.hintToHalo.visible = true;
  }

  public setMenuMode(inMenu: boolean): void {
    this.isMenuOrbit = inMenu;
    this.interactionEnabled = !inMenu;
    this.applyControlsLock();
    if (inMenu) {
      this.camLerp = null;
      this.setSelection(null, []);
      this.callbacks.onHoverPiece(null, 0, 0);
    } else {
      this.setCameraView('red');
    }
  }

  public setCameraLocked(locked: boolean): void {
    this.cameraLocked = locked;
    this.applyControlsLock();
  }

  public isCameraLocked(): boolean {
    return this.cameraLocked;
  }

  private applyControlsLock(): void {
    const canOrbit = !this.isMenuOrbit && !this.cameraLocked;
    this.controls.enabled = canOrbit;
    this.controls.enableRotate = canOrbit;
    this.controls.enablePan = false;
    this.controls.enableZoom = canOrbit;
    if (!this.isMenuOrbit) {
      this.renderer.domElement.style.cursor = canOrbit ? 'grab' : 'default';
    }
  }

  public setCameraView(preset: CameraPreset): void {
    this.currentPreset = preset;
    const cfg = this.getFittedPreset(preset);
    this.camLerp = {
      startPos: this.camera.position.clone(),
      endPos: cfg.pos.clone(),
      startTarget: this.controls.target.clone(),
      endTarget: cfg.target.clone(),
      elapsed: 0,
      duration: 0.62,
    };
  }

  private addAnim(duration: number, onUpdate: (t: number, dt: number) => void): Promise<void> {
    return new Promise((resolve) => {
      this.activeAnims.push({ duration, elapsed: 0, onUpdate, onComplete: resolve });
    });
  }

  private spawnSparks(origin: THREE.Vector3, colorHex: number, count = 20): void {
    for (let i = 0; i < count; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: i % 3 === 0 ? 0xffffff : colorHex,
        transparent: true,
        opacity: 1,
      });
      const mesh = new THREE.Mesh(this.sparkGeo, mat);
      mesh.position.copy(origin);
      const ang = Math.random() * Math.PI * 2;
      const spd = 1.6 + Math.random() * 3.6;
      const vel = new THREE.Vector3(Math.cos(ang) * spd, 2.2 + Math.random() * 3.8, Math.sin(ang) * spd);
      this.vfxLayer.add(mesh);
      this.sparks.push({ mesh, vel, life: 0, maxLife: 0.45 + Math.random() * 0.3 });
    }
  }

  private spawnShockwave(origin: THREE.Vector3, colorHex: number, maxScale = 2.6): void {
    const mat = new THREE.MeshBasicMaterial({
      color: colorHex,
      transparent: true,
      opacity: 0.92,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const mesh = new THREE.Mesh(this.ringGeo, mat);
    mesh.rotation.x = -Math.PI / 2;
    mesh.position.set(origin.x, 0.05, origin.z);
    mesh.scale.setScalar(0.25);
    this.vfxLayer.add(mesh);
    this.shockwaves.push({ mesh, life: 0, maxLife: 0.44, maxScale });
  }

  private spawnSlashArc(origin: THREE.Vector3, yaw: number, colorHex: number): void {
    const mat = new THREE.MeshBasicMaterial({
      color: colorHex,
      transparent: true,
      opacity: 0.96,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const mesh = new THREE.Mesh(this.slashGeo, mat);
    mesh.position.copy(origin);
    mesh.position.y += 0.65;
    mesh.rotation.set(Math.PI / 2 - 0.3, yaw, -0.35);
    this.vfxLayer.add(mesh);
    this.slashes.push({ mesh, life: 0, maxLife: 0.36, baseScale: 1.0 });
  }

  private triggerImpactJuice(intensity = 0.22, duration = 0.28, hitStop = 0.055): void {
    this.shakeIntensity = Math.max(this.shakeIntensity, intensity);
    this.shakeTime = Math.max(this.shakeTime, duration);
    this.hitStopTime = Math.max(this.hitStopTime, hitStop);
  }

  public async animateMoveAndCombat(
    move: XiangqiMove,
    movingPiece: XiangqiPiece,
    captured: XiangqiPiece | null,
    skinMode: PieceSkinMode
  ): Promise<void> {
    const fromKey = keyOf(move.from.r, move.from.c);
    const toKey = keyOf(move.to.r, move.to.c);
    const attacker = this.pieceMeshes.get(fromKey);
    if (!attacker) return;

    this.animatingPieces.add(attacker);
    this.setSelection(null, []);

    const fromPos = xiangqiToWorld(move.from.r, move.from.c);
    const toPos = xiangqiToWorld(move.to.r, move.to.c);
    const defender = captured ? this.pieceMeshes.get(toKey) ?? null : null;

    // ==================== CLASSIC WOODEN DISC ANIMATION ====================
    if (skinMode === 'classic') {
      const liftDur = captured ? 0.34 : 0.26;
      await this.addAnim(liftDur, (t) => {
        const e = easeInOutQuad(t);
        attacker.position.x = THREE.MathUtils.lerp(fromPos.x, toPos.x, e);
        attacker.position.z = THREE.MathUtils.lerp(fromPos.z, toPos.z, e);
        attacker.position.y = Math.sin(t * Math.PI) * (captured ? 1.15 : 0.55);
      });
      attacker.position.set(toPos.x, 0, toPos.z);

      if (defender) {
        this.sound.playWoodClack(true);
        this.triggerImpactJuice(0.16, 0.22, 0.04);
        this.spawnShockwave(toPos, 0xfacc15, 2.2);
        this.spawnSparks(toPos.clone().add(new THREE.Vector3(0, 0.2, 0)), 0xfde047, 16);
        this.pieceLayer.remove(defender);
        this.pieceMeshes.delete(toKey);
      } else {
        this.sound.playWoodClack(false);
      }

      this.pieceMeshes.delete(fromKey);
      const ud = attacker.userData as XiangqiPieceUserData;
      ud.r = move.to.r;
      ud.c = move.to.c;
      this.pieceMeshes.set(toKey, attacker);
      this.animatingPieces.delete(attacker);
      this.setLastMove(move.from, move.to);
      return;
    }

    // ==================== CHIBI 3D ANIMATION & SIGNATURE COMBAT ====================
    if (defender) {
      this.animatingPieces.add(defender);
      defender.rotation.y = Math.atan2(fromPos.x - toPos.x, fromPos.z - toPos.z);

      // SPECIAL 1: PHÁO (CANNON) FIRES HIGH PARABOLIC SHELL OVER THE SCREEN PIECE ("NGÒI PHÁO")!
      if (movingPiece.type === 'c') {
        attacker.rotation.y = Math.atan2(toPos.x - fromPos.x, toPos.z - fromPos.z);
        this.sound.playChargeUp();
        const j = (attacker.userData as XiangqiPieceUserData).joints;
        await this.addAnim(0.22, (t) => {
          if (j.cannonBarrel) j.cannonBarrel.rotation.x = -easeOutCubic(t) * 0.25;
        });

        this.sound.playCannonBlast();
        const shell = new THREE.Mesh(
          new THREE.SphereGeometry(0.13, 12, 12),
          new THREE.MeshBasicMaterial({ color: 0xf97316 })
        );
        const startShell = fromPos.clone().add(new THREE.Vector3(0, 0.72, 0));
        const endShell = toPos.clone().add(new THREE.Vector3(0, 0.55, 0));
        shell.position.copy(startShell);
        this.vfxLayer.add(shell);
        this.spawnSparks(startShell, 0xf97316, 12);

        await this.addAnim(0.36, (t) => {
          shell.position.lerpVectors(startShell, endShell, t);
          shell.position.y += Math.sin(t * Math.PI) * 2.35; // High arc right over the screen piece!
          if (j.cannonBarrel) j.cannonBarrel.rotation.x = -(1 - t) * 0.25;
        });

        this.vfxLayer.remove(shell);
        (shell.material as THREE.Material).dispose();

        this.sound.playHeavySlam();
        this.triggerImpactJuice(0.28, 0.34, 0.065);
        this.spawnShockwave(toPos, 0xf97316, 2.9);
        this.spawnSparks(endShell, 0xf97316, 30);

        await this.knockoutDefender(defender, toPos.clone().sub(fromPos).normalize());
        this.pieceLayer.remove(defender);
        this.pieceMeshes.delete(toKey);
        this.animatingPieces.delete(defender);

        // Roll cannon carriage smoothly onto conquered intersection!
        await this.animateChibiTravel(attacker, fromPos, toPos, 'c', 0.38);
      } else {
        // Approach defender, unleash signature melee/stomp/ram finisher, then claim square!
        const vec = toPos.clone().sub(fromPos);
        const dist = vec.length();
        const stopOffset = Math.min(0.85, dist * 0.45);
        const approach =
          dist > 0.2
            ? toPos.clone().sub(vec.clone().normalize().multiplyScalar(stopOffset))
            : fromPos.clone();

        if (fromPos.distanceTo(approach) > 0.1) {
          await this.animateChibiTravel(attacker, fromPos, approach, movingPiece.type, 0.38);
        }
        await this.playChibiMeleeFinisher(attacker, defender, movingPiece.type, movingPiece.color, toPos);

        this.pieceLayer.remove(defender);
        this.pieceMeshes.delete(toKey);
        this.animatingPieces.delete(defender);

        await this.animateChibiTravel(attacker, attacker.position.clone(), toPos, movingPiece.type, 0.22);
      }
    } else {
      const dist = fromPos.distanceTo(toPos);
      const dur = movingPiece.type === 'h' ? 0.48 : Math.min(0.55, 0.24 + dist * 0.065);
      await this.animateChibiTravel(attacker, fromPos, toPos, movingPiece.type, dur);
      if (movingPiece.type !== 'h') this.sound.playWoodClack(false);
    }

    // Update coordinates & turn to face opponent
    this.pieceMeshes.delete(fromKey);
    const ud = attacker.userData as XiangqiPieceUserData;
    ud.r = move.to.r;
    ud.c = move.to.c;
    this.pieceMeshes.set(toKey, attacker);

    const forwardYaw = movingPiece.color === 'r' ? Math.PI : 0;
    const curYaw = attacker.rotation.y;
    const diff = shortestAngleDelta(curYaw, forwardYaw);
    await this.addAnim(0.2, (t) => {
      attacker.rotation.y = curYaw + diff * easeOutCubic(t);
    });

    this.animatingPieces.delete(attacker);
    this.setLastMove(move.from, move.to);
  }

  private async animateChibiTravel(
    mesh: THREE.Group,
    fromPos: THREE.Vector3,
    toPos: THREE.Vector3,
    type: XiangqiType,
    duration: number
  ): Promise<void> {
    const ud = mesh.userData as XiangqiPieceUserData;
    const j = ud.joints;
    const pose = this.captureRestPose(mesh);
    const startYaw = mesh.rotation.y;
    const targetYaw = Math.atan2(toPos.x - fromPos.x, toPos.z - fromPos.z);
    const deltaYaw = shortestAngleDelta(startYaw, targetYaw);

    if (type === 'h') this.sound.playHorseHop();

    const steps = Math.max(2, Math.round(fromPos.distanceTo(toPos) / (XQ_CELL * 0.65)));

    await this.addAnim(duration, (t) => {
      const e = easeInOutQuad(t);
      mesh.position.x = THREE.MathUtils.lerp(fromPos.x, toPos.x, e);
      mesh.position.z = THREE.MathUtils.lerp(fromPos.z, toPos.z, e);
      mesh.rotation.y = startYaw + deltaYaw * Math.min(1, t * 3.8);

      if (type === 'h') {
        const arc = Math.sin(t * Math.PI);
        mesh.position.y = arc * 1.45;
        if (j.mountGroup) j.mountGroup.rotation.x = pose.mountRotX - Math.cos(t * Math.PI) * 0.3;
        if (j.mountLegs) {
          const g = t * Math.PI * 5;
          j.mountLegs[0].rotation.x = Math.sin(g) * 0.7;
          j.mountLegs[1].rotation.x = Math.sin(g + 0.5) * 0.7;
          j.mountLegs[2].rotation.x = -Math.sin(g) * 0.7;
          j.mountLegs[3].rotation.x = -Math.sin(g + 0.5) * 0.7;
        }
      } else if (type === 'e') {
        // Mighty Elephant heavy hop-stomp!
        mesh.position.y = Math.sin(t * Math.PI) * 0.65;
        if (j.trunk) j.trunk.rotation.x = -Math.sin(t * Math.PI) * 0.85;
      } else if (type === 'r' || type === 'c') {
        // Rolling wheels!
        if (j.wheels) {
          for (const w of j.wheels) w.rotation.x += 0.32;
        }
        if (j.flag) j.flag.rotation.y = Math.sin(t * Math.PI * 8) * 0.38;
      } else {
        const stride = t * Math.PI * steps * 2;
        mesh.position.y = Math.abs(Math.sin(stride * 0.5)) * 0.22;
        if (j.leftLeg) j.leftLeg.rotation.x = Math.sin(stride) * 0.6;
        if (j.rightLeg) j.rightLeg.rotation.x = -Math.sin(stride) * 0.6;
        if (j.leftArm) j.leftArm.rotation.x = pose.leftArmRotX - Math.sin(stride) * 0.35;
        if (j.rightArm) j.rightArm.rotation.x = pose.rightArmRotX + Math.sin(stride) * 0.28;
      }
    });

    mesh.position.set(toPos.x, 0, toPos.z);
    this.resetPiecePose(mesh);
  }

  private async playChibiMeleeFinisher(
    attacker: THREE.Group,
    defender: THREE.Group,
    type: XiangqiType,
    color: SideColor,
    defPos: THREE.Vector3
  ): Promise<void> {
    const j = (attacker.userData as XiangqiPieceUserData).joints;
    const pose = this.captureRestPose(attacker);
    const dir = defPos.clone().sub(attacker.position);
    if (dir.lengthSq() < 0.001) dir.set(0, 0, color === 'r' ? -1 : 1);
    dir.normalize();
    attacker.rotation.y = Math.atan2(dir.x, dir.z);

    if (type === 'e') {
      // War Elephant Rear & Earth-Shaking Stomp!
      await this.addAnim(0.24, (t) => {
        attacker.position.y = Math.sin(t * Math.PI) * 0.95;
        if (j.trunk) j.trunk.rotation.x = -Math.sin(t * Math.PI) * 1.2;
      });
      this.sound.playHeavySlam();
      this.triggerImpactJuice(0.28, 0.34, 0.065);
      this.spawnShockwave(defPos, 0xfacc15, 3.0);
      this.spawnSparks(defPos.clone().add(new THREE.Vector3(0, 0.5, 0)), 0xfde047, 26);
    } else if (type === 'r') {
      // Armored War Chariot Ramming Impact!
      this.sound.playHeavySlam();
      this.triggerImpactJuice(0.26, 0.3, 0.06);
      this.spawnShockwave(defPos, 0xef4444, 2.7);
      this.spawnSparks(defPos.clone().add(new THREE.Vector3(0, 0.5, 0)), 0xf97316, 26);
    } else {
      // Heroic Weapon Strike (General / Horse / Advisor / Soldier)
      await this.addAnim(0.2, (t) => {
        if (j.rightArm) j.rightArm.rotation.x = pose.rightArmRotX - easeOutCubic(t) * 1.45;
      });
      this.sound.playCaptureClash();
      this.triggerImpactJuice(0.22, 0.28, 0.055);
      const vfxColor = color === 'r' ? 0xfacc15 : 0x38bdf8;
      this.spawnSlashArc(defPos, attacker.rotation.y, vfxColor);
      this.spawnShockwave(defPos, vfxColor, 2.4);
      this.spawnSparks(defPos.clone().add(new THREE.Vector3(0, 0.6, 0)), vfxColor, 24);
    }

    await this.knockoutDefender(defender, dir);
    this.resetPiecePose(attacker);
  }

  private async knockoutDefender(defender: THREE.Group, dir: THREE.Vector3): Promise<void> {
    const start = defender.position.clone();
    const knock = dir.clone().multiplyScalar(1.65);
    await this.addAnim(0.44, (t) => {
      const e = easeOutCubic(t);
      defender.position.x = start.x + knock.x * e;
      defender.position.z = start.z + knock.z * e;
      defender.position.y = Math.sin(t * Math.PI) * 1.45;
      defender.rotation.x = e * 2.2;
      defender.rotation.y += 0.24;
      defender.scale.setScalar(Math.max(0.01, 1 - Math.pow(t, 2)));
    });
  }

  private updateIdle(t: number): void {
    this.pieceMeshes.forEach((mesh) => {
      if (this.animatingPieces.has(mesh)) return;
      const ud = mesh.userData as XiangqiPieceUserData;
      const j = ud.joints;
      const pose = this.captureRestPose(mesh);
      const ph = ud.phaseOffset;

      if (ud.skinMode === 'chibi') {
        if (j.torso) j.torso.position.y = pose.torsoY + Math.sin(t * 2.5 + ph) * 0.014;
        if (j.head) j.head.rotation.z = pose.headRotZ + Math.sin(t * 1.7 + ph) * 0.04;
        if (j.cape) j.cape.rotation.x = pose.capeRotX + Math.sin(t * 3.1 + ph) * 0.07;
        if (j.flag) j.flag.rotation.y = Math.sin(t * 4.2 + ph) * 0.25;
        if (j.trunk) j.trunk.rotation.x = Math.sin(t * 2.2 + ph) * 0.12;
      }

      if (ud.selected) {
        const bounce = Math.abs(Math.sin(t * 5.4)) * (ud.skinMode === 'classic' ? 0.12 : 0.17);
        j.warriorRoot.position.y = pose.warriorY + 0.05 + bounce;
        j.baseRing.scale.setScalar(1.08 + Math.sin(t * 7.5) * 0.06);
      } else {
        j.warriorRoot.position.y = pose.warriorY;
        j.baseRing.scale.setScalar(1);
      }
    });

    for (const m of this.legalMoves) {
      const hl = this.boardVisuals.highlightMeshes[m.to.r][m.to.c];
      if (hl.visible) hl.scale.setScalar(1 + Math.sin(t * 5.5) * 0.09);
    }

    if (this.boardVisuals.checkHalo.visible) {
      this.boardVisuals.checkHalo.scale.setScalar(1 + Math.sin(t * 7.2) * 0.11);
    }
    if (this.boardVisuals.hintFromHalo.visible) {
      this.boardVisuals.hintFromHalo.scale.setScalar(1 + Math.sin(t * 6.5) * 0.12);
      this.boardVisuals.hintToHalo.scale.setScalar(1 + Math.cos(t * 6.5) * 0.12);
    }
  }

  private updateVfx(dt: number): void {
    for (let i = this.sparks.length - 1; i >= 0; i--) {
      const p = this.sparks[i];
      p.life += dt;
      if (p.life >= p.maxLife) {
        this.vfxLayer.remove(p.mesh);
        (p.mesh.material as THREE.Material).dispose();
        this.sparks.splice(i, 1);
        continue;
      }
      p.vel.y -= 9.8 * dt;
      p.mesh.position.addScaledVector(p.vel, dt);
      const frac = 1 - p.life / p.maxLife;
      p.mesh.scale.setScalar(frac);
      (p.mesh.material as THREE.MeshBasicMaterial).opacity = frac;
    }

    for (let i = this.shockwaves.length - 1; i >= 0; i--) {
      const sw = this.shockwaves[i];
      sw.life += dt;
      if (sw.life >= sw.maxLife) {
        this.vfxLayer.remove(sw.mesh);
        (sw.mesh.material as THREE.Material).dispose();
        this.shockwaves.splice(i, 1);
        continue;
      }
      const p = sw.life / sw.maxLife;
      sw.mesh.scale.setScalar(0.25 + easeOutCubic(p) * sw.maxScale);
      (sw.mesh.material as THREE.MeshBasicMaterial).opacity = (1 - p) * 0.9;
    }

    for (let i = this.slashes.length - 1; i >= 0; i--) {
      const s = this.slashes[i];
      s.life += dt;
      if (s.life >= s.maxLife) {
        this.vfxLayer.remove(s.mesh);
        (s.mesh.material as THREE.Material).dispose();
        this.slashes.splice(i, 1);
        continue;
      }
      const p = s.life / s.maxLife;
      s.mesh.scale.setScalar(s.baseScale + easeOutCubic(p) * 1.1);
      s.mesh.rotation.z += 7 * dt;
      (s.mesh.material as THREE.MeshBasicMaterial).opacity = (1 - p) * 0.95;
    }
  }

  private startLoop(): void {
    const tick = (): void => {
      this.rafId = requestAnimationFrame(tick);
      const rawDt = Math.min(this.clock.getDelta(), 0.05);

      if (this.hitStopTime > 0) {
        this.hitStopTime -= rawDt;
        this.renderer.render(this.scene, this.camera);
        return;
      }

      const dt = rawDt;
      this.elapsedTotal += dt;

      for (let i = this.activeAnims.length - 1; i >= 0; i--) {
        const anim = this.activeAnims[i];
        anim.elapsed += dt;
        const t = Math.min(1, anim.elapsed / anim.duration);
        anim.onUpdate(t, dt);
        if (t >= 1) {
          this.activeAnims.splice(i, 1);
          anim.onComplete?.();
        }
      }

      if (this.isMenuOrbit) {
        const ang = this.elapsedTotal * 0.2;
        const orbitScale = Math.max(1, this.getFittedPreset('red').pos.length() / 17.7);
        this.camera.position.set(
          Math.sin(ang) * 13.2 * orbitScale,
          8.6 * orbitScale,
          Math.cos(ang) * 13.2 * orbitScale
        );
        this.controls.target.set(0, 0.25, 0);
      } else if (this.camLerp) {
        this.camLerp.elapsed += dt;
        const t = Math.min(1, this.camLerp.elapsed / this.camLerp.duration);
        const e = easeOutCubic(t);
        this.camera.position.lerpVectors(this.camLerp.startPos, this.camLerp.endPos, e);
        this.controls.target.lerpVectors(this.camLerp.startTarget, this.camLerp.endTarget, e);
        if (t >= 1) this.camLerp = null;
      }

      this.controls.update();

      if (this.shakeTime > 0) {
        this.shakeTime -= dt;
        const mag = this.shakeIntensity * Math.max(0, this.shakeTime / 0.32);
        this.camera.position.x += (Math.random() - 0.5) * mag;
        this.camera.position.y += (Math.random() - 0.5) * mag;
      }

      this.ambientDust.rotation.y = this.elapsedTotal * 0.03;

      this.updateIdle(this.elapsedTotal);
      this.updateVfx(dt);

      this.renderer.render(this.scene, this.camera);
    };
    tick();
  }

  public dispose(): void {
    cancelAnimationFrame(this.rafId);
    window.removeEventListener('resize', this.handleResize);
    const dom = this.renderer.domElement;
    dom.removeEventListener('pointerdown', this.handlePointerDown);
    dom.removeEventListener('pointerup', this.handlePointerUp);
    dom.removeEventListener('pointermove', this.handlePointerMove);
    dom.removeEventListener('pointerleave', this.handlePointerLeave);
    this.controls.dispose();
    this.renderer.dispose();
  }
}
