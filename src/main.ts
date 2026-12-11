import './styles.css';
import {
  DYNASTIES,
  DYNASTY_LIST,
  DynastyKey,
  PieceSkinMode,
  XIANGQI_UNITS,
} from './data/dynasties';
import {
  calculateRankedVictoryScore,
  getRankedStageConfig,
  getTierForLevel,
  RankedStageConfig,
  ScoreBreakdown,
} from './data/ranking';
import {
  getXiangqiSkinInfo,
  XIANGQI_COIN_REWARDS,
  XIANGQI_SKIN_CATALOG,
  XiangqiSkinId,
} from './data/skins';
import { BoardCoord, XiangqiEngine, XiangqiMove, XiangqiMoveResult } from './engine/xiangqiEngine';
import { SoundEngine } from './audio/soundEngine';
import { CameraPreset, XiangqiSceneController } from './scene/sceneController';
import { XiangqiPieceUserData } from './scene/pieceBuilder';
import { DEFAULT_XIANGQI_SAVE, XiangqiSaveData, XiangqiYTSDK } from './sdk/ytSdk';

type GameMode = 'ranked' | 'ai' | 'pvp';
type AppScreen = 'lobby' | 'playing';

const CAMERA_CYCLE: { preset: CameraPreset; label: string }[] = [
  { preset: 'red', label: '🎥 Góc Đỏ' },
  { preset: 'top', label: '🦅 Toàn Cảnh' },
  { preset: 'black', label: '🎥 Góc Đen' },
];

class ChibiXiangqiApp {
  private engine = new XiangqiEngine();
  private sound = new SoundEngine();
  private sdk = new XiangqiYTSDK();
  private sceneCtrl: XiangqiSceneController;

  private save: XiangqiSaveData = {
    ...DEFAULT_XIANGQI_SAVE,
    unlockedSkins: ['classic'],
    skinAdProgress: {},
  };
  private screen: AppScreen = 'lobby';
  private gameMode: GameMode = 'ranked';
  private skinMode: PieceSkinMode = 'classic';
  private redDynasty: DynastyKey = 'daiviet';
  private blackDynasty: DynastyKey = 'so';
  private manualAiDepth = 2;
  private autoRotate = false;
  private camCycleIdx = 0;

  private activeRankedStage: RankedStageConfig | null = null;
  private freeUndosLeft = 2;
  private usedUndosCount = 0;
  private freeHintsLeft = 1;
  private lastRoundScore: ScoreBreakdown | null = null;
  private doubledCurrentScore = false;
  private protectedCurrentStreak = false;
  private streakBeforeDefeat = 0;

  private selectedCoord: BoardCoord | null = null;
  private selectedMoves: XiangqiMove[] = [];
  private isBusy = false;
  private isGameOver = false;

  // UI refs
  private lobbyScreen!: HTMLElement;
  private gameHud!: HTMLElement;
  private pauseModal!: HTMLElement;
  private resultModal!: HTMLElement;
  private skinModal!: HTMLElement;
  private tooltip!: HTMLElement;

  private rankedBanner!: HTMLElement;
  private diffSection!: HTMLElement;
  private skinBarName!: HTMLElement;
  private skinBarCoins!: HTMLElement;
  private btnStartMatch!: HTMLButtonElement;
  private btnLobbySound!: HTMLButtonElement;

  private hudRankTag!: HTMLElement;
  private chipRed!: HTMLElement;
  private chipBlack!: HTMLElement;
  private chipRedLabel!: HTMLElement;
  private chipBlackLabel!: HTMLElement;
  private statusPill!: HTMLElement;
  private moveLog!: HTMLElement;
  private logCount!: HTMLElement;
  private historyDrawer!: HTMLElement;
  private btnHudSound!: HTMLButtonElement;
  private btnUndo!: HTMLButtonElement;
  private btnHint!: HTMLButtonElement;
  private btnCamCycle!: HTMLButtonElement;
  private btnCamLock!: HTMLButtonElement;
  private btnAutoRotate!: HTMLButtonElement;

  constructor() {
    this.mountUI();

    const container = document.getElementById('canvas-container')!;
    this.sceneCtrl = new XiangqiSceneController(container, this.sound, {
      onClickCoord: (r, c) => void this.handleBoardClick(r, c),
      onHoverPiece: (data, x, y) => this.updateTooltip(data, x, y),
    });

    requestAnimationFrame(() => {
      this.sdk.firstFrameReady();
      this.sdk.gameReady();
    });

    this.sound.enabled = this.sdk.isAudioEnabled();
    this.syncSoundButtons();
    this.sdk.subscribeLifecycle({
      onAudioChange: (enabled) => {
        this.sound.enabled = enabled;
        this.syncSoundButtons();
      },
      onPause: () => {
        if (this.screen === 'playing' && !this.isGameOver) {
          this.pauseModal.classList.add('open');
        }
      },
      onResume: () => {},
    });

    void this.initSaveAndLobby();
  }

  private async initSaveAndLobby(): Promise<void> {
    this.save = await this.sdk.loadSave();
    if (!this.save.unlockedSkins.includes('classic')) this.save.unlockedSkins.push('classic');
    this.autoUnlockSkinsByLevel();
    if (!this.save.unlockedSkins.includes(this.save.activeSkin)) this.save.activeSkin = 'classic';
    this.enterLobby();
  }

  private autoUnlockSkinsByLevel(): string[] {
    const unlockedNow: string[] = [];
    for (const s of XIANGQI_SKIN_CATALOG) {
      if (!this.save.unlockedSkins.includes(s.id) && this.save.rankLevel >= s.unlockLevel) {
        this.save.unlockedSkins.push(s.id);
        unlockedNow.push(`${s.icon} ${s.name}`);
      }
    }
    return unlockedNow;
  }

  private computeSides(): void {
    const active = this.save.activeSkin;
    if (active === 'classic') {
      this.skinMode = 'classic';
      this.redDynasty = 'daiviet';
      this.blackDynasty = 'so';
      return;
    }
    this.skinMode = 'chibi';
    this.redDynasty = active;
    const stage = this.gameMode === 'ranked' ? getRankedStageConfig(this.save.rankLevel, active) : null;
    if (stage && stage.opponentDynasty !== active) {
      this.blackDynasty = stage.opponentDynasty;
    } else {
      const alt = DYNASTY_LIST.find((d) => d.key !== active);
      this.blackDynasty = alt ? alt.key : 'so';
    }
  }

  private mountUI(): void {
    const uiRoot = document.getElementById('ui-root')!;
    uiRoot.innerHTML = `
      <!-- ==================== SCREEN 1: LOBBY ==================== -->
      <section id="lobby-screen">
        <div class="lobby-header">
          <div class="lobby-badge">YOUTUBE PLAYABLES • CỜ TƯỚNG 3D</div>
          <h1 class="lobby-title">🐉 CỜ TƯỚNG CHIBI 3D</h1>
          <div class="lobby-subtitle">Kỳ Vương Tranh Bá • Lên Rank Mở Khóa Skin Chibi</div>
        </div>

        <div class="lobby-card">
          <div class="skin-bar">
            <div class="skin-bar-info">
              <div class="skin-bar-label">Skin đang dùng</div>
              <div id="skin-bar-name" class="skin-bar-name">🪙 Quân Gỗ Cổ Điển</div>
            </div>
            <div id="skin-bar-coins" class="skin-bar-coins">🪙 0 Xu</div>
            <button id="btn-open-skins" class="util-btn skin-open-btn">🎭 Kho Skin</button>
          </div>

          <div class="section-label">Chọn Chế Độ Chơi</div>
          <div class="mode-grid">
            <button class="mode-card active" data-mode="ranked">
              <span class="mode-icon">🏆</span>
              <span class="mode-name">Xếp Hạng</span>
              <span class="mode-desc">AI tăng theo Ải</span>
            </button>
            <button class="mode-card" data-mode="ai">
              <span class="mode-icon">🤖</span>
              <span class="mode-name">Đấu Tự Do</span>
              <span class="mode-desc">Tự chọn độ khó</span>
            </button>
            <button class="mode-card" data-mode="pvp">
              <span class="mode-icon">👥</span>
              <span class="mode-name">2 Người</span>
              <span class="mode-desc">Chơi cùng máy</span>
            </button>
          </div>

          <div id="ranked-banner" class="ranked-banner">
            <div class="ranked-top">
              <span id="lobby-rank-pill" class="rank-pill">🥉 Đồng • Ải 1</span>
              <span id="lobby-score-pill" class="rank-score-pill">⭐ 0 điểm</span>
            </div>
            <div id="lobby-ranked-next" class="ranked-next"></div>
          </div>

          <div id="diff-section" class="hidden">
            <div class="section-label">Cấp Độ AI (Tự Do)</div>
            <div class="diff-pills">
              <button class="diff-pill" data-depth="1">🛡️ Nhập Môn</button>
              <button class="diff-pill active" data-depth="2">⚔️ Kỳ Thủ</button>
              <button class="diff-pill" data-depth="3">👑 Đại Kỳ Thánh</button>
            </div>
          </div>

          <button id="btn-start-match" class="play-cta">⚔️ KHAI CUỘC ẢI 1</button>

          <div class="lobby-footer">
            <button id="btn-lobby-sound" class="util-btn">🔊 Âm: Bật</button>
          </div>
        </div>
      </section>

      <!-- ==================== SCREEN 2: IN-GAME HUD (ZERO SKIN UI) ==================== -->
      <section id="game-hud" class="hidden">
        <div class="hud-top-left">
          <button id="btn-pause" class="icon-btn" title="Menu Tạm Dừng">⏸️</button>
          <button id="btn-hud-sound" class="icon-btn" title="Bật/Tắt Âm Thanh">🔊</button>
        </div>

        <div class="hud-top-center glass-pill">
          <span id="hud-rank-tag" class="hud-rank-tag">🥉 Ải 1</span>
          <div id="chip-red" class="player-chip active">
            <span class="chip-dot"></span>
            <span id="chip-red-label" class="chip-name">🔴 Phe Đỏ</span>
          </div>
          <div id="status-pill" class="match-status-pill">Lượt Phe Đỏ</div>
          <div id="chip-black" class="player-chip">
            <span class="chip-dot black"></span>
            <span id="chip-black-label" class="chip-name">🔵 Phe Đen</span>
          </div>
        </div>

        <div class="hud-top-right">
          <button id="btn-toggle-log" class="icon-btn" title="Biên Bản Nước Đi">
            📜 <span id="log-count" class="log-badge">0</span>
          </button>
          <div id="history-drawer" class="history-drawer hidden">
            <div class="drawer-header">
              <span>📜 Biên Bản Cờ Tướng</span>
              <span style="opacity:0.65;font-size:10px">Kỳ Phổ</span>
            </div>
            <div id="move-log" class="move-log">
              <div class="move-empty">Chưa có nước đi nào.</div>
            </div>
          </div>
        </div>

        <div class="hud-bottom-bar glass-pill">
          <button id="btn-undo" class="action-btn">↩️ Đi Lại (2)</button>
          <button id="btn-hint" class="action-btn">💡 Gợi Ý (1)</button>
          <button id="btn-cam-cycle" class="action-btn">🎥 Góc Đỏ</button>
          <button id="btn-cam-lock" class="action-btn active-toggle" title="Cố định bàn cờ để chạm không bị xoay">🔒 Cố Định Góc</button>
          <button id="btn-auto-rotate" class="action-btn hidden">🔄 Xoay Tự Động</button>
        </div>
      </section>

      <div id="piece-tooltip">
        <div class="tt-name"></div>
        <div class="tt-role"></div>
        <div class="tt-dynasty"></div>
      </div>

      <!-- ==================== SKIN VAULT MODAL (LOBBY ONLY) ==================== -->
      <div id="skin-modal" class="modal-backdrop">
        <div class="modal-card skin-modal-card">
          <div class="modal-title">🎭 Kho Skin Cờ Tướng</div>
          <div class="modal-desc">Mở khóa bằng cách <b>vượt Ải lên Rank</b>, <b>gom Xu</b> mỗi ván hoặc <b>xem quảng cáo</b>.</div>
          <div id="skin-wallet" class="skin-wallet">🪙 0 Xu</div>
          <div id="skin-list" class="skin-list"></div>
          <div class="modal-stack">
            <button id="btn-close-skins" class="hud-btn secondary">Đóng</button>
          </div>
        </div>
      </div>

      <!-- ==================== PAUSE MODAL ==================== -->
      <div id="pause-modal" class="modal-backdrop">
        <div class="modal-card">
          <div class="modal-title">⏸️ Tạm Dừng Ván Cờ</div>
          <div class="modal-desc">Bạn muốn tiếp tục chiến đấu hay quay về sảnh chính?</div>
          <div class="modal-stack">
            <button id="btn-resume" class="hud-btn">▶️ Tiếp Tục Ván Cờ</button>
            <button id="btn-restart-match" class="hud-btn secondary">🔄 Đấu Lại Ván Này</button>
            <button id="btn-back-lobby" class="hud-btn secondary">🏠 Về Sảnh Chính</button>
          </div>
        </div>
      </div>

      <!-- ==================== RESULT MODAL ==================== -->
      <div id="result-modal" class="modal-backdrop">
        <div class="modal-card">
          <div id="result-trophy" class="result-trophy">🏆</div>
          <div id="result-title" class="modal-title">TUYỆT SÁT!</div>
          <div id="result-desc" class="modal-desc"></div>
          <div id="rank-up-banner" class="rank-up-banner hidden"></div>
          <div id="score-breakdown" class="score-breakdown hidden"></div>
          <div id="result-stats" class="result-stats"></div>
          <div id="result-actions" class="modal-stack"></div>
        </div>
      </div>
    `;

    this.lobbyScreen = document.getElementById('lobby-screen')!;
    this.gameHud = document.getElementById('game-hud')!;
    this.pauseModal = document.getElementById('pause-modal')!;
    this.resultModal = document.getElementById('result-modal')!;
    this.skinModal = document.getElementById('skin-modal')!;
    this.tooltip = document.getElementById('piece-tooltip')!;

    this.rankedBanner = document.getElementById('ranked-banner')!;
    this.diffSection = document.getElementById('diff-section')!;
    this.skinBarName = document.getElementById('skin-bar-name')!;
    this.skinBarCoins = document.getElementById('skin-bar-coins')!;
    this.btnStartMatch = document.getElementById('btn-start-match') as HTMLButtonElement;
    this.btnLobbySound = document.getElementById('btn-lobby-sound') as HTMLButtonElement;

    this.hudRankTag = document.getElementById('hud-rank-tag')!;
    this.chipRed = document.getElementById('chip-red')!;
    this.chipBlack = document.getElementById('chip-black')!;
    this.chipRedLabel = document.getElementById('chip-red-label')!;
    this.chipBlackLabel = document.getElementById('chip-black-label')!;
    this.statusPill = document.getElementById('status-pill')!;
    this.moveLog = document.getElementById('move-log')!;
    this.logCount = document.getElementById('log-count')!;
    this.historyDrawer = document.getElementById('history-drawer')!;
    this.btnHudSound = document.getElementById('btn-hud-sound') as HTMLButtonElement;
    this.btnUndo = document.getElementById('btn-undo') as HTMLButtonElement;
    this.btnHint = document.getElementById('btn-hint') as HTMLButtonElement;
    this.btnCamCycle = document.getElementById('btn-cam-cycle') as HTMLButtonElement;
    this.btnCamLock = document.getElementById('btn-cam-lock') as HTMLButtonElement;
    this.btnAutoRotate = document.getElementById('btn-auto-rotate') as HTMLButtonElement;

    this.bindEvents();
  }

  private syncSoundButtons(): void {
    this.btnLobbySound.textContent = this.sound.enabled ? '🔊 Âm: Bật' : '🔇 Âm: Tắt';
    this.btnHudSound.textContent = this.sound.enabled ? '🔊' : '🔇';
  }

  private updateLobbyUI(): void {
    const isRanked = this.gameMode === 'ranked';
    const isQuickAI = this.gameMode === 'ai';

    this.rankedBanner.classList.toggle('hidden', !isRanked);
    this.diffSection.classList.toggle('hidden', !isQuickAI);

    const active = getXiangqiSkinInfo(this.save.activeSkin);
    this.skinBarName.textContent = `${active.icon} ${active.name}`;
    this.skinBarCoins.textContent = `🪙 ${this.save.coins.toLocaleString()} Xu`;

    const avoidDyn: DynastyKey = this.save.activeSkin === 'classic' ? 'daiviet' : this.save.activeSkin;
    const stage = getRankedStageConfig(this.save.rankLevel, avoidDyn);
    if (isRanked) {
      const oppDyn = DYNASTIES[stage.opponentDynasty];
      document.getElementById('lobby-rank-pill')!.textContent =
        `${stage.tier.badge} Rank ${stage.tier.name} • Ải ${stage.level}`;
      document.getElementById('lobby-score-pill')!.textContent =
        `⭐ ${this.save.rankScore.toLocaleString()} điểm`;

      const streakHtml =
        this.save.winStreak > 0 ? `🔥 Chuỗi thắng: ${this.save.winStreak}` : '⚔️ AI tự tăng độ khó';
      const oppHtml = stage.isBoss
        ? `<span class="boss-tag">👹 ${stage.opponentTitle} (x1.5 điểm!)</span>`
        : `Đối thủ: ${oppDyn.flag} ${oppDyn.shortName}`;
      document.getElementById('lobby-ranked-next')!.innerHTML = `<span>${oppHtml}</span><span>${streakHtml}</span>`;

      this.btnStartMatch.textContent = stage.isBoss
        ? `👹 KHIÊU CHIẾN BOSS ẢI ${stage.level}`
        : `⚔️ KHAI CUỘC ẢI ${stage.level}`;
    } else {
      this.btnStartMatch.textContent =
        this.gameMode === 'ai' ? '⚔️ KHAI CUỘC ĐẤU AI' : '👥 BẮT ĐẦU 2 NGƯỜI CHƠI';
    }

    this.computeSides();
    this.sceneCtrl.syncBoard(this.engine, this.redDynasty, this.blackDynasty, this.skinMode);
  }

  private renderSkinModal(): void {
    document.getElementById('skin-wallet')!.textContent = `🪙 ${this.save.coins.toLocaleString()} Xu`;
    const list = document.getElementById('skin-list')!;
    list.innerHTML = XIANGQI_SKIN_CATALOG.map((s) => {
      const unlocked = this.save.unlockedSkins.includes(s.id);
      const equipped = this.save.activeSkin === s.id;
      let actions = '';
      if (unlocked) {
        actions = equipped
          ? `<span class="skin-state ok">✅ Đang Dùng</span>`
          : `<button class="skin-btn" data-equip="${s.id}">Trang Bị</button>`;
      } else {
        const cur = s.id === 'classic' ? 0 : this.save.skinAdProgress[s.id as DynastyKey] ?? 0;
        const canBuy = this.save.coins >= s.coinCost;
        actions = `
          <span class="skin-state lock">🔒 Tự mở ở Ải ${s.unlockLevel}</span>
          <button class="skin-btn coin ${canBuy ? '' : 'disabled'}" data-buy="${s.id}">🪙 ${s.coinCost} Xu</button>
          <button class="skin-btn ad" data-ad="${s.id}">📺 AD (${cur}/${s.adCost})</button>`;
      }
      return `
        <div class="skin-item ${equipped ? 'equipped' : ''} ${unlocked ? '' : 'locked'}">
          <div class="skin-item-icon">${s.icon}</div>
          <div class="skin-item-info">
            <div class="skin-item-name">${s.name}</div>
            <div class="skin-item-desc">${s.desc}</div>
          </div>
          <div class="skin-item-actions">${actions}</div>
        </div>`;
    }).join('');

    list.querySelectorAll<HTMLButtonElement>('[data-equip]').forEach((b) =>
      b.addEventListener('click', () => {
        this.sound.playSelect();
        this.save.activeSkin = b.dataset.equip as XiangqiSkinId;
        this.save.skinMode = this.save.activeSkin === 'classic' ? 'classic' : 'chibi';
        void this.sdk.writeSave(this.save);
        this.renderSkinModal();
        this.updateLobbyUI();
      })
    );

    list.querySelectorAll<HTMLButtonElement>('[data-buy]').forEach((b) =>
      b.addEventListener('click', () => {
        const id = b.dataset.buy as XiangqiSkinId;
        const info = getXiangqiSkinInfo(id);
        if (this.save.coins < info.coinCost) {
          this.statusFlash('Chưa đủ Xu! Hãy chơi thêm ván hoặc xem quảng cáo.');
          return;
        }
        this.save.coins -= info.coinCost;
        this.unlockSkin(id);
      })
    );

    list.querySelectorAll<HTMLButtonElement>('[data-ad]').forEach((b) =>
      b.addEventListener('click', async () => {
        const id = b.dataset.ad as DynastyKey;
        const info = getXiangqiSkinInfo(id);
        const ok = await this.sdk.showRewardedAd('unlock_skin', `🎭 Mở khóa skin ${info.name}`);
        if (!ok) return;
        const next = (this.save.skinAdProgress[id] ?? 0) + 1;
        this.save.skinAdProgress[id] = next;
        if (next >= info.adCost) this.unlockSkin(id);
        else {
          void this.sdk.writeSave(this.save);
          this.renderSkinModal();
        }
      })
    );
  }

  private unlockSkin(id: XiangqiSkinId): void {
    if (!this.save.unlockedSkins.includes(id)) this.save.unlockedSkins.push(id);
    this.save.activeSkin = id;
    this.save.skinMode = id === 'classic' ? 'classic' : 'chibi';
    this.sound.playCheck();
    void this.sdk.writeSave(this.save);
    this.renderSkinModal();
    this.updateLobbyUI();
  }

  private statusFlash(msg: string): void {
    document.getElementById('skin-wallet')!.textContent = msg;
    setTimeout(() => {
      if (this.skinModal.classList.contains('open')) {
        document.getElementById('skin-wallet')!.textContent = `🪙 ${this.save.coins.toLocaleString()} Xu`;
      }
    }, 1600);
  }

  private bindEvents(): void {
    this.lobbyScreen.querySelectorAll<HTMLButtonElement>('[data-mode]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.sound.playSelect();
        this.gameMode = btn.dataset.mode as GameMode;
        this.lobbyScreen.querySelectorAll('[data-mode]').forEach((b) => b.classList.remove('active'));
        btn.classList.add('active');
        this.updateLobbyUI();
      });
    });

    this.lobbyScreen.querySelectorAll<HTMLButtonElement>('[data-depth]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.sound.playSelect();
        this.manualAiDepth = Number(btn.dataset.depth) || 2;
        this.lobbyScreen.querySelectorAll('[data-depth]').forEach((b) => b.classList.remove('active'));
        btn.classList.add('active');
      });
    });

    document.getElementById('btn-open-skins')!.addEventListener('click', () => {
      this.sound.playSelect();
      this.renderSkinModal();
      this.skinModal.classList.add('open');
    });
    document.getElementById('btn-close-skins')!.addEventListener('click', () => {
      this.skinModal.classList.remove('open');
    });

    this.btnStartMatch.addEventListener('click', () => {
      this.sound.playSelect();
      this.startMatch();
    });

    const toggleSound = (): void => {
      this.sound.enabled = !this.sound.enabled;
      this.syncSoundButtons();
    };
    this.btnLobbySound.addEventListener('click', toggleSound);
    this.btnHudSound.addEventListener('click', toggleSound);

    document.getElementById('btn-pause')!.addEventListener('click', () => {
      this.pauseModal.classList.add('open');
    });
    document.getElementById('btn-resume')!.addEventListener('click', () => {
      this.pauseModal.classList.remove('open');
    });
    document.getElementById('btn-restart-match')!.addEventListener('click', () => {
      this.pauseModal.classList.remove('open');
      this.startMatch();
    });
    document.getElementById('btn-back-lobby')!.addEventListener('click', () => {
      this.pauseModal.classList.remove('open');
      this.enterLobby();
    });

    window.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && this.screen === 'playing' && !this.isGameOver) {
        this.pauseModal.classList.toggle('open');
      }
    });

    document.getElementById('btn-toggle-log')!.addEventListener('click', () => {
      this.historyDrawer.classList.toggle('hidden');
    });

    this.btnUndo.addEventListener('click', () => {
      if (this.isBusy || this.isGameOver) return;
      void this.handleUndoRequest();
    });

    this.btnHint.addEventListener('click', () => {
      if (this.isBusy || this.isGameOver) return;
      void this.handleHintRequest();
    });

    this.btnCamCycle.addEventListener('click', () => {
      this.camCycleIdx = (this.camCycleIdx + 1) % CAMERA_CYCLE.length;
      const item = CAMERA_CYCLE[this.camCycleIdx];
      this.btnCamCycle.textContent = item.label;
      this.sceneCtrl.setCameraView(item.preset);
    });

    this.btnCamLock.addEventListener('click', () => {
      this.sound.playSelect();
      const nextLocked = !this.sceneCtrl.isCameraLocked();
      this.sceneCtrl.setCameraLocked(nextLocked);
      this.btnCamLock.classList.toggle('active-toggle', nextLocked);
      this.btnCamLock.textContent = nextLocked ? '🔒 Cố Định Góc' : '🔓 Xoay Tự Do';
    });

    this.btnAutoRotate.addEventListener('click', () => {
      this.autoRotate = !this.autoRotate;
      this.btnAutoRotate.classList.toggle('active-toggle', this.autoRotate);
      this.btnAutoRotate.textContent = this.autoRotate ? '🔄 Xoay Tự Động: Bật' : '🔄 Xoay Tự Động';
    });
  }

  private enterLobby(): void {
    this.screen = 'lobby';
    this.isGameOver = false;
    this.isBusy = false;
    this.engine.reset();
    this.updateLobbyUI();
    this.sceneCtrl.setMenuMode(true);

    this.gameHud.classList.add('hidden');
    this.historyDrawer.classList.add('hidden');
    this.pauseModal.classList.remove('open');
    this.resultModal.classList.remove('open');
    this.skinModal.classList.remove('open');
    this.tooltip.style.display = 'none';
    this.lobbyScreen.classList.remove('hidden');
  }

  private startMatch(): void {
    this.screen = 'playing';
    this.engine.reset();
    this.selectedCoord = null;
    this.selectedMoves = [];
    this.isGameOver = false;
    this.isBusy = false;
    this.lastRoundScore = null;
    this.doubledCurrentScore = false;
    this.protectedCurrentStreak = false;
    this.usedUndosCount = 0;
    this.camCycleIdx = 0;
    this.btnCamCycle.textContent = CAMERA_CYCLE[0].label;

    if (this.gameMode === 'ranked') {
      const avoidDyn: DynastyKey = this.save.activeSkin === 'classic' ? 'daiviet' : this.save.activeSkin;
      this.activeRankedStage = getRankedStageConfig(this.save.rankLevel, avoidDyn);
      this.freeUndosLeft = this.activeRankedStage.tier.freeUndos;
      this.freeHintsLeft = this.activeRankedStage.tier.freeHints;
      this.hudRankTag.classList.remove('hidden');
      this.hudRankTag.textContent = this.activeRankedStage.isBoss
        ? `👹 BOSS Ải ${this.activeRankedStage.level}`
        : `${this.activeRankedStage.tier.badge} Ải ${this.activeRankedStage.level}`;
    } else {
      this.activeRankedStage = null;
      this.freeUndosLeft = 2;
      this.freeHintsLeft = 1;
      this.hudRankTag.classList.add('hidden');
    }

    this.computeSides();
    this.btnAutoRotate.classList.toggle('hidden', this.gameMode !== 'pvp');
    this.btnHint.classList.toggle('hidden', this.gameMode === 'pvp');

    this.lobbyScreen.classList.add('hidden');
    this.historyDrawer.classList.add('hidden');
    this.resultModal.classList.remove('open');
    this.skinModal.classList.remove('open');
    this.gameHud.classList.remove('hidden');

    if (this.skinMode === 'classic') {
      this.chipRedLabel.textContent = '🪙 Hồng Quân';
      this.chipBlackLabel.textContent = '🪙 Hắc Quân';
    } else {
      const rDyn = DYNASTIES[this.redDynasty];
      const bDyn = DYNASTIES[this.blackDynasty];
      this.chipRedLabel.textContent = `${rDyn.flag} ${rDyn.shortName}`;
      this.chipBlackLabel.textContent = `${bDyn.flag} ${bDyn.shortName}`;
    }

    this.sceneCtrl.syncBoard(this.engine, this.redDynasty, this.blackDynasty, this.skinMode);
    this.sceneCtrl.setMenuMode(false);
    this.refreshPerkButtons();
    this.refreshHUD('Lượt Phe Đỏ', false);
  }

  private refreshPerkButtons(): void {
    if (this.freeUndosLeft > 0) {
      this.btnUndo.textContent = `↩️ Đi Lại (${this.freeUndosLeft})`;
      this.btnUndo.classList.remove('ad-perk');
    } else {
      this.btnUndo.textContent = '📺 Đi Lại (+2 AD)';
      this.btnUndo.classList.add('ad-perk');
    }

    if (this.freeHintsLeft > 0) {
      this.btnHint.textContent = `💡 Gợi Ý (${this.freeHintsLeft})`;
      this.btnHint.classList.remove('ad-perk');
    } else {
      this.btnHint.textContent = '📺 Gợi Ý (+2 AD)';
      this.btnHint.classList.add('ad-perk');
    }
  }

  private async handleUndoRequest(): Promise<void> {
    if (this.engine.historyLength === 0) return;

    if (this.freeUndosLeft <= 0) {
      this.isBusy = true;
      const ok = await this.sdk.showRewardedAd('extra_undo', '↩️ Nhận +2 lượt Đi Lại (Undo)');
      this.isBusy = false;
      if (!ok) return;
      this.freeUndosLeft += 2;
    }

    this.freeUndosLeft = Math.max(0, this.freeUndosLeft - 1);
    this.usedUndosCount += 1;
    this.performUndoSteps(this.gameMode !== 'pvp' && this.engine.turn === 'r' ? 2 : 1);
    this.refreshPerkButtons();
  }

  private performUndoSteps(steps: number): void {
    for (let i = 0; i < steps; i++) {
      if (this.engine.historyLength === 0) break;
      this.engine.undo();
    }
    this.isGameOver = false;
    this.resultModal.classList.remove('open');
    this.selectedCoord = null;
    this.selectedMoves = [];
    this.sceneCtrl.syncBoard(this.engine, this.redDynasty, this.blackDynasty, this.skinMode);
    this.updateCheckHalo();
    this.refreshHUD(this.engine.turn === 'r' ? 'Lượt Phe Đỏ' : 'Lượt Phe Đen', false);
  }

  private async handleHintRequest(): Promise<void> {
    if (this.gameMode === 'pvp' || this.engine.turn !== 'r') return;

    if (this.freeHintsLeft <= 0) {
      this.isBusy = true;
      const ok = await this.sdk.showRewardedAd('ai_hint', '💡 Nhận +2 lượt Gợi Ý Nước Đi Vàng');
      this.isBusy = false;
      if (!ok) return;
      this.freeHintsLeft += 2;
    }

    this.freeHintsLeft = Math.max(0, this.freeHintsLeft - 1);
    this.refreshPerkButtons();

    this.sound.playSelect();
    const best = this.engine.getBestAIMove(2, 'r', 0);
    if (best) {
      this.sceneCtrl.setHintMove(best.from, best.to);
      this.refreshHUD('💡 Đã hiện Gợi Ý (Xanh ➔ Vàng)!', false);
    }
  }

  private async handleBoardClick(r: number, c: number): Promise<void> {
    if (this.screen !== 'playing' || this.isBusy || this.isGameOver) return;
    if (this.gameMode !== 'pvp' && this.engine.turn === 'b') return;

    if (this.selectedCoord) {
      const chosen = this.selectedMoves.find((m) => m.to.r === r && m.to.c === c);
      if (chosen) {
        await this.executeMove(chosen);
        return;
      }
    }

    const cell = this.engine.board[r][c];
    if (cell && cell.color === this.engine.turn) {
      this.sound.playSelect();
      const legal = this.engine.getLegalMoves(this.engine.turn);
      this.selectedCoord = { r, c };
      this.selectedMoves = legal.filter((m) => m.from.r === r && m.from.c === c);
      this.sceneCtrl.setSelection(this.selectedCoord, this.selectedMoves);
    } else {
      this.selectedCoord = null;
      this.selectedMoves = [];
      this.sceneCtrl.setSelection(null, []);
    }
  }

  private async executeMove(move: XiangqiMove): Promise<void> {
    this.isBusy = true;
    this.selectedCoord = null;
    this.selectedMoves = [];
    this.sceneCtrl.setHintMove(null, null);

    const res: XiangqiMoveResult = this.engine.makeMove(move);

    await this.sceneCtrl.animateMoveAndCombat(move, res.piece, res.captured, this.skinMode);

    if (this.screen !== 'playing') {
      this.isBusy = false;
      return;
    }

    this.updateCheckHalo();

    if (res.isGameOver) {
      this.isGameOver = true;
      this.sound.playVictory();
      const redWon = res.piece.color === 'r';
      this.refreshHUD('🏆 TUYỆT SÁT!', true);
      await this.handleMatchEnd(redWon ? 'win' : 'lose');
      this.isBusy = false;
      return;
    }

    if (res.inCheck) {
      this.sound.playCheck();
      this.refreshHUD('⚠️ CHIẾU TƯỚNG!', true);
    } else {
      this.refreshHUD(this.engine.turn === 'r' ? 'Lượt Phe Đỏ' : 'Lượt Phe Đen', false);
    }

    if (this.autoRotate && this.gameMode === 'pvp') {
      const targetPreset: CameraPreset = this.engine.turn === 'r' ? 'red' : 'black';
      this.camCycleIdx = targetPreset === 'red' ? 0 : 2;
      this.btnCamCycle.textContent = CAMERA_CYCLE[this.camCycleIdx].label;
      this.sceneCtrl.setCameraView(targetPreset);
    }

    this.isBusy = false;

    if (this.gameMode !== 'pvp' && this.engine.turn === 'b' && !this.isGameOver) {
      void this.triggerAITurn();
    }
  }

  private async triggerAITurn(): Promise<void> {
    this.isBusy = true;
    this.refreshHUD('🤖 Kỳ thủ AI đang suy tính...', false);

    await new Promise((resolve) => setTimeout(resolve, 260));
    if (this.screen !== 'playing') {
      this.isBusy = false;
      return;
    }

    const depth = this.activeRankedStage ? this.activeRankedStage.tier.aiDepth : this.manualAiDepth;
    const tol = this.activeRankedStage ? this.activeRankedStage.tier.toleranceCp : 15;

    const best = this.engine.getBestAIMove(depth, 'b', tol);
    this.isBusy = false;
    if (best && !this.isGameOver && this.screen === 'playing') {
      await this.executeMove(best);
    }
  }

  private grantCoins(outcome: 'win' | 'lose', isBoss: boolean): number {
    let gain = 0;
    if (this.gameMode === 'ranked') {
      gain =
        outcome === 'win'
          ? isBoss
            ? XIANGQI_COIN_REWARDS.bossWin
            : XIANGQI_COIN_REWARDS.win
          : XIANGQI_COIN_REWARDS.other;
    } else if (this.gameMode === 'ai') {
      gain = outcome === 'win' ? Math.round(XIANGQI_COIN_REWARDS.win / 2) : Math.round(XIANGQI_COIN_REWARDS.other / 2);
    } else {
      gain = Math.round(XIANGQI_COIN_REWARDS.other / 2);
    }
    this.save.coins += gain;
    return gain;
  }

  private async handleMatchEnd(outcome: 'win' | 'lose'): Promise<void> {
    const trophyEl = document.getElementById('result-trophy')!;
    const titleEl = document.getElementById('result-title')!;
    const descEl = document.getElementById('result-desc')!;
    const rankUpEl = document.getElementById('rank-up-banner')!;
    const breakdownEl = document.getElementById('score-breakdown')!;
    const statsEl = document.getElementById('result-stats')!;
    const actionsEl = document.getElementById('result-actions')!;

    rankUpEl.classList.add('hidden');
    breakdownEl.classList.add('hidden');

    if (this.gameMode === 'ranked' && this.activeRankedStage) {
      const stage = this.activeRankedStage;
      if (outcome === 'win') {
        const oldTier = getTierForLevel(this.save.rankLevel);
        this.save.winStreak += 1;
        this.save.bestStreak = Math.max(this.save.bestStreak, this.save.winStreak);
        this.save.totalWins += 1;

        const breakdown = calculateRankedVictoryScore({
          level: stage.level,
          isBoss: stage.isBoss,
          totalMoves: this.engine.moveHistoryText.length,
          armyBonus: this.engine.countSurvivingBonus('r'),
          usedUndos: this.usedUndosCount,
          newStreak: this.save.winStreak,
        });
        this.lastRoundScore = breakdown;
        this.save.rankScore += breakdown.total;
        this.save.bestRankScore = Math.max(this.save.bestRankScore, this.save.rankScore);
        this.save.rankLevel += 1;
        const coins = this.grantCoins('win', stage.isBoss);
        const newSkins = this.autoUnlockSkinsByLevel();

        const newTier = getTierForLevel(this.save.rankLevel);
        await this.sdk.writeSave(this.save);
        await this.sdk.sendScore(this.save.rankScore);

        trophyEl.textContent = stage.isBoss ? '👑' : '🏆';
        titleEl.textContent = stage.isBoss ? `HẠ BOSS ẢI ${stage.level}!` : `VƯỢT ẢI ${stage.level}!`;
        descEl.textContent = `Tổng điểm Kỳ Vương: ${this.save.rankScore.toLocaleString()} điểm`;

        const banners: string[] = [];
        if (newTier.id !== oldTier.id) {
          banners.push(`🎉 THĂNG HẠNG! ${oldTier.badge} ${oldTier.name} ➔ ${newTier.badge} ${newTier.name}`);
        }
        if (newSkins.length > 0) banners.push(`🎁 Mở khóa skin: ${newSkins.join(', ')}`);
        if (banners.length > 0) {
          rankUpEl.innerHTML = banners.join('<br>');
          rankUpEl.classList.remove('hidden');
        }

        this.renderScoreBreakdown(breakdownEl, breakdown, false);
        breakdownEl.classList.remove('hidden');
        statsEl.textContent = `🪙 +${coins} Xu • 🔥 Chuỗi thắng: ${this.save.winStreak} • ${this.engine.moveHistoryText.length} nước đi`;

        actionsEl.innerHTML = `
          <button id="btn-ad-double" class="hud-btn ad-btn">📺 x2 Điểm & Xu Ải Này (+${breakdown.total.toLocaleString()} điểm)</button>
          <button id="btn-next-stage" class="hud-btn">⚔️ Sang Ải ${this.save.rankLevel}</button>
          <button id="btn-result-lobby" class="hud-btn secondary">🏠 Về Sảnh Chính</button>
        `;

        document.getElementById('btn-ad-double')!.addEventListener('click', async () => {
          if (this.doubledCurrentScore || !this.lastRoundScore) return;
          const ok = await this.sdk.showRewardedAd(
            'double_rank_score',
            `⚡ Nhân đôi +${this.lastRoundScore.total.toLocaleString()} điểm & ${coins} Xu!`
          );
          if (!ok) return;
          this.doubledCurrentScore = true;
          this.save.rankScore += this.lastRoundScore.total;
          this.save.coins += coins;
          this.save.bestRankScore = Math.max(this.save.bestRankScore, this.save.rankScore);
          await this.sdk.writeSave(this.save);
          await this.sdk.sendScore(this.save.rankScore);
          descEl.textContent = `Tổng điểm Kỳ Vương: ${this.save.rankScore.toLocaleString()} điểm (ĐÃ x2!)`;
          statsEl.textContent = `🪙 +${coins * 2} Xu (x2) • 🔥 Chuỗi thắng: ${this.save.winStreak}`;
          this.renderScoreBreakdown(breakdownEl, this.lastRoundScore, true);
          const b = document.getElementById('btn-ad-double') as HTMLButtonElement;
          b.disabled = true;
          b.textContent = '✅ Đã Nhận x2 Điểm & Xu!';
        });

        document.getElementById('btn-next-stage')!.addEventListener('click', async () => {
          this.resultModal.classList.remove('open');
          await this.sdk.showInterstitialIfEligible();
          this.startMatch();
        });
      } else {
        this.streakBeforeDefeat = this.save.winStreak;
        this.save.winStreak = 0;
        const pen = stage.tier.losePenalty;
        if (pen > 0) this.save.rankScore = Math.max(0, this.save.rankScore - pen);
        const coins = this.grantCoins('lose', false);
        await this.sdk.writeSave(this.save);

        trophyEl.textContent = '💀';
        titleEl.textContent = `THẤT THỦ ẢI ${stage.level}!`;
        descEl.textContent =
          pen > 0
            ? `Chủ Tướng thất thủ (-${pen} điểm). Xem quảng cáo để lùi 2 nước cứu ván ngay!`
            : `Chủ Tướng thất thủ (Rank ${stage.tier.name} được bảo hộ không trừ điểm).`;
        statsEl.textContent = `🪙 +${coins} Xu • ${this.engine.moveHistoryText.length} nước đi • Điểm Rank: ${this.save.rankScore.toLocaleString()}`;

        const streakBtn =
          this.streakBeforeDefeat > 0
            ? `<button id="btn-ad-streak" class="hud-btn secondary">📺 Giữ Chuỗi Thắng 🔥${this.streakBeforeDefeat} (AD)</button>`
            : '';

        actionsEl.innerHTML = `
          <button id="btn-ad-revive" class="hud-btn ad-btn">📺 Hồi Sinh Lùi 2 Nước Cứu Ván (AD)</button>
          ${streakBtn}
          <button id="btn-rematch" class="hud-btn">🔄 Đấu Lại Ải ${stage.level}</button>
          <button id="btn-result-lobby" class="hud-btn secondary">🏠 Về Sảnh Chính</button>
        `;

        document.getElementById('btn-ad-revive')!.addEventListener('click', async () => {
          const ok = await this.sdk.showRewardedAd('revive_rewind', '🛡️ Hồi Sinh • Lùi 2 nước cờ cuối!');
          if (!ok) return;
          if (pen > 0) this.save.rankScore += pen;
          this.save.winStreak = this.streakBeforeDefeat;
          await this.sdk.writeSave(this.save);
          this.resultModal.classList.remove('open');
          this.performUndoSteps(2);
          this.refreshHUD('🛡️ Đã Hồi Sinh! Phản công ngay!', false);
        });

        document.getElementById('btn-ad-streak')?.addEventListener('click', async () => {
          if (this.protectedCurrentStreak) return;
          const ok = await this.sdk.showRewardedAd(
            'protect_streak',
            `🔥 Bảo vệ chuỗi thắng ${this.streakBeforeDefeat} ván!`
          );
          if (!ok) return;
          this.protectedCurrentStreak = true;
          this.save.winStreak = this.streakBeforeDefeat;
          await this.sdk.writeSave(this.save);
          const b = document.getElementById('btn-ad-streak') as HTMLButtonElement;
          b.disabled = true;
          b.textContent = `✅ Đã Giữ Chuỗi 🔥${this.streakBeforeDefeat}`;
        });

        document.getElementById('btn-rematch')!.addEventListener('click', async () => {
          this.resultModal.classList.remove('open');
          await this.sdk.showInterstitialIfEligible();
          this.startMatch();
        });
      }
    } else {
      const redWon = outcome === 'win';
      const coins = this.grantCoins(outcome, false);
      await this.sdk.writeSave(this.save);
      trophyEl.textContent = this.gameMode === 'ai' && !redWon ? '💀' : '🏆';
      titleEl.textContent =
        this.gameMode === 'ai'
          ? redWon
            ? 'CHIẾN THẮNG!'
            : 'THẤT BẠI!'
          : `${redWon ? 'PHE ĐỎ' : 'PHE ĐEN'} THẮNG!`;
      descEl.textContent = 'Đã giành chiến thắng Tuyệt Sát!';
      statsEl.textContent = `🪙 +${coins} Xu • Tổng số nước đi: ${this.engine.moveHistoryText.length}`;

      const revBtn =
        this.gameMode === 'ai' && !redWon
          ? `<button id="btn-ad-revive-quick" class="hud-btn ad-btn">📺 Hồi Sinh Lùi 2 Nước (AD)</button>`
          : '';
      actionsEl.innerHTML = `
        ${revBtn}
        <button id="btn-rematch" class="hud-btn">⚔️ Tái Đấu Ngay</button>
        <button id="btn-result-lobby" class="hud-btn secondary">🏠 Về Sảnh Chính</button>
      `;
      document.getElementById('btn-ad-revive-quick')?.addEventListener('click', async () => {
        const ok = await this.sdk.showRewardedAd('revive_rewind', '🛡️ Hồi Sinh Lùi 2 Nước!');
        if (!ok) return;
        this.resultModal.classList.remove('open');
        this.performUndoSteps(2);
      });
      document.getElementById('btn-rematch')!.addEventListener('click', () => {
        this.resultModal.classList.remove('open');
        this.startMatch();
      });
    }

    document.getElementById('btn-result-lobby')?.addEventListener('click', () => {
      this.resultModal.classList.remove('open');
      this.enterLobby();
    });

    this.resultModal.classList.add('open');
  }

  private renderScoreBreakdown(el: HTMLElement, b: ScoreBreakdown, doubled: boolean): void {
    const finalPts = doubled ? b.total * 2 : b.total;
    el.innerHTML = `
      <div class="sb-row"><span>Điểm qua ải cơ bản</span><span>+${b.baseScore}</span></div>
      ${b.bossBonus > 0 ? `<div class="sb-row"><span>👹 Thưởng hạ Boss (x1.5)</span><span>+${b.bossBonus}</span></div>` : ''}
      ${b.speedBonus > 0 ? `<div class="sb-row"><span>⚡ Thưởng tốc chiến</span><span>+${b.speedBonus}</span></div>` : ''}
      <div class="sb-row"><span>🛡️ Thưởng bảo toàn quân</span><span>+${b.armyBonus}</span></div>
      ${b.noUndoBonus > 0 ? `<div class="sb-row"><span>🎖️ Thưởng không đi lại</span><span>+${b.noUndoBonus}</span></div>` : ''}
      <div class="sb-row"><span>🔥 Hệ số chuỗi thắng</span><span>x${b.streakMult.toFixed(1)}</span></div>
      <div class="sb-row total"><span>TỔNG ĐIỂM ẢI ${doubled ? '(ĐÃ x2 AD)' : ''}</span><span>+${finalPts.toLocaleString()}</span></div>
    `;
  }

  private updateCheckHalo(): void {
    if (this.engine.isInCheck(this.engine.turn)) {
      const gen = this.engine.findGeneral(this.engine.turn);
      this.sceneCtrl.setCheckSquare(gen);
    } else {
      this.sceneCtrl.setCheckSquare(null);
    }
  }

  private refreshHUD(statusText: string, isDanger: boolean): void {
    const isRed = this.engine.turn === 'r';
    this.chipRed.classList.toggle('active', isRed);
    this.chipBlack.classList.toggle('active', !isRed);

    this.statusPill.textContent = statusText;
    this.statusPill.classList.toggle('danger', isDanger);

    const list = this.engine.moveHistoryText;
    this.logCount.textContent = String(list.length);

    if (list.length === 0) {
      this.moveLog.innerHTML = '<div class="move-empty">Chưa có nước đi nào.</div>';
    } else {
      let html = '';
      for (let i = 0; i < list.length; i += 2) {
        const num = Math.floor(i / 2) + 1;
        const rMove = list[i] ?? '';
        const bMove = list[i + 1] ?? '';
        html += `<div class="move-row"><span class="move-num">${num}.</span><span>${rMove}</span><span>${bMove}</span></div>`;
      }
      this.moveLog.innerHTML = html;
      this.moveLog.scrollTop = this.moveLog.scrollHeight;
    }
  }

  private updateTooltip(data: XiangqiPieceUserData | null, clientX: number, clientY: number): void {
    if (!data || this.screen !== 'playing') {
      this.tooltip.style.display = 'none';
      return;
    }
    const meta = XIANGQI_UNITS[data.type];
    const hanzi = data.color === 'r' ? meta.hanziRed : meta.hanziBlack;
    const side = data.color === 'r' ? 'Phe Đỏ' : 'Phe Đen';

    this.tooltip.querySelector('.tt-name')!.textContent = `${hanzi} • ${meta.name}`;
    this.tooltip.querySelector('.tt-role')!.textContent = meta.role;
    if (data.skinMode === 'classic') {
      this.tooltip.querySelector('.tt-dynasty')!.textContent = `🪙 Quân Cờ Cổ Điển (${side})`;
    } else {
      const dyn = DYNASTIES[data.dynastyKey];
      this.tooltip.querySelector('.tt-dynasty')!.textContent = `${dyn.flag} ${dyn.name} (${side})`;
    }

    this.tooltip.style.display = 'block';
    const left = Math.min(window.innerWidth - 220, clientX + 16);
    const top = Math.min(window.innerHeight - 95, clientY + 14);
    this.tooltip.style.left = `${left}px`;
    this.tooltip.style.top = `${top}px`;
  }
}

new ChibiXiangqiApp();
