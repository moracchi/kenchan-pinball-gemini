import { PinballScene } from './tableBuilder.js';
import { PinballPhysics } from './physics.js';
import { SoundEngine } from './audio.js';
import {
  NUMBERBLOCKS,
  SOBU_LANES,
  PENCIL_ROLLOVERS,
  PENCIL_PALETTE,
  HIGHWAY_RAMP,
  MOVING_MINECART,
  PENCIL_SPINNER,
} from './layout.js';
import {
  loadRanking,
  addRankingEntry,
  resetRanking,
  getLastPlayerName,
  getTopScore,
  getTitleForScore,
  PRESET_NAMES,
} from './ranking.js';

const SLOT_SYMBOLS = [
  { id: 'seven', icon: '7️⃣', name: 'SUPER GEMINI 777', color: '#facc15', bonus: 100000, multiball: 2, fever: 20 },
  { id: 'sobu',  icon: '🚃', name: '総武線 超快速フィーバー', color: '#ffd400', bonus: 55000, multiball: 1, fever: 14 },
  { id: 'dia',   icon: '💎', name: 'マイクラ ダイヤラッシュ', color: '#38bdf8', bonus: 48000, multiball: 1, fever: 10 },
  { id: 'soup',  icon: '🌽', name: '黄金コーンスープ祭り', color: '#fbbf24', bonus: 40000, multiball: 0, fever: 16 },
  { id: 'etc',   icon: '🛣️', name: '高速ETCハイパーブースト', color: '#22c55e', bonus: 35000, multiball: 1, fever: 10 },
  { id: 'pen',   icon: '✏️', name: '虹色えんぴつドリーム', color: '#ec4899', bonus: 42000, multiball: 0, fever: 15 },
];

const SOBU_STATIONS = [
  'つぎは けんちゃん駅〜',
  'つぎは コーンスープ駅〜',
  'つぎは ダイヤ鉱山前〜',
  'つぎは にじいろえんぴつ駅〜',
  'つぎは フィーバー特急!!',
];

class KenchanPinballGame {
  constructor() {
    this.canvas = document.getElementById('pinball-canvas');
    this.sound = new SoundEngine();
    this.scene = new PinballScene(this.canvas);
    this.physics = new PinballPhysics(this.scene.highwayCurve, {
      onBumperHit: (bp, ball) => this._handleBumperHit(bp, ball),
      onSlingshotHit: (sl, x, z) => this._handleSlingshotHit(sl, x, z),
      onPencilRailHit: (ci, x, z) => this._handlePencilRailHit(ci, x, z),
      onNumberblockHit: (nb, ball) => this._handleNumberblockHit(nb, ball),
      onSobuLaneHit: (lane, ball) => this._handleSobuLaneHit(lane, ball),
      onPencilRolloverHit: (pr, ball) => this._handlePencilRolloverHit(pr, ball),
      onHighwayEnter: (ball) => this._handleHighwayEnter(ball),
      onHighwayComplete: (ball) => this._handleHighwayComplete(ball),
      onKickbackTriggered: (kb, ball) => this._handleKickbackTriggered(kb, ball),
      onKickbackReady: (id) => this.scene.setKickbackActive(id, true),
      onSavePostHit: (ball) => this._handleSavePostHit(ball),
      onMinecartHit: (x, z, ball) => this._handleMinecartHit(x, z, ball),
      onSpinnerPass: (speed, ball) => this._handleSpinnerPass(speed, ball),
      onCornSoupLaunch: (ball) => this._handleCornSoupLaunch(ball),
      onBallDrained: (ball) => this._handleBallDrained(ball),
    });

    // Core Game State
    this.mode = 'title'; // 'title' | 'playing' | 'gameover'
    this.score = 0;
    this.displayScore = 0;
    this.highScore = getTopScore();
    this.ballsLeft = 3;
    this.extraBallAwarded = false;
    this.combo = 0;
    this.maxCombo = 0;
    this.comboTimer = 0;
    this.multiplier = 1;
    this.jackpots = 0;

    // Fever & Ball Save & Motif Progress
    this.feverGauge = 0; // 0..100
    this.feverTimer = 0;
    this.ballSaveTimer = 0;
    this.cornSoupHits = 0;
    this.highwayLoops = 0;
    this.nbLit = new Set();
    this.sobuLit = new Set();
    this.pencilLit = new Set();
    this.nudgeCooldown = 0;
    this.lastNewRecordBanner = false;

    // Slot Machine State ("射幸心" excitement engine!)
    this.slotQueue = 0;
    this.slotActive = false;
    this.slotPhase = 'idle'; // 'idle' | 'spinning' | 'reach' | 'result'
    this.slotTimer = 0;
    this.slotTargets = [0, 0, 0];
    this.slotCurrent = [0, 1, 2];
    this.slotStopped = [true, true, true];
    this.slotTickAccum = 0;
    this.slotIsWin = false;
    this.slotIsReach = false;
    this.chancePressed = false;
    this.spinnerScoreTicks = 0;
    this.spinnerTickTimer = 0;
    this.sobuStationIdx = 0;
    this.highwaySpeedNotified = new WeakMap();

    // Plunger hold state
    this.plungerCharging = false;
    this.plungerChargeStart = 0;
    this.plungerPointerId = null;

    // Multi-touch pointer tracking for rock-solid iPad Safari flippers
    this.activePointers = new Map(); // pointerId -> 'left' | 'right'

    this._cacheDOM();
    this._bindEvents();
    this._renderRankingList();
    this._updateHUD(true);

    this.lastTime = performance.now();
    this._loop = this._loop.bind(this);
    requestAnimationFrame(this._loop);
  }

  _cacheDOM() {
    this.el = {
      score: document.getElementById('hud-score'),
      hiScore: document.getElementById('hud-hiscore'),
      balls: document.getElementById('hud-balls'),
      mult: document.getElementById('hud-mult'),
      comboBadge: document.getElementById('combo-badge'),
      comboNum: document.getElementById('combo-num'),
      feverFill: document.getElementById('fever-fill'),
      feverLabel: document.getElementById('fever-label'),
      ballSaveBadge: document.getElementById('ball-save-badge'),
      slotBox: document.getElementById('slot-machine'),
      reels: [
        document.getElementById('slot-reel-0'),
        document.getElementById('slot-reel-1'),
        document.getElementById('slot-reel-2'),
      ],
      slotStatus: document.getElementById('slot-status'),
      slotQueueDots: document.getElementById('slot-queue-dots'),
      banner: document.getElementById('cutin-banner'),
      bannerTitle: document.getElementById('cutin-title'),
      bannerSub: document.getElementById('cutin-sub'),
      flashOverlay: document.getElementById('flash-overlay'),
      floatingLayer: document.getElementById('floating-popups'),
      launchZone: document.getElementById('launch-zone'),
      launchFill: document.getElementById('launch-power-fill'),
      btnLeft: document.getElementById('btn-flip-left'),
      btnRight: document.getElementById('btn-flip-right'),
      btnMute: document.getElementById('btn-mute'),
      btnNudge: document.getElementById('btn-nudge'),
      btnRestart: document.getElementById('btn-restart'),
      btnRankOpen: document.getElementById('btn-rank-open'),
      btnChance: document.getElementById('btn-chance'),
      // Overlays
      titleOverlay: document.getElementById('title-overlay'),
      btnStart: document.getElementById('btn-start-game'),
      btnTitleRank: document.getElementById('btn-title-rank'),
      titleHiScore: document.getElementById('title-hiscore'),
      gameOverOverlay: document.getElementById('gameover-overlay'),
      goScore: document.getElementById('go-score'),
      goRankBadge: document.getElementById('go-rank-badge'),
      goTitleLabel: document.getElementById('go-title-label'),
      goCombo: document.getElementById('go-combo'),
      goJackpots: document.getElementById('go-jackpots'),
      goNewRecord: document.getElementById('go-new-record'),
      nameInput: document.getElementById('player-name-input'),
      presetNameWrap: document.getElementById('preset-name-pills'),
      btnSaveScore: document.getElementById('btn-save-score'),
      btnReplay: document.getElementById('btn-replay'),
      savedNotice: document.getElementById('saved-notice'),
      // Ranking Modal
      rankingModal: document.getElementById('ranking-modal'),
      rankingList: document.getElementById('ranking-list'),
      btnRankClose: document.getElementById('btn-rank-close'),
      btnRankReset: document.getElementById('btn-rank-reset'),
      // Motif checklist lights
      dotNb: document.getElementById('motif-nb'),
      dotSobu: document.getElementById('motif-sobu'),
      dotSoup: document.getElementById('motif-soup'),
      dotPen: document.getElementById('motif-pen'),
      dotHw: document.getElementById('motif-hw'),
    };

    // Populate quick-tap preset player names for easy iPad registration
    this.el.presetNameWrap.innerHTML = '';
    PRESET_NAMES.forEach((name) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'preset-pill';
      btn.textContent = name;
      btn.addEventListener('click', () => {
        this.el.nameInput.value = name;
      });
      this.el.presetNameWrap.appendChild(btn);
    });
    this.el.nameInput.value = getLastPlayerName();
    this.el.titleHiScore.textContent = this.highScore.toLocaleString();
  }

  _bindEvents() {
    window.addEventListener('resize', () => this.scene.handleResize());
    window.addEventListener('orientationchange', () => {
      setTimeout(() => this.scene.handleResize(), 120);
    });

    // Prevent iPad Safari bounce scroll / pinch zoom / context menu on game surface
    document.addEventListener('gesturestart', (e) => e.preventDefault(), { passive: false });
    document.addEventListener('gesturechange', (e) => e.preventDefault(), { passive: false });
    this.canvas.addEventListener('contextmenu', (e) => e.preventDefault());

    // Start / Replay / Ranking Buttons
    this.el.btnStart.addEventListener('click', () => {
      this.sound.unlock();
      this.startNewGame();
    });
    this.el.btnReplay.addEventListener('click', () => {
      this.sound.unlock();
      this.startNewGame();
    });
    this.el.btnTitleRank.addEventListener('click', () => {
      this.sound.unlock();
      this._openRanking();
    });
    this.el.btnRankOpen.addEventListener('click', () => {
      this.sound.unlock();
      this._openRanking();
    });
    this.el.btnRankClose.addEventListener('click', () => {
      this.el.rankingModal.classList.add('hidden');
    });
    this.el.btnRankReset.addEventListener('click', () => {
      if (confirm('ランキングを最初の記録にもどしますか？')) {
        resetRanking();
        this.highScore = getTopScore();
        this._renderRankingList();
        this._updateHUD(true);
      }
    });

    this.el.btnSaveScore.addEventListener('click', () => {
      if (this.scoreSaved) return;
      const result = addRankingEntry({
        name: this.el.nameInput.value,
        score: this.score,
        maxCombo: this.maxCombo,
        jackpots: this.jackpots,
      });
      this.scoreSaved = true;
      this.highScore = getTopScore();
      this.el.btnSaveScore.disabled = true;
      this.el.btnSaveScore.textContent = 'とうろく完了！';
      this.el.savedNotice.textContent = result.rank
        ? `🎉 第 ${result.rank} 位 にランクインしました！`
        : '記録をほぞんしました！';
      this.el.savedNotice.classList.remove('hidden');
      this._renderRankingList(result.entry.id);
      this.el.titleHiScore.textContent = this.highScore.toLocaleString();
      this.sound.playCoinShower();
    });

    this.el.btnMute.addEventListener('click', () => {
      this.sound.unlock();
      const muted = this.sound.toggleMute();
      this.el.btnMute.textContent = muted ? '🔇' : '🔊';
    });

    this.el.btnNudge.addEventListener('pointerdown', (e) => {
      e.stopPropagation();
      this.sound.unlock();
      this._triggerNudge((Math.random() - 0.5) * 2);
    });

    this.el.btnRestart.addEventListener('click', (e) => {
      e.stopPropagation();
      this.sound.unlock();
      if (this.mode === 'playing') {
        this.startNewGame();
      }
    });

    this.el.btnChance.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      e.stopPropagation();
      this.sound.unlock();
      this._handleChanceButtonPush();
    });

    // Plunger Touch / Mouse Controls (works smoothly on iPad Safari with short tap OR hold!)
    const startCharge = (e) => {
      e.preventDefault();
      e.stopPropagation();
      this.sound.unlock();
      if (this.mode !== 'playing' || !this.physics.hasBallInPlunger()) return;
      this.plungerCharging = true;
      this.plungerChargeStart = performance.now();
      this.plungerPointerId = e.pointerId;
      this.el.launchZone.classList.add('charging');
    };
    const releaseCharge = (e) => {
      if (!this.plungerCharging) return;
      if (e && e.pointerId !== undefined && this.plungerPointerId !== null && e.pointerId !== this.plungerPointerId) return;
      e?.preventDefault();
      e?.stopPropagation();
      this._firePlunger();
    };
    this.el.launchZone.addEventListener('pointerdown', startCharge);
    window.addEventListener('pointerup', releaseCharge);
    window.addEventListener('pointercancel', releaseCharge);

    // Multi-touch Flipper Controls across whole game viewport + visual left/right buttons
    const onTouchAreaDown = (e) => {
      if (this.mode !== 'playing') return;
      if (e.target.closest('button, input, .modal-card, .overlay-card, #launch-zone, .top-controls')) return;
      e.preventDefault();
      this.sound.unlock();
      const side = e.clientX < window.innerWidth * 0.5 ? 'left' : 'right';
      this.activePointers.set(e.pointerId, side);
      this._syncFlippersFromPointers();
    };

    const bindFlipButton = (btn, side) => {
      btn.addEventListener('pointerdown', (e) => {
        if (this.mode !== 'playing') return;
        e.preventDefault();
        e.stopPropagation();
        this.sound.unlock();
        this.activePointers.set(e.pointerId, side);
        this._syncFlippersFromPointers();
      });
    };
    bindFlipButton(this.el.btnLeft, 'left');
    bindFlipButton(this.el.btnRight, 'right');

    const onPointerEnd = (e) => {
      if (this.activePointers.has(e.pointerId)) {
        this.activePointers.delete(e.pointerId);
        this._syncFlippersFromPointers();
      }
    };

    window.addEventListener('pointerdown', onTouchAreaDown, { passive: false });
    window.addEventListener('pointerup', onPointerEnd);
    window.addEventListener('pointercancel', onPointerEnd);

    // Keyboard controls (for Desktop + iPad Magic Keyboard!)
    this.keys = new Set();
    window.addEventListener('keydown', (e) => {
      if (document.activeElement && document.activeElement.tagName === 'INPUT') return;
      if (['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Space', ' '].includes(e.key)) {
        e.preventDefault();
      }
      this.sound.unlock();
      if (this.mode !== 'playing') return;

      const k = e.code;
      if (this.keys.has(k)) return;
      this.keys.add(k);

      if (k === 'ArrowLeft' || k === 'KeyA' || k === 'KeyZ' || k === 'ShiftLeft') {
        this._syncFlippersFromPointers();
      } else if (k === 'ArrowRight' || k === 'KeyD' || k === 'Slash' || k === 'ShiftRight') {
        this._syncFlippersFromPointers();
      } else if (k === 'Space' || k === 'ArrowDown' || k === 'Enter') {
        if (this.physics.hasBallInPlunger()) {
          this.plungerCharging = true;
          this.plungerChargeStart = performance.now();
          this.el.launchZone.classList.add('charging');
        }
      } else if (k === 'ArrowUp' || k === 'KeyW') {
        this._triggerNudge((Math.random() - 0.5) * 2);
      }
    });

    window.addEventListener('keyup', (e) => {
      const k = e.code;
      this.keys.delete(k);
      if (k === 'ArrowLeft' || k === 'KeyA' || k === 'KeyZ' || k === 'ShiftLeft' ||
          k === 'ArrowRight' || k === 'KeyD' || k === 'Slash' || k === 'ShiftRight') {
        this._syncFlippersFromPointers();
      } else if (k === 'Space' || k === 'ArrowDown' || k === 'Enter') {
        if (this.plungerCharging) this._firePlunger();
      }
    });
  }

  _syncFlippersFromPointers() {
    let left = this.keys.has('ArrowLeft') || this.keys.has('KeyA') || this.keys.has('KeyZ') || this.keys.has('ShiftLeft');
    let right = this.keys.has('ArrowRight') || this.keys.has('KeyD') || this.keys.has('Slash') || this.keys.has('ShiftRight');

    for (const side of this.activePointers.values()) {
      if (side === 'left') left = true;
      if (side === 'right') right = true;
    }

    const leftJustPressed = this.physics.setFlipper('left', left);
    const rightJustPressed = this.physics.setFlipper('right', right);
    if (leftJustPressed || rightJustPressed) {
      this.sound.playFlipper();
    }
    this.el.btnLeft.classList.toggle('pressed', left);
    this.el.btnRight.classList.toggle('pressed', right);
  }

  _firePlunger() {
    const heldMs = performance.now() - this.plungerChargeStart;
    // Quick tap automatically gives a crisp 0.85 power launch; holding sweeps 0.45..1.0!
    const power = heldMs < 160 ? 0.85 : Math.min(1, 0.35 + (heldMs / 950) * 0.65);
    this.plungerCharging = false;
    this.plungerPointerId = null;
    this.el.launchZone.classList.remove('charging');
    this.el.launchFill.style.width = '0%';

    if (this.physics.launchPlungerBall(power)) {
      this.sound.playLaunch(power);
      this.scene.addShake(0.3);
      // Generous 14-second Ball Save on every ball launch!
      this.ballSaveTimer = Math.max(this.ballSaveTimer, 14.0);
      this._showCutin('🚀 発射 GO!!', 'ボールセーブ 14秒 ON！', 'cyan', 1.4);
    }
  }

  _triggerNudge(dirX) {
    if (this.mode !== 'playing' || this.nudgeCooldown > 0) return;
    this.nudgeCooldown = 1.1;
    this.physics.nudge(dirX);
    this.scene.addShake(0.55);
    this.sound.playSlingshot();
    this._spawnFloatingText(0, 1.5, 8, '⚡ ゆらし!', '#facc15');
  }

  startNewGame() {
    this.mode = 'playing';
    this.score = 0;
    this.displayScore = 0;
    this.ballsLeft = 3;
    this.extraBallAwarded = false;
    this.combo = 0;
    this.maxCombo = 0;
    this.comboTimer = 0;
    this.multiplier = 1;
    this.jackpots = 0;
    this.feverGauge = 0;
    this.feverTimer = 0;
    this.ballSaveTimer = 14.0;
    this.cornSoupHits = 0;
    this.highwayLoops = 0;
    this.nbLit.clear();
    this.sobuLit.clear();
    this.pencilLit.clear();
    this.slotQueue = 0;
    this.slotActive = false;
    this.slotPhase = 'idle';
    this.chancePressed = false;
    this.spinnerScoreTicks = 0;
    this.el.btnChance.classList.add('hidden');
    this.lastNewRecordBanner = false;
    this.scoreSaved = false;
    this.activePointers.clear();

    this.physics.resetTableState();
    this.physics.spawnBallInPlunger();

    // Reset 3D visual lights
    NUMBERBLOCKS.forEach((n) => this.scene.triggerNumberblockHit(n.id, false));
    SOBU_LANES.forEach((l) => this.scene.setSobuLaneLit(l.id, false));
    PENCIL_ROLLOVERS.forEach((p) => this.scene.setPencilLit(p.id, false));
    this.scene.setKickbackActive('kb_left', true);
    this.scene.setKickbackActive('kb_right', true);
    this.scene.setFeverMode(false);
    this.scene.setReachMode(false);

    this.el.titleOverlay.classList.add('hidden');
    this.el.gameOverOverlay.classList.add('hidden');
    this.el.rankingModal.classList.add('hidden');
    this.el.slotBox.classList.remove('reach', 'jackpot');
    this.el.slotStatus.textContent = 'ギミック達成でスロット回転!';
    this._updateSlotQueueUI();
    this._updateMotifDots();
    this._updateHUD(true);

    this.sound.setFever(false);
    this.sound.startBGM();
    this._showCutin('けんちゃんピンボール', '右下のボタンで発射しよう！', 'gold', 2.0);
  }

  // ---- Scoring, Combo & Fever Excitement Engine ----
  _addScore(basePoints, x, z, label = '', colorHex = 0xfef08a, feverBoost = 4) {
    this.combo++;
    this.comboTimer = 3.2;
    if (this.combo > this.maxCombo) this.maxCombo = this.combo;

    const feverMult = this.feverTimer > 0 ? 3 : 1;
    const comboBonus = 1 + Math.min(2.0, Math.floor(this.combo / 5) * 0.25);
    const earned = Math.round(basePoints * this.multiplier * feverMult * comboBonus);
    this.score += earned;

    // Extra ball milestone at 150,000 points!
    if (!this.extraBallAwarded && this.score >= 150000) {
      this.extraBallAwarded = true;
      this.ballsLeft++;
      this.sound.playJackpotFanfare();
      this._showCutin('🌟 1UP EXTRA BALL!!', '15万点達成！ボール +1 ボーナス！', 'rainbow', 2.6);
      this._triggerScreenFlash('gold');
    }

    // Celebrate beating High Score in real time!
    if (!this.lastNewRecordBanner && this.highScore > 0 && this.score > this.highScore) {
      this.lastNewRecordBanner = true;
      this.highScore = this.score;
      this.sound.playKyuin();
      this._showCutin('👑 NEW RECORD!!', '歴代1位スコアこうしん!!', 'rainbow', 2.4);
      this.scene.spawnRainbowShower(40);
    } else if (this.score > this.highScore) {
      this.highScore = this.score;
    }

    // Every 15 combos triggers a free Slot Chance!
    if (this.combo > 0 && this.combo % 15 === 0) {
      this._queueSlotSpin('🔥 15コンボ SLOT!!');
    }

    // Fill FEVER gauge
    if (this.feverTimer <= 0) {
      this.feverGauge = Math.min(100, this.feverGauge + feverBoost);
      if (this.feverGauge >= 100) {
        this._startFeverMode(18, '🔥 けんちゃん FEVER TIME!! 🔥', '全スコア3倍＆セーブポスト展開！');
      }
    }

    // Floating score popup
    const cssColor = '#' + colorHex.toString(16).padStart(6, '0');
    const text = label ? `${label} +${earned.toLocaleString()}` : `+${earned.toLocaleString()}`;
    this._spawnFloatingText(x, 2.0, z, text, cssColor);
  }

  _startFeverMode(duration = 18, title = '🔥 FEVER TIME!! 🔥', sub = '全スコア 3倍!! 連撃チャンス!!') {
    const wasActive = this.feverTimer > 0;
    this.feverTimer = Math.max(this.feverTimer, duration);
    this.feverGauge = 100;
    this.scene.setFeverMode(true);
    this.sound.setFever(true);
    this.scene.triggerSobuBoost();
    this.scene.spawnRainbowShower(55);
    this._triggerScreenFlash('rainbow');
    this.scene.addShake(0.8);
    if (!wasActive) {
      this.sound.playJackpotFanfare();
      // Auto-launch an exciting bonus multiball if only 1 ball is on table!
      if (this.physics.balls.length < 2) {
        this.physics.spawnMultiballFromTop();
      }
    }
    this._showCutin(title, sub, 'rainbow', 2.6);
  }

  // ---- 6-Motif Event Handlers ----
  _handleBumperHit(bp, ball) {
    this.scene.triggerBumperHit(bp.id);
    this.scene.spawnBurst(bp.x, 1.8, bp.z, bp.color, bp.kind === 'tnt' ? 24 : 15, bp.kind === 'tnt' ? 14 : 10);
    this.scene.spawnShockwave(bp.x, bp.z, bp.color, bp.kind === 'tnt' ? 6.0 : 4.2);

    if (bp.motif === 'cornsoup') {
      this.cornSoupHits++;
      this.sound.playCornSoup();
      this.scene.addShake(0.35);
      // Extra corn & golden droplets burst
      this.scene.spawnBurst(bp.x, 2.5, bp.z, 0xfef08a, 16, 9);
      this._addScore(bp.points, bp.x, bp.z, '🌽あったか!', 0xfde047, 9);
      if (this.cornSoupHits % 3 === 0) {
        this.sound.playSoupChargeLaunch();
        this.scene.triggerSoupSwirl();
        this.physics.captureBallInCornSoup(ball, 0.52);
        this.multiplier = Math.min(12, this.multiplier + 1);
        this._queueSlotSpin('🌽 濃厚ポタージュ SLOT!');
        this._showCutin('🌽 あったかスープ大噴射!!', 'ぐるぐるチャージ → 黄金キャノン発射＆倍率UP!', 'gold', 1.7);
      }
      this._updateMotifDots();
    } else {
      // Minecraft Voxel Bumper!
      this.sound.playBumper(this.combo + 1, bp.kind);
      this.scene.addShake(bp.kind === 'tnt' ? 0.72 : 0.32);
      const label = bp.kind === 'tnt' ? '🧨TNTドカン!' : bp.kind === 'diamond' ? '💎ダイヤ!' : '🌿マイクラ!';
      this._addScore(bp.points, bp.x, bp.z, label, bp.color, bp.kind === 'tnt' ? 10 : 6);
    }
  }

  _handleSlingshotHit(sl, x, z) {
    this.scene.triggerSlingshotHit(sl.id);
    this.sound.playSlingshot();
    const col = PENCIL_PALETTE[sl.colorIndex];
    this.scene.spawnBurst(x, 1.0, z, col, 10, 8);
    this._addScore(600, x, z, '✏️シャキーン!', col, 3);
  }

  _handlePencilRailHit(colorIndex, x, z) {
    const col = PENCIL_PALETTE[colorIndex % PENCIL_PALETTE.length];
    this.sound.playPencil(colorIndex);
    this.scene.spawnBurst(x, 0.9, z, col, 6, 6);
  }

  _handleNumberblockHit(nb, ball) {
    const alreadyLit = this.nbLit.has(nb.id);
    this.nbLit.add(nb.id);
    this.scene.triggerNumberblockHit(nb.id, true);
    this.sound.playNumberblock(nb.num);
    this.scene.spawnBurst(nb.x + 0.6, 1.8, nb.z, nb.hex, 16, 9);
    this.scene.spawnShockwave(nb.x + 0.5, nb.z, nb.hex, 3.6);
    this.scene.addShake(0.32);

    const sum = Array.from(this.nbLit).reduce((acc, id) => {
      const f = NUMBERBLOCKS.find((n) => n.id === id);
      return acc + (f ? f.num : 0);
    }, 0);

    this._addScore(2000 + nb.num * 400, nb.x + 1.2, nb.z, `🔢 ${nb.num} (合計${sum})`, nb.hex, alreadyLit ? 4 : 9);

    if (this.nbLit.size >= NUMBERBLOCKS.length) {
      // ALL 1..5 COMPLETE -> NUMBERBLOCK 10 SUPER CELEBRATION!
      this.nbLit.clear();
      NUMBERBLOCKS.forEach((n) => this.scene.triggerNumberblockHit(n.id, false));
      this.scene.triggerNumberblockTenCelebrate();
      this.multiplier = Math.min(12, this.multiplier + 2);
      this.sound.playKyuin();
      this.scene.spawnRainbowShower(35);
      this._addScore(15000, -6, 1, '🔢 1〜5コンプリート!', 0xfacc15, 25);
      this._showCutin('🔢 NUMBERBLOCKS 10!!', '倍率 +2 UP!! 激アツスロット発動!!', 'rainbow', 2.4);
      this._queueSlotSpin('🔢 ナンバー10 SLOT!');
    }
    this._updateMotifDots();
  }

  _handleSobuLaneHit(lane, ball) {
    this.sobuLit.add(lane.id);
    this.scene.setSobuLaneLit(lane.id, true);
    this.scene.triggerSobuBoost();
    this.sound.playSobuDeparture();
    this.scene.spawnBurst(lane.x, 1.2, lane.z, 0xffd400, 14, 9);
    this._addScore(2500, lane.x, lane.z, `🚃 総武線「${lane.label}」`, 0xffd400, 10);

    if (this.sobuLit.size >= SOBU_LANES.length) {
      this.sobuLit.clear();
      SOBU_LANES.forEach((l) => this.scene.setSobuLaneLit(l.id, false));
      this.sound.playJackpotFanfare();
      this.scene.spawnTrainCoinDrop();
      this.scene.spawnRainbowShower(45);
      const stationMsg = SOBU_STATIONS[this.sobuStationIdx % SOBU_STATIONS.length];
      this.sobuStationIdx++;
      this._addScore(20000, -1, -15, '🚃 総武線 発車!!', 0xffd400, 35);
      this._showCutin(`🚃 ${stationMsg}`, '総武線コイン投下＆マルチボール出動!!', 'gold', 1.9);
      if (this.physics.balls.length < 3) {
        this.physics.spawnMultiballFromTop();
      }
      this._queueSlotSpin('🚃 総武線 SLOT!');
    }
    this._updateMotifDots();
  }

  _handlePencilRolloverHit(pr, ball) {
    const isNew = !this.pencilLit.has(pr.id);
    this.pencilLit.add(pr.id);
    this.scene.setPencilLit(pr.id, true);
    this.sound.playPencil(pr.colorIndex);
    this.scene.spawnBurst(pr.x, 1.0, pr.z, pr.color, 12, 8);
    this._addScore(isNew ? 1800 : 900, pr.x, pr.z, `✏️ ${pr.name}`, pr.color, isNew ? 7 : 3);

    if (this.pencilLit.size >= PENCIL_ROLLOVERS.length) {
      this.pencilLit.clear();
      PENCIL_ROLLOVERS.forEach((p) => this.scene.setPencilLit(p.id, false));
      this.sound.playKyuin();
      this.scene.spawnRainbowShower(50);
      this._addScore(25000, 0, 0, '🌈 7色えんぴつ完成!', 0xec4899, 40);
      this._showCutin('✏️🌈 RAINBOW COMPLETE!!', '色えんぴつ7色達成!! スロット確定!!', 'rainbow', 2.4);
      this._queueSlotSpin('🌈 虹色えんぴつ SLOT!');
    }
    this._updateMotifDots();
  }

  _handleHighwayEnter(ball) {
    this.scene.triggerETCGate();
    this.sound.playETCBoost();
    this.scene.spawnBurst(HIGHWAY_RAMP.entryX, 2.0, HIGHWAY_RAMP.entryZ, 0x4ade80, 22, 12);
    this.scene.spawnShockwave(HIGHWAY_RAMP.entryX, HIGHWAY_RAMP.entryZ, 0xa855f7, 5.2);
    this.scene.addShake(0.45);
    this._addScore(4000, HIGHWAY_RAMP.entryX, HIGHWAY_RAMP.entryZ, '🛣️ ETC通過!!', 0x4ade80, 14);
  }

  _handleHighwayComplete(ball) {
    this.highwayLoops++;
    this.sound.playCoinShower();
    this.scene.spawnBurst(-8.5, 1.4, 9.8, 0x22c55e, 18, 10);
    const loopBonus = 8000 + this.highwayLoops * 3000;
    this._addScore(loopBonus, -6.5, 8.0, `🛣️ 高速${this.highwayLoops}周目!`, 0x4ade80, 20);
    this._queueSlotSpin(`🛣️ 高速ETC ${this.highwayLoops}周目!`);
    if (this.highwayLoops % 2 === 0) {
      this._showCutin('🛣️ ハイウェイ・ターボ!!', `連続 ${this.highwayLoops}周突破！マルチボール解放！`, 'cyan', 2.2);
      if (this.physics.balls.length < 3) {
        this.physics.spawnMultiballFromTop();
      }
    }
    this._updateMotifDots();
  }

  _handleKickbackTriggered(kb, ball) {
    this.scene.setKickbackActive(kb.id, false);
    this.sound.playKickback();
    this.scene.spawnBurst(kb.x, 1.2, kb.z, kb.side === 'left' ? 0xef4444 : 0xa855f7, 22, 12);
    this.scene.spawnShockwave(kb.x, kb.z, 0xfacc15, 4.5);
    this.scene.addShake(0.5);
    this._addScore(2000, kb.x, kb.z - 2, `🛡️ ${kb.label}`, 0xfacc15, 6);
  }

  _handleSavePostHit(ball) {
    this.sound.playBallSave();
    this.scene.spawnBurst(-1.1, 1.2, 17.6, 0xfacc15, 16, 9);
    this._spawnFloatingText(-1.1, 2.0, 16.5, '🛡️ ナイスセーブ!', '#fde047');
  }

  _handleMinecartHit(x, z, ball) {
    this.scene.triggerMinecartHit();
    this.sound.playMinecartHit();
    this.scene.spawnBurst(x, 1.4, z, 0x38bdf8, 22, 12);
    this.scene.spawnBurst(x, 1.6, z, 0xfacc15, 12, 10);
    this.scene.spawnShockwave(x, z, 0xfacc15, 4.8);
    this.scene.addShake(0.5);
    this._addScore(MOVING_MINECART.points, x, z, '⛏️ ダイヤトロッコ!!', 0x38bdf8, 18);
    if (Math.random() < 0.5) {
      this._queueSlotSpin('⛏️ ダイヤトロッコ SLOT!');
    }
  }

  _handleSpinnerPass(speed, ball) {
    const spins = Math.max(4, Math.min(10, Math.round(speed * 0.25)));
    this.scene.triggerSpinnerSpin(14 + speed * 0.45);
    this.spinnerScoreTicks = Math.min(14, this.spinnerScoreTicks + spins);
    this.spinnerTickTimer = 0;
    this.scene.spawnBurst(PENCIL_SPINNER.x, 1.5, PENCIL_SPINNER.z, 0xec4899, 14, 10);
    this._spawnFloatingText(PENCIL_SPINNER.x + 1.2, 2.2, PENCIL_SPINNER.z, '✏️🌈 スピナー連打!!', '#f472b6');
  }

  _handleCornSoupLaunch(ball) {
    this.sound.playCoinShower();
    this.scene.spawnBurst(2.45, 2.6, -3.7, 0xfde047, 28, 14);
    this.scene.spawnShockwave(2.45, -3.7, 0xfacc15, 6.2);
    this.scene.addShake(0.65);
    this._addScore(6000, 2.45, -3.7, '🌽 スープ砲発射!!', 0xfef08a, 14);
    // 50% chance to toss an extra bonus multiball straight out of the delicious soup!
    if (this.physics.balls.length < 3 && Math.random() < 0.5) {
      this.physics.spawnMultiballFromTop();
      this._spawnFloatingText(0, 2.2, -10, '🌽 おかわりマルチボール!!', '#fde047');
    }
  }

  _handleChanceButtonPush() {
    if (this.slotPhase !== 'reach' || this.chancePressed) return;
    this.chancePressed = true;
    this.el.btnChance.classList.add('hidden');
    this.sound.playChancePush();
    this.scene.addShake(0.8);
    this._triggerScreenFlash('rainbow');
    this.scene.spawnRainbowShower(32);

    // Thrilling arcade "push to upgrade" chance! If it wasn't a win, 65% chance to FORCE-UPGRADE into a Jackpot!!
    if (!this.slotIsWin && Math.random() < 0.65) {
      this.slotIsWin = true;
      this.slotTargets[2] = this.slotTargets[0];
      this.el.slotStatus.textContent = '🌈 確定昇格!! キュイン!! 🌈';
      this._showCutin('🌈 レインボー確定昇格!!', 'CHANCEボタン大成功!!', 'rainbow', 1.4);
    } else if (this.slotIsWin) {
      this.el.slotStatus.textContent = '🔥 超激アツ!! 確定だ!! 🔥';
    } else {
      this.el.slotStatus.textContent = '⚡ パワー注入!! どうなる!?';
    }
    // Speed up reel 2 reveal slightly right after pushing the button for snappy feedback!
    this.slotTimer = Math.max(this.slotTimer, 2.05);
  }

  _handleBallDrained(ball) {
    // Still have another ball active (Multiball) -> keep rocking!
    if (this.physics.balls.length > 0) {
      this._spawnFloatingText(0, 1.5, 16, 'マルチボール継続!', '#38bdf8');
      return;
    }

    // Ball Save active -> FREE instant relaunch!
    if (this.ballSaveTimer > 0) {
      this.sound.playBallSave();
      this.physics.spawnBallInPlunger();
      this._showCutin('🛡️ BALL SAVED!!', 'ラッキー復活！もう一回発射しよう！', 'cyan', 1.9);
      return;
    }

    // Consume 1 ball
    this.sound.playBallLost();
    this.ballsLeft--;
    this.combo = 0;
    this.multiplier = Math.max(1, Math.floor(this.multiplier * 0.5));

    if (this.ballsLeft > 0) {
      this.physics.spawnBallInPlunger();
      this.ballSaveTimer = 14.0;
      this.physics.kickbackReady.kb_left = true;
      this.physics.kickbackReady.kb_right = true;
      this.scene.setKickbackActive('kb_left', true);
      this.scene.setKickbackActive('kb_right', true);
      this._showCutin(`のこりボール ${this.ballsLeft} 球！`, 'セーブ＆キックバック全回復！', 'gold', 1.8);
    } else {
      this._triggerGameOver();
    }
  }

  // ---- High-Excitement 3-Reel Slot Machine ("射幸心" Engine!) ----
  _queueSlotSpin(reasonText = '🎰 SLOT CHANCE!!') {
    this.slotQueue = Math.min(5, this.slotQueue + 1);
    this._updateSlotQueueUI();
    if (!this.slotActive) {
      this._startNextSlotSpin(reasonText);
    }
  }

  _startNextSlotSpin(reasonText = '🎰 SLOT CHANCE!!') {
    if (this.slotQueue <= 0) return;
    this.slotQueue--;
    this._updateSlotQueueUI();

    this.slotActive = true;
    this.slotPhase = 'spinning';
    this.slotTimer = 0;
    this.slotTickAccum = 0;
    this.slotStopped = [false, false, false];
    this.el.slotBox.classList.remove('reach', 'jackpot');
    this.el.slotBox.classList.add('spinning');
    this.el.slotStatus.textContent = reasonText;

    // Generous, exciting odds: ~58% win normally, ~76% during Fever or high queue!
    const winChance = this.feverTimer > 0 || this.slotQueue >= 2 ? 0.76 : 0.58;
    this.slotIsWin = Math.random() < winChance;

    if (this.slotIsWin) {
      // Pick winning symbol (777 has juicy ~22% share of wins!)
      const r = Math.random();
      const symIdx = r < 0.22 ? 0 : 1 + Math.floor(Math.random() * (SLOT_SYMBOLS.length - 1));
      this.slotTargets = [symIdx, symIdx, symIdx];
      this.slotIsReach = true;
    } else {
      const a = Math.floor(Math.random() * SLOT_SYMBOLS.length);
      // 72% of non-wins still create a thrilling 2-symbol Reach + Mini Bonus!
      const makeReach = Math.random() < 0.72;
      const b = makeReach ? a : (a + 1 + Math.floor(Math.random() * (SLOT_SYMBOLS.length - 1))) % SLOT_SYMBOLS.length;
      const c = (a + 1 + Math.floor(Math.random() * (SLOT_SYMBOLS.length - 1))) % SLOT_SYMBOLS.length;
      this.slotTargets = [a, b, c];
      this.slotIsReach = makeReach;
    }
  }

  _updateSlot(dt) {
    if (!this.slotActive) {
      if (this.slotQueue > 0 && this.mode === 'playing') {
        this._startNextSlotSpin('🎰 連続スロット回転!!');
      }
      return;
    }

    this.slotTimer += dt;
    this.slotTickAccum += dt;

    // Spin unstopped reels smoothly (slow down dramatically during Reach!)
    const spinStep = this.slotPhase === 'reach' ? 0.11 : 0.055;
    if (this.slotTickAccum >= spinStep) {
      this.slotTickAccum = 0;
      let anySpinning = false;
      for (let i = 0; i < 3; i++) {
        if (!this.slotStopped[i]) {
          this.slotCurrent[i] = (this.slotCurrent[i] + 1) % SLOT_SYMBOLS.length;
          this.el.reels[i].textContent = SLOT_SYMBOLS[this.slotCurrent[i]].icon;
          anySpinning = true;
        }
      }
      if (anySpinning) this.sound.playSlotTick(Math.floor(this.slotTimer * 20));
    }

    // Stop Reel 0 at 0.55s
    if (!this.slotStopped[0] && this.slotTimer >= 0.55) {
      this.slotStopped[0] = true;
      this.slotCurrent[0] = this.slotTargets[0];
      this.el.reels[0].textContent = SLOT_SYMBOLS[this.slotTargets[0]].icon;
      this.sound.playSlotStop(0);
    }

    // Stop Reel 1 at 1.05s
    if (!this.slotStopped[1] && this.slotTimer >= 1.05) {
      this.slotStopped[1] = true;
      this.slotCurrent[1] = this.slotTargets[1];
      this.el.reels[1].textContent = SLOT_SYMBOLS[this.slotTargets[1]].icon;
      this.sound.playSlotStop(1);

      if (this.slotIsReach) {
        // EXCITING REACH EFFECT + Interactive CHANCE Push Button!
        this.slotPhase = 'reach';
        this.chancePressed = false;
        this.scene.setReachMode(true);
        this.el.slotBox.classList.add('reach');
        this.el.slotStatus.textContent = '⚡ 激アツ!! リーチ!! CHANCEを押せ!!';
        this.el.btnChance.classList.remove('hidden');
        this.sound.playReach();
        this._triggerScreenFlash('red');
      }
    }

    // Stop Reel 2 (1.5s normally, or suspenseful 2.45s on Reach!)
    const stopTime2 = this.slotIsReach ? 2.45 : 1.5;
    if (!this.slotStopped[2] && this.slotTimer >= stopTime2) {
      this.slotStopped[2] = true;
      this.slotCurrent[2] = this.slotTargets[2];
      this.el.reels[2].textContent = SLOT_SYMBOLS[this.slotTargets[2]].icon;
      this.scene.setReachMode(false);
      this.el.btnChance.classList.add('hidden');
      this.el.slotBox.classList.remove('spinning', 'reach');
      this.slotPhase = 'result';
      this._resolveSlotResult();
    }

    // Finish result hold and move on to next queued spin
    if (this.slotPhase === 'result' && this.slotTimer >= stopTime2 + 1.5) {
      this.slotActive = false;
      this.slotPhase = 'idle';
      this.el.slotBox.classList.remove('jackpot');
      if (this.slotQueue === 0) {
        this.el.slotStatus.textContent = 'ギミック達成でスロット回転!';
      }
    }
  }

  _resolveSlotResult() {
    if (this.slotIsWin) {
      const sym = SLOT_SYMBOLS[this.slotTargets[0]];
      this.jackpots++;
      this.el.slotBox.classList.add('jackpot');
      this.el.slotStatus.textContent = `🎉 ${sym.icon}${sym.icon}${sym.icon} 大当たり!! 🎉`;

      // Iconic "キュイン！キュイン！キュイーーーン！" + Jackpot Fanfare!
      this.sound.playJackpotFanfare();
      this._triggerScreenFlash('rainbow');
      this.scene.addShake(1.25);
      this.scene.spawnRainbowShower(75);
      this.scene.spawnShockwave(0, 0, 0xfacc15, 11);

      const mult = this.feverTimer > 0 ? 2 : 1;
      const totalBonus = sym.bonus * mult;
      this.score += totalBonus;
      if (this.score > this.highScore) this.highScore = this.score;

      // Spawn Multiballs!
      for (let m = 0; m < sym.multiball; m++) {
        if (this.physics.balls.length < 3) {
          this.physics.spawnMultiballFromTop();
        }
      }

      // Restore kickbacks & extend Ball Save
      this.ballSaveTimer = Math.max(this.ballSaveTimer, 12.0);
      this.physics.kickbackReady.kb_left = true;
      this.physics.kickbackReady.kb_right = true;
      this.scene.setKickbackActive('kb_left', true);
      this.scene.setKickbackActive('kb_right', true);

      // Start or extend Fever Mode!
      this._startFeverMode(
        sym.fever,
        `${sym.icon} ${sym.name}!!`,
        `JACKPOT +${totalBonus.toLocaleString()}点!!`
      );
    } else if (this.slotIsReach) {
      // Friendly consolation Mini Bonus on 2-of-a-kind reach!
      this.sound.playCoinShower();
      this.el.slotStatus.textContent = '✨ 惜しい！ミニボーナス +8,000!';
      this.score += 8000;
      this.ballSaveTimer = Math.max(this.ballSaveTimer, 7.0);
      this._spawnFloatingText(0, 2.5, -2, '✨ リーチBONUS +8,000!', '#fde047');
    } else {
      this.sound.playSlotStop(2);
      this.el.slotStatus.textContent = 'もう一回ねらおう！';
    }
  }

  _triggerGameOver() {
    this.mode = 'gameover';
    this.sound.stopBGM();
    this.scene.setFeverMode(false);
    this.scene.setReachMode(false);
    this.el.btnChance.classList.add('hidden');

    const titleInfo = getTitleForScore(this.score);
    const ranking = loadRanking();
    const beatTop = ranking.length === 0 || this.score > ranking[0].score;

    this.el.goScore.textContent = this.score.toLocaleString();
    this.el.goRankBadge.textContent = titleInfo.rank;
    this.el.goTitleLabel.textContent = titleInfo.label;
    this.el.goCombo.textContent = `${this.maxCombo} HIT`;
    this.el.goJackpots.textContent = `${this.jackpots} 回`;
    this.el.goNewRecord.classList.toggle('hidden', !beatTop);

    this.el.nameInput.value = getLastPlayerName();
    this.el.btnSaveScore.disabled = false;
    this.el.btnSaveScore.textContent = '🏆 ランキングに登録する';
    this.el.savedNotice.classList.add('hidden');
    this.el.gameOverOverlay.classList.remove('hidden');
  }

  // ---- UI & Visual Feedback Helpers ----
  _showCutin(title, sub, theme = 'gold', duration = 1.6) {
    this.el.bannerTitle.textContent = title;
    this.el.bannerSub.textContent = sub;
    this.el.banner.className = `cutin-banner show theme-${theme}`;
    clearTimeout(this.bannerTimeout);
    this.bannerTimeout = setTimeout(() => {
      this.el.banner.classList.remove('show');
    }, Math.min(duration, 1.9) * 1000);
  }

  _triggerScreenFlash(kind = 'gold') {
    const el = this.el.flashOverlay;
    el.className = `flash-overlay flash-${kind}`;
    void el.offsetWidth; // restart CSS animation
    el.classList.add('active');
  }

  _spawnFloatingText(x, y, z, text, color = '#fef08a') {
    const pos = this.scene.projectToScreen(x, y, z);
    const div = document.createElement('div');
    div.className = 'floating-score';
    div.textContent = text;
    div.style.left = `${Math.max(40, Math.min(window.innerWidth - 40, pos.x))}px`;
    div.style.top = `${Math.max(70, Math.min(window.innerHeight - 90, pos.y))}px`;
    div.style.color = color;
    this.el.floatingLayer.appendChild(div);
    setTimeout(() => div.remove(), 900);
  }

  _updateSlotQueueUI() {
    let html = '';
    for (let i = 0; i < 5; i++) {
      html += `<span class="q-dot ${i < this.slotQueue ? 'on' : ''}"></span>`;
    }
    this.el.slotQueueDots.innerHTML = html;
  }

  _updateMotifDots() {
    this.el.dotNb.textContent = `🔢 ${this.nbLit.size}/5`;
    this.el.dotSobu.textContent = `🚃 ${this.sobuLit.size}/3`;
    this.el.dotSoup.textContent = `🌽 ${this.cornSoupHits % 3}/3`;
    this.el.dotPen.textContent = `✏️ ${this.pencilLit.size}/7`;
    this.el.dotHw.textContent = `🛣️ ${this.highwayLoops}周`;
  }

  _openRanking() {
    this._renderRankingList();
    this.el.rankingModal.classList.remove('hidden');
  }

  _renderRankingList(highlightId = null) {
    const list = loadRanking();
    this.el.rankingList.innerHTML = list
      .map((entry, idx) => {
        const rank = idx + 1;
        const medal = rank === 1 ? '🥇' : rank === 2 ? '🥈' : rank === 3 ? '🥉' : `${rank}`;
        const cls = [
          'rank-row',
          rank <= 3 ? `top-${rank}` : '',
          entry.id === highlightId ? 'highlight' : '',
        ].join(' ');
        return `
          <li class="${cls}">
            <span class="rank-pos">${medal}</span>
            <span class="rank-name">${this._escapeHtml(entry.name)}</span>
            <span class="rank-meta">${entry.maxCombo}コンボ / 🎰${entry.jackpots}</span>
            <span class="rank-score">${entry.score.toLocaleString()}</span>
          </li>
        `;
      })
      .join('');
  }

  _escapeHtml(str) {
    return str.replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
  }

  _updateHUD(force = false) {
    // Smooth arcade rolling score counter!
    if (this.displayScore < this.score) {
      const diff = this.score - this.displayScore;
      this.displayScore += Math.max(1, Math.ceil(diff * 0.24));
      if (this.displayScore > this.score) this.displayScore = this.score;
    } else if (force) {
      this.displayScore = this.score;
    }

    this.el.score.textContent = this.displayScore.toLocaleString();
    this.el.hiScore.textContent = this.highScore.toLocaleString();
    this.el.balls.textContent = '⚪'.repeat(Math.max(0, Math.min(5, this.ballsLeft)));

    const totalMult = this.multiplier * (this.feverTimer > 0 ? 3 : 1);
    this.el.mult.textContent = `×${totalMult}`;
    this.el.mult.classList.toggle('fever-mult', this.feverTimer > 0);

    // Combo badge
    if (this.combo >= 2) {
      this.el.comboBadge.classList.remove('hidden');
      this.el.comboNum.textContent = String(this.combo);
    } else {
      this.el.comboBadge.classList.add('hidden');
    }

    // Fever Gauge
    const pct = this.feverTimer > 0 ? Math.min(100, (this.feverTimer / 20) * 100) : this.feverGauge;
    this.el.feverFill.style.width = `${pct}%`;
    this.el.feverFill.classList.toggle('is-fever', this.feverTimer > 0);
    this.el.feverLabel.textContent =
      this.feverTimer > 0 ? `🔥 FEVER ${Math.ceil(this.feverTimer)}s (×3!!)` : `FEVER ${Math.floor(this.feverGauge)}%`;

    // Ball Save indicator
    if (this.ballSaveTimer > 0 && this.mode === 'playing') {
      this.el.ballSaveBadge.classList.remove('hidden');
      this.el.ballSaveBadge.textContent = `🛡️ BALL SAVE ${Math.ceil(this.ballSaveTimer)}s`;
    } else {
      this.el.ballSaveBadge.classList.add('hidden');
    }

    // Launch zone visibility when a ball sits in the plunger lane
    const readyLaunch = this.mode === 'playing' && this.physics.hasBallInPlunger();
    this.el.launchZone.classList.toggle('hidden', !readyLaunch);
  }

  _loop(now) {
    const dt = Math.min((now - this.lastTime) / 1000, 0.05);
    this.lastTime = now;

    if (this.mode === 'playing') {
      // Plunger pull animation while holding launch
      if (this.plungerCharging) {
        const heldMs = now - this.plungerChargeStart;
        const p = Math.min(1, heldMs / 900);
        this.physics.plungerPull = p;
        this.el.launchFill.style.width = `${Math.round(p * 100)}%`;
      }

      // Timers (don't burn Ball Save or Fever while ball is waiting in plunger!)
      const waitingInPlungerOnly = this.physics.balls.length > 0 && this.physics.balls.every((b) => b.inPlunger);
      if (this.comboTimer > 0) {
        this.comboTimer -= dt;
        if (this.comboTimer <= 0) this.combo = 0;
      }
      if (!waitingInPlungerOnly && this.ballSaveTimer > 0) {
        this.ballSaveTimer = Math.max(0, this.ballSaveTimer - dt);
      }
      if (this.nudgeCooldown > 0) {
        this.nudgeCooldown = Math.max(0, this.nudgeCooldown - dt);
      }
      if (!waitingInPlungerOnly && this.feverTimer > 0) {
        this.feverTimer = Math.max(0, this.feverTimer - dt);
        if (this.feverTimer <= 0) {
          this.feverGauge = 0;
          this.scene.setFeverMode(false);
          this.sound.setFever(false);
        }
      }

      // Center Pop-up Save Post rises during Ball Save, Fever, or 8+ Combo!
      this.physics.savePostUp = this.ballSaveTimer > 0 || this.feverTimer > 0 || this.combo >= 8;

      this.physics.step(dt);

      // Tick rainbow pencil spinner rapid-fire bonus!
      if (this.spinnerScoreTicks > 0) {
        this.spinnerTickTimer -= dt;
        if (this.spinnerTickTimer <= 0) {
          this.spinnerTickTimer = 0.085;
          this.spinnerScoreTicks--;
          this.sound.playSpinnerTick(14 - this.spinnerScoreTicks);
          const col = PENCIL_PALETTE[this.spinnerScoreTicks % PENCIL_PALETTE.length];
          this.scene.spawnBurst(PENCIL_SPINNER.x, 1.8, PENCIL_SPINNER.z, col, 4, 7);
          this._addScore(500, PENCIL_SPINNER.x + 1.0, PENCIL_SPINNER.z, '', col, 2);
        }
      }

      // Highway Expressway live speedometer popups while a ball zooms across the elevated road!
      this.physics.balls.forEach((b) => {
        if (b.onRamp) {
          const stage = this.highwaySpeedNotified.get(b) || 0;
          if (stage === 0 && b.rampT > 0.28) {
            this.highwaySpeedNotified.set(b, 1);
            this._spawnFloatingText(b.x, b.y + 1.4, b.z, '🏎️ 180 km/h!!', '#4ade80');
          } else if (stage === 1 && b.rampT > 0.62) {
            this.highwaySpeedNotified.set(b, 2);
            this._spawnFloatingText(b.x, b.y + 1.4, b.z, '🚀 300 km/h 音速ETC!!', '#fef08a');
          }
        } else if (this.highwaySpeedNotified.has(b)) {
          this.highwaySpeedNotified.delete(b);
        }
      });

      this._updateSlot(dt);
      this._updateHUD();
    }

    this.scene.syncBalls(this.physics.balls);
    this.scene.update(dt, this.physics.getStateForRender());
    requestAnimationFrame(this._loop);
  }
}

window.addEventListener('DOMContentLoaded', () => {
  window.kenchanGame = new KenchanPinballGame();
});
