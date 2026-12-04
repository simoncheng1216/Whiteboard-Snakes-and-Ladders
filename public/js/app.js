/* ==========================================================================
   線上協作白板蛇棋 — 純靜態同屏版前端主控邏輯 (app.js)
   Owned by: ui
   Zero backend / zero network requests — uses SyncClient.startLocal() exclusively.
   ========================================================================== */

(function () {
  'use strict';

  const Engine = window.SnakeGameEngine;
  if (!Engine) {
    console.error('[App] window.SnakeGameEngine 未載入！請確認腳本載入順序。');
    return;
  }

  const STORAGE_KEY_PLAYERS = 'snake_whiteboard_players_v1';
  const STORAGE_KEY_SFX = 'snake_whiteboard_sfx';

  const PLAYER_COLORS = Engine.PLAYER_COLORS || [
    { id: 'red', name: '活力紅', hex: '#E53935' },
    { id: 'blue', name: '海洋藍', hex: '#1E88E5' },
    { id: 'yellow', name: '向日黃', hex: '#F9A825' },
    { id: 'green', name: '森林綠', hex: '#2E7D32' },
    { id: 'purple', name: '夢幻紫', hex: '#8E24AA' },
    { id: 'orange', name: '陽光橙', hex: '#FB8C00' }
  ];

  const AVATARS = Engine.AVATARS || [
    { id: 'cat', emoji: '🐱', label: '小貓' },
    { id: 'dog', emoji: '🐶', label: '柴犬' },
    { id: 'fox', emoji: '🦊', label: '狐狸' },
    { id: 'panda', emoji: '🐼', label: '熊貓' },
    { id: 'rabbit', emoji: '🐰', label: '兔子' },
    { id: 'bear', emoji: '🐻', label: '小熊' },
    { id: 'frog', emoji: '🐸', label: '青蛙' },
    { id: 'unicorn', emoji: '🦄', label: '獨角獸' },
    { id: 'owl', emoji: '🦉', label: '貓頭鷹' },
    { id: 'penguin', emoji: '🐧', label: '企鵝' },
    { id: 'rocket', emoji: '🚀', label: '火箭' },
    { id: 'star', emoji: '⭐', label: '星星' }
  ];

  const CARDS = Engine.CARDS || [];

  const REWARD_CARDS = Engine.REWARD_CARDS || [
    { id: 'next_x2', title: '下回合擲骰數 ×2', icon: '✖️2', color: '#0288D1', timing: 'next_turn', description: '下一回合擲出的骰子點數將乘以 2 倍前進！' },
    { id: 'forward_5', title: '前進 5 格', icon: '🚀', color: '#2E7D32', timing: 'immediate', description: '立即向前衝刺 5 格！（超過第 60 格仍依規則倒退）' },
    { id: 'choose_dice', title: '下回合可選擇擲骰數字', icon: '🎯', color: '#7B1FA2', timing: 'next_turn', description: '下一回合可直接自選 1～6 任意骰子點數！' },
    { id: 'applause', title: '獲得掌聲鼓勵', icon: '👏', color: '#F57C00', timing: 'immediate', description: '全場熱烈掌聲鼓勵！你的表現太棒了！' },
    { id: 'next_x3', title: '下回合擲骰數 ×3', icon: '🔥×3', color: '#D81B60', timing: 'next_turn', description: '下一回合擲出的骰子點數將乘以 3 倍大步前進！' }
  ];

  const PENALTY_CARDS = Engine.PENALTY_CARDS || [
    { id: 'back_5', title: '後退五步', icon: '⏪', color: '#C62828', steps: 5, description: '哎呀！往後退 5 步，下次一定成功！' },
    { id: 'back_3', title: '後退三步', icon: '↩️', color: '#E65100', steps: 3, description: '小小失誤！往後退 3 步，繼續加油！' },
    { id: 'back_1', title: '後退一步', icon: '👣', color: '#F9A825', steps: 1, description: '差一點點！往後退 1 步，馬上追回來！' }
  ];

  /* ========================================================================
     Synthesized Web Audio Sound Engine (Zero external audio files)
     ======================================================================== */
  class SoundFX {
    constructor() {
      let saved = null;
      try {
        saved = localStorage.getItem(STORAGE_KEY_SFX);
      } catch (_) {}
      this.enabled = saved === null ? true : saved === 'true';
      this.ctx = null;
    }

    ensureContext() {
      if (!this.enabled) return null;
      if (!this.ctx) {
        const AudioCtx = window.AudioContext || window.webkitAudioContext;
        if (!AudioCtx) return null;
        this.ctx = new AudioCtx();
      }
      if (this.ctx.state === 'suspended') {
        this.ctx.resume().catch(() => {});
      }
      return this.ctx;
    }

    setEnabled(flag) {
      this.enabled = Boolean(flag);
      try {
        localStorage.setItem(STORAGE_KEY_SFX, String(this.enabled));
      } catch (_) {}
      if (this.enabled) this.click();
    }

    tone(freq, startOffset, duration, type, gainPeak, endFreq) {
      const ctx = this.ensureContext();
      if (!ctx) return;
      const now = ctx.currentTime + (startOffset || 0);
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = type || 'sine';
      osc.frequency.setValueAtTime(freq, now);
      if (endFreq && endFreq !== freq) {
        osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), now + duration);
      }
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.linearRampToValueAtTime(gainPeak || 0.12, now + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + duration + 0.02);
    }

    click() {
      this.tone(580, 0, 0.045, 'triangle', 0.06, 420);
    }

    skipTurn() {
      this.tone(520, 0, 0.06, 'sine', 0.07, 440);
      this.tone(660, 0.065, 0.08, 'triangle', 0.065, 620);
    }

    diceRoll() {
      const offsets = [0, 0.055, 0.11, 0.17, 0.24, 0.32, 0.41];
      offsets.forEach((t, i) => {
        const f = 260 + ((i * 97) % 240);
        this.tone(f, t, 0.04, 'square', 0.045, f * 0.65);
      });
    }

    stepHop(stepIndex) {
      const base = 420 + (stepIndex % 6) * 42;
      this.tone(base, 0, 0.065, 'triangle', 0.08, base * 1.18);
    }

    bounceBack() {
      this.tone(520, 0, 0.14, 'sine', 0.11, 240);
      this.tone(240, 0.14, 0.16, 'sine', 0.11, 390);
    }

    ladderClimb() {
      const notes = [523.25, 659.25, 783.99, 1046.5, 1318.5];
      notes.forEach((n, idx) => {
        this.tone(n, idx * 0.075, 0.18, 'triangle', 0.11);
      });
    }

    snakeSlide() {
      this.tone(760, 0, 0.48, 'sawtooth', 0.065, 185);
      this.tone(680, 0.05, 0.45, 'sine', 0.085, 155);
    }

    shieldBlock() {
      this.tone(880, 0, 0.22, 'sine', 0.11, 1320);
      this.tone(1320, 0.08, 0.3, 'triangle', 0.09);
    }

    cardFlip() {
      this.tone(440, 0, 0.09, 'sine', 0.07, 660);
      this.tone(660, 0.09, 0.2, 'triangle', 0.09, 880);
    }

    missionAlert() {
      this.tone(587.33, 0, 0.1, 'triangle', 0.09);
      this.tone(880, 0.1, 0.18, 'triangle', 0.1);
    }

    penaltyBack() {
      this.tone(440, 0, 0.12, 'triangle', 0.08, 330);
      this.tone(330, 0.12, 0.16, 'triangle', 0.08, 220);
    }

    applause() {
      const ctx = this.ensureContext();
      if (!ctx) return;
      // Cheerful rhythmic claps using short bandpass-filtered noise bursts + sparkle chimes
      const clapTimes = [0, 0.09, 0.18, 0.28, 0.36, 0.45, 0.54, 0.64, 0.74, 0.85, 0.96];
      const bufferSize = Math.floor(ctx.sampleRate * 0.055);
      const noiseBuffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
      const data = noiseBuffer.getChannelData(0);
      for (let i = 0; i < bufferSize; i += 1) {
        data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (bufferSize * 0.32));
      }
      clapTimes.forEach((offset, idx) => {
        const src = ctx.createBufferSource();
        src.buffer = noiseBuffer;
        const filter = ctx.createBiquadFilter();
        filter.type = 'bandpass';
        filter.frequency.value = 1100 + (idx % 3) * 320;
        filter.Q.value = 1.4;
        const gain = ctx.createGain();
        const start = ctx.currentTime + offset;
        gain.gain.setValueAtTime(0.16, start);
        gain.gain.exponentialRampToValueAtTime(0.001, start + 0.055);
        src.connect(filter);
        filter.connect(gain);
        gain.connect(ctx.destination);
        src.start(start);
      });
      // Sparkle chime overlay
      [523.25, 659.25, 783.99, 1046.5].forEach((n, idx) => {
        this.tone(n, 0.08 + idx * 0.09, 0.24, 'sine', 0.08);
      });
    }

    victory() {
      const fanfare = [
        { f: 523.25, t: 0.0, d: 0.15 },
        { f: 659.25, t: 0.13, d: 0.15 },
        { f: 783.99, t: 0.26, d: 0.15 },
        { f: 1046.5, t: 0.40, d: 0.45 },
        { f: 783.99, t: 0.56, d: 0.16 },
        { f: 1046.5, t: 0.72, d: 0.60 }
      ];
      fanfare.forEach((n) => this.tone(n.f, n.t, n.d, 'triangle', 0.12));
    }
  }

  /* ========================================================================
     Helpers & LocalStorage Player Persistence
     ======================================================================== */
  function escapeHtml(str) {
    return String(str == null ? '' : str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function resolveAvatarEmoji(avatar) {
    if (!avatar) return '🐱';
    if (typeof avatar === 'object' && avatar.emoji) return avatar.emoji;
    const found = AVATARS.find((a) => a.id === avatar || a.emoji === avatar);
    return found ? found.emoji : String(avatar);
  }

  function resolveColorHex(color) {
    if (!color) return '#1E88E5';
    const found = PLAYER_COLORS.find((c) => c.id === color || c.hex.toLowerCase() === String(color).toLowerCase());
    return found ? found.hex : String(color);
  }

  function genId(prefix) {
    return (prefix || 'p') + '_' + Math.random().toString(36).slice(2, 9);
  }

  function formatTime(ts) {
    const d = ts ? new Date(ts) : new Date();
    if (Number.isNaN(d.getTime())) return '';
    const hh = String(d.getHours()).padStart(2, '0');
    const mm = String(d.getMinutes()).padStart(2, '0');
    const ss = String(d.getSeconds()).padStart(2, '0');
    return `${hh}:${mm}:${ss}`;
  }

  function hexToRgba(hex, alpha) {
    const clean = resolveColorHex(hex).replace('#', '');
    if (clean.length !== 6) return `rgba(37, 99, 235, ${alpha})`;
    const r = parseInt(clean.slice(0, 2), 16);
    const g = parseInt(clean.slice(2, 4), 16);
    const b = parseInt(clean.slice(4, 6), 16);
    return `rgba(${r}, ${g}, ${b}, ${alpha})`;
  }

  function createDefaultLocalDrafts() {
    return [
      { id: 'p1', name: '小貓咪', avatar: AVATARS[0].emoji, color: PLAYER_COLORS[0].hex },
      { id: 'p2', name: '柴犬君', avatar: AVATARS[1].emoji, color: PLAYER_COLORS[1].hex },
      { id: 'p3', name: '小狐狸', avatar: AVATARS[2].emoji, color: PLAYER_COLORS[2].hex },
      { id: 'p4', name: '胖熊貓', avatar: AVATARS[3].emoji, color: PLAYER_COLORS[3].hex }
    ];
  }

  function loadSavedDrafts() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY_PLAYERS);
      if (!raw) return createDefaultLocalDrafts();
      const parsed = JSON.parse(raw);
      if (!Array.isArray(parsed) || parsed.length < 2) {
        return createDefaultLocalDrafts();
      }
      return parsed.slice(0, 6).map((p, idx) => ({
        id: (p && typeof p.id === 'string' && p.id.trim()) ? p.id.trim() : `p${idx + 1}`,
        name: (p && typeof p.name === 'string') ? p.name.slice(0, 12) : `玩家 ${idx + 1}`,
        avatar: resolveAvatarEmoji(p && p.avatar),
        color: resolveColorHex(p && p.color)
      }));
    } catch (_) {
      return createDefaultLocalDrafts();
    }
  }

  function saveDraftsToStorage(drafts) {
    try {
      const payload = (Array.isArray(drafts) ? drafts : []).slice(0, 6).map((p, idx) => ({
        id: p.id || `p${idx + 1}`,
        name: typeof p.name === 'string' ? p.name.slice(0, 12) : `玩家 ${idx + 1}`,
        avatar: resolveAvatarEmoji(p.avatar),
        color: resolveColorHex(p.color)
      }));
      localStorage.setItem(STORAGE_KEY_PLAYERS, JSON.stringify(payload));
    } catch (_) {
      // Ignore storage quota or private-mode errors
    }
  }

  /* ========================================================================
     DOM References
     ======================================================================== */
  const dom = {
    // Top bar
    btnRules: document.getElementById('btn-rules'),
    btnSound: document.getElementById('btn-sound'),
    btnLobby: document.getElementById('btn-lobby'),
    btnReset: document.getElementById('btn-reset'),

    // Board & Sidebar
    boardStage: document.getElementById('board-stage'),
    turnBanner: document.getElementById('turn-banner'),
    turnAvatar: document.getElementById('turn-avatar'),
    turnTileBadge: document.getElementById('turn-tile-badge'),
    turnColorDot: document.getElementById('turn-color-dot'),
    turnPlayerName: document.getElementById('turn-player-name'),
    buffBanner: document.getElementById('buff-banner'),
    chooseDicePanel: document.getElementById('choose-dice-panel'),
    diceBtn: document.getElementById('dice-btn'),
    diceFace: document.getElementById('dice-face'),
    turnGuidance: document.getElementById('turn-guidance'),
    bounceCallout: document.getElementById('bounce-callout'),
    btnRollDice: document.getElementById('btn-roll-dice'),
    btnSkipTurn: document.getElementById('btn-skip-turn'),
    btnAutoMove: document.getElementById('btn-auto-move'),
    rosterCount: document.getElementById('roster-count'),
    rosterList: document.getElementById('roster-list'),
    btnQuickCustomize: document.getElementById('btn-quick-customize'),
    activityLog: document.getElementById('activity-log'),

    // Lobby modal (pure local setup)
    modalLobby: document.getElementById('modal-lobby'),
    btnCloseLobby: document.getElementById('btn-close-lobby'),
    btnResetDefaults: document.getElementById('btn-reset-defaults'),
    btnAddLocalPlayer: document.getElementById('btn-add-local-player'),
    localPlayersEditor: document.getElementById('local-players-editor'),
    avatarPopover: document.getElementById('avatar-popover'),
    lobbyCountHint: document.getElementById('lobby-count-hint'),
    btnLobbyResumeLocal: document.getElementById('btn-lobby-resume-local'),
    btnStartLocal: document.getElementById('btn-start-local'),

    // Action Card modal
    modalCard: document.getElementById('modal-card'),
    cardFlipInner: document.getElementById('card-flip-inner'),
    cardModalHeader: document.getElementById('card-modal-header'),
    cardDrawerAvatar: document.getElementById('card-drawer-avatar'),
    cardDrawerName: document.getElementById('card-drawer-name'),
    cardModalIcon: document.getElementById('card-modal-icon'),
    cardModalTitle: document.getElementById('card-modal-title'),
    cardModalDesc: document.getElementById('card-modal-desc'),
    cardInteractiveArea: document.getElementById('card-interactive-area'),

    // Mission modal (🎯 小任務)
    modalMission: document.getElementById('modal-mission'),
    missionStagePending: document.getElementById('mission-stage-pending'),
    missionPlayerAvatar: document.getElementById('mission-player-avatar'),
    missionPlayerName: document.getElementById('mission-player-name'),
    btnMissionSuccess: document.getElementById('btn-mission-success'),
    btnMissionFail: document.getElementById('btn-mission-fail'),
    missionStageCard: document.getElementById('mission-stage-card'),
    missionCardFlipInner: document.getElementById('mission-card-flip-inner'),
    missionCardHeader: document.getElementById('mission-card-header'),
    missionOutcomePill: document.getElementById('mission-outcome-pill'),
    missionTimingTag: document.getElementById('mission-timing-tag'),
    missionCardIcon: document.getElementById('mission-card-icon'),
    missionCardTitle: document.getElementById('mission-card-title'),
    missionCardDesc: document.getElementById('mission-card-desc'),
    btnApplyMissionCard: document.getElementById('btn-apply-mission-card'),

    // Snake Shield modal
    modalSnakeShield: document.getElementById('modal-snake-shield'),
    snakeShieldDesc: document.getElementById('snake-shield-desc'),
    btnUseAmulet: document.getElementById('btn-use-amulet'),
    btnSkipAmulet: document.getElementById('btn-skip-amulet'),

    // Victory modal
    modalVictory: document.getElementById('modal-victory'),
    confettiLayer: document.getElementById('confetti-layer'),
    victoryWinnerBadge: document.getElementById('victory-winner-badge'),
    victoryTitle: document.getElementById('victory-title'),
    victorySubtitle: document.getElementById('victory-subtitle'),
    victoryLeaderboard: document.getElementById('victory-leaderboard'),
    btnPlayAgain: document.getElementById('btn-play-again'),
    btnVictoryLobby: document.getElementById('btn-victory-lobby'),

    // Rules modal
    modalRules: document.getElementById('modal-rules'),
    btnCloseRules: document.getElementById('btn-close-rules'),
    btnRulesOk: document.getElementById('btn-rules-ok'),
    rulesCardsGrid: document.getElementById('rules-cards-grid'),
    rulesRewardCardsGrid: document.getElementById('rules-reward-cards-grid'),
    rulesPenaltyCardsGrid: document.getElementById('rules-penalty-cards-grid'),

    // Toast
    toastContainer: document.getElementById('toast-container')
  };

  /* ========================================================================
     Application Runtime State
     ======================================================================== */
  const sfx = new SoundFX();

  const appState = {
    gameState: null,
    localDrafts: loadSavedDrafts(),
    activePopoverDraftIdx: null,
    isRollingAnim: false,
    isMovingAnim: false,
    shownCardKey: null,
    shownMissionKey: null,
    selectedCardTargetId: null,
    qaTimerInterval: null,
    qaSecondsLeft: 30,
    lastProcessedEventSig: null,
    lastVictoryShownKey: null
  };

  let sync = null;
  let board = null;

  /* ========================================================================
     Toast Feedback
     ======================================================================== */
  function showToast(message, variant) {
    const el = document.createElement('div');
    el.className = 'toast' + (variant ? ' toast-' + variant : '');
    el.textContent = message;
    dom.toastContainer.appendChild(el);
    setTimeout(() => {
      el.style.opacity = '0';
      el.style.transition = 'opacity 0.25s ease';
      setTimeout(() => el.remove(), 260);
    }, 2400);
  }

  /* ========================================================================
     Dice Face & Tumble Animation
     ======================================================================== */
  function setDiceFace(val) {
    const num = Math.min(6, Math.max(1, Number(val) || 1));
    dom.diceFace.className = `dice-face face-${num}`;
    dom.diceFace.dataset.value = String(num);
  }

  function playDiceTumbleAnimation(finalRoll) {
    if (appState.isRollingAnim) return Promise.resolve();
    appState.isRollingAnim = true;
    dom.diceBtn.classList.add('is-rolling');
    sfx.diceRoll();

    return new Promise((resolve) => {
      let ticks = 0;
      const timer = setInterval(() => {
        ticks += 1;
        setDiceFace(((ticks * 2 + Math.floor(Math.random() * 6)) % 6) + 1);
        if (ticks >= 8) {
          clearInterval(timer);
          setDiceFace(finalRoll || 1);
          dom.diceBtn.classList.remove('is-rolling');
          appState.isRollingAnim = false;
          resolve();
        }
      }, 55);
    });
  }

  /* ========================================================================
     Main State Handler (Local SyncClient)
     ======================================================================== */
  function handleIncomingState(newState) {
    if (!newState) return;
    const prevState = appState.gameState;
    appState.gameState = newState;

    handleStateEventsAndSFX(prevState, newState);

    if (board) {
      board.render(newState);
    }

    renderLobbyCloseButtons(newState);
    renderTurnAndDice(newState);
    renderRoster(newState);
    renderActivityLog(newState);

    syncActionCardModal(newState);
    syncMissionModal(newState);
    syncSnakeShieldModal(newState);
    syncVictoryModal(newState);
  }

  function spawnApplauseBurst() {
    const layer = document.createElement('div');
    layer.className = 'applause-burst';
    const emojis = ['👏', '🎉', '✨', '🌟', '👏', '🥳'];
    for (let i = 0; i < 18; i += 1) {
      const span = document.createElement('span');
      span.className = 'applause-emoji';
      span.textContent = emojis[i % emojis.length];
      span.style.left = `${6 + Math.random() * 88}%`;
      span.style.animationDelay = `${Math.random() * 0.45}s`;
      span.style.animationDuration = `${1.1 + Math.random() * 0.7}s`;
      layer.appendChild(span);
    }
    document.body.appendChild(layer);
    setTimeout(() => layer.remove(), 2200);
  }

  function handleStateEventsAndSFX(prevState, nextState) {
    const ev = nextState.lastEvent;
    const logLen = Array.isArray(nextState.logs) ? nextState.logs.length : 0;
    const sig = ev ? JSON.stringify(ev) + '|' + logLen : 'logs:' + logLen;
    if (sig === appState.lastProcessedEventSig) return;
    appState.lastProcessedEventSig = sig;

    if (!prevState) return;

    const evType = ev && ev.type ? String(ev.type).toLowerCase() : '';

    if (nextState.phase === 'finished' && prevState.phase !== 'finished') {
      sfx.victory();
      return;
    }

    if (evType === 'applause') {
      sfx.applause();
      spawnApplauseBurst();
      showToast('👏 全場掌聲鼓勵！表現太棒了！', 'applause');
      return;
    }

    if (evType === 'turn_skipped') {
      sfx.skipTurn();
      const skippedName =
        (ev && ev.playerName) ||
        ((nextState.players || []).find((p) => p.id === (ev && ev.playerId)) || {}).name ||
        '玩家';
      showToast(`⏭️ 已跳過 ${skippedName} 的本回合！`);
      return;
    }

    if (evType === 'mission_move' && ev) {
      if (ev.direction === 'backward') {
        sfx.penaltyBack();
      } else {
        sfx.ladderClimb();
      }
      if (
        !appState.isMovingAnim &&
        board &&
        typeof board.animatePath === 'function' &&
        Array.isArray(ev.path) &&
        ev.path.length > 0
      ) {
        let extraJump = null;
        if (ev.ladder && ev.ladder.to) {
          extraJump = { type: 'ladder', from: ev.ladder.from, to: ev.ladder.to };
        } else if (ev.snake && ev.snake.to && nextState.turnStage !== 'resolving_snake_shield') {
          extraJump = { type: 'snake', from: ev.snake.from, to: ev.snake.to };
        }
        board.animatePath(ev.playerId, ev.path, extraJump);
      }
      return;
    }

    if (evType.includes('roll') && nextState.lastDice) {
      if (!appState.isRollingAnim) {
        playDiceTumbleAnimation(nextState.lastDice);
      }
      if (nextState.pendingMove && nextState.pendingMove.bounced) {
        setTimeout(() => sfx.bounceBack(), 420);
      }
      return;
    }

    if (evType.includes('ladder') || evType.includes('climb')) {
      sfx.ladderClimb();
      return;
    }

    if (evType.includes('shield') || evType.includes('amulet_used') || evType.includes('block')) {
      sfx.shieldBlock();
      return;
    }

    if (evType.includes('snake') || evType.includes('slide')) {
      sfx.snakeSlide();
      return;
    }

    if (nextState.turnStage === 'resolving_mission') {
      const prevStatus = prevState.activeMission && prevState.activeMission.status;
      const nextStatus = nextState.activeMission && nextState.activeMission.status;
      if (prevState.turnStage !== 'resolving_mission') {
        sfx.missionAlert();
      } else if (prevStatus === 'pending' && (nextStatus === 'reward_drawn' || nextStatus === 'penalty_drawn')) {
        sfx.cardFlip();
      }
      return;
    }

    if (nextState.turnStage === 'resolving_card' && prevState.turnStage !== 'resolving_card') {
      sfx.cardFlip();
      return;
    }

    if (nextState.turnStage === 'resolving_snake_shield' && prevState.turnStage !== 'resolving_snake_shield') {
      sfx.shieldBlock();
    }
  }

  /* ========================================================================
     Render: Header & Controls
     ======================================================================== */
  function renderLobbyCloseButtons(state) {
    const canCloseLobby = state && state.phase !== 'lobby' && state.players && state.players.length >= 2;
    dom.btnCloseLobby.classList.toggle('hidden', !canCloseLobby);
    dom.btnLobbyResumeLocal.classList.toggle('hidden', !canCloseLobby);
  }

  function renderSoundButton() {
    dom.btnSound.textContent = sfx.enabled ? '🔊 音效' : '🔇 靜音';
    dom.btnSound.setAttribute('aria-pressed', String(sfx.enabled));
  }

  /* ========================================================================
     Render: Turn Banner & Interactive Dice Panel
     ======================================================================== */
  function renderTurnAndDice(state) {
    const players = state.players || [];
    const currentPlayer = players[state.currentTurnIndex] || players[0] || null;

    if (!currentPlayer) {
      dom.turnAvatar.textContent = '🎲';
      dom.turnAvatar.style.borderColor = '#cbd5e1';
      dom.turnAvatar.style.background = '#ffffff';
      dom.turnBanner.style.background = '#f1f5f9';
      dom.turnBanner.style.borderColor = '#e2e8f0';
      dom.turnPlayerName.textContent = '尚未建立玩家';
      dom.turnColorDot.style.background = '#94a3b8';
      dom.turnTileBadge.textContent = '第 1 格';
      dom.turnGuidance.textContent = '請先設定 2～6 位小朋友即可開局！';
      dom.bounceCallout.classList.add('hidden');
      dom.buffBanner.classList.add('hidden');
      dom.chooseDicePanel.classList.add('hidden');
      dom.btnRollDice.classList.remove('hidden');
      dom.btnRollDice.disabled = true;
      dom.btnSkipTurn.classList.add('hidden');
      dom.btnSkipTurn.disabled = true;
      dom.btnAutoMove.classList.add('hidden');
      dom.diceBtn.disabled = true;
      dom.diceBtn.classList.remove('can-roll');
      return;
    }

    const colorHex = resolveColorHex(currentPlayer.color);
    dom.turnAvatar.textContent = resolveAvatarEmoji(currentPlayer.avatar);
    dom.turnAvatar.style.borderColor = colorHex;
    dom.turnAvatar.style.background = hexToRgba(colorHex, 0.14);
    dom.turnBanner.style.background = hexToRgba(colorHex, 0.09);
    dom.turnBanner.style.borderColor = hexToRgba(colorHex, 0.45);
    dom.turnColorDot.style.background = colorHex;
    dom.turnPlayerName.textContent = currentPlayer.name;
    dom.turnTileBadge.textContent = `第 ${currentPlayer.position} 格`;

    if (state.lastDice && !appState.isRollingAnim) {
      setDiceFace(state.lastDice);
    }

    const isPlaying = state.phase === 'playing';
    const stage = state.turnStage;
    const pm = state.pendingMove;

    dom.bounceCallout.classList.add('hidden');
    dom.bounceCallout.textContent = '';
    dom.buffBanner.classList.add('hidden');
    dom.buffBanner.className = 'buff-banner hidden';
    dom.chooseDicePanel.classList.add('hidden');
    dom.btnSkipTurn.classList.add('hidden');
    dom.btnSkipTurn.disabled = true;

    if (state.phase === 'finished') {
      const winner = players.find((p) => p.id === state.winnerId) || currentPlayer;
      dom.turnGuidance.textContent = `🏆 ${winner.name} 已率先抵達第 60 格獲勝！`;
      dom.btnRollDice.classList.add('hidden');
      dom.btnAutoMove.classList.add('hidden');
      dom.diceBtn.disabled = true;
      dom.diceBtn.classList.remove('can-roll');
      return;
    }

    if (!isPlaying) {
      dom.turnGuidance.textContent = '請在設定視窗點擊「🚀 開始蛇棋遊戲」';
      dom.btnRollDice.classList.remove('hidden');
      dom.btnRollDice.disabled = true;
      dom.btnSkipTurn.classList.add('hidden');
      dom.btnSkipTurn.disabled = true;
      dom.btnAutoMove.classList.add('hidden');
      dom.diceBtn.disabled = true;
      dom.diceBtn.classList.remove('can-roll');
      return;
    }

    if (stage === 'waiting_roll') {
      const mult = Number(currentPlayer.diceMultiplier) || 1;
      const canChoose = Boolean(currentPlayer.canChooseDice);
      const locked = appState.isRollingAnim || appState.isMovingAnim;

      if (mult > 1) {
        dom.buffBanner.textContent =
          mult >= 3
            ? `🔥 獎勵加成：本回合點數 ×${mult}！`
            : `✨ 獎勵加成：本回合點數 ×${mult}！`;
        dom.buffBanner.classList.remove('hidden');
        if (mult === 2) dom.buffBanner.classList.add('buff-x2');
      }

      if (canChoose) {
        dom.chooseDicePanel.classList.remove('hidden');
        dom.chooseDicePanel.querySelectorAll('.choose-dice-btn').forEach((btn) => {
          btn.disabled = locked;
        });
        dom.turnGuidance.textContent = `🎯 ${currentPlayer.name} 可直接選擇 1～6 點（或點骰子隨機擲）`;
      } else {
        dom.turnGuidance.textContent = `輪到 ${currentPlayer.name} 擲骰子！點擊左側骰子或下方按鈕`;
      }

      dom.btnRollDice.classList.remove('hidden');
      dom.btnRollDice.disabled = locked;
      dom.btnSkipTurn.classList.remove('hidden');
      dom.btnSkipTurn.disabled = locked;
      dom.btnAutoMove.classList.add('hidden');
      dom.diceBtn.disabled = locked;
      dom.diceBtn.classList.add('can-roll');
    } else if (stage === 'waiting_move' && pm) {
      const mult = Number(pm.multiplier) || 1;
      const effSteps = pm.effectiveSteps || pm.roll * mult;
      if (mult > 1) {
        dom.turnGuidance.textContent = `擲出 ${pm.roll} 點 × ${mult} ＝ 前進 ${effSteps} 格！請拖曳棋子至第 ${pm.landingTile} 格`;
      } else if (pm.usedChooseDice) {
        dom.turnGuidance.textContent = `🎯 自選 ${pm.roll} 點！請拖曳棋子至第 ${pm.landingTile} 格（或點目標格）`;
      } else {
        dom.turnGuidance.textContent = `擲出 ${pm.roll} 點！請拖曳棋子到第 ${pm.landingTile} 格（或點目標格）`;
      }
      if (pm.bounced) {
        const overflow = pm.overflow || Math.max(1, (pm.from + effSteps) - 60);
        dom.bounceCallout.textContent = `⚡ 超過終點 60！多出 ${overflow} 步往回倒退至第 ${pm.landingTile} 格！`;
        dom.bounceCallout.classList.remove('hidden');
      }
      dom.btnRollDice.classList.add('hidden');
      dom.btnAutoMove.classList.remove('hidden');
      dom.btnAutoMove.disabled = appState.isMovingAnim;
      dom.diceBtn.disabled = true;
      dom.diceBtn.classList.remove('can-roll');
    } else if (stage === 'resolving_mission') {
      dom.turnGuidance.textContent = `🎯 ${currentPlayer.name} 正在進行小任務挑戰…`;
      dom.btnRollDice.classList.add('hidden');
      dom.btnAutoMove.classList.add('hidden');
      dom.diceBtn.disabled = true;
      dom.diceBtn.classList.remove('can-roll');
    } else if (stage === 'resolving_card') {
      dom.turnGuidance.textContent = `🃏 ${currentPlayer.name} 正在結算功能格任務卡…`;
      dom.btnRollDice.classList.add('hidden');
      dom.btnAutoMove.classList.add('hidden');
      dom.diceBtn.disabled = true;
      dom.diceBtn.classList.remove('can-roll');
    } else if (stage === 'resolving_snake_shield') {
      dom.turnGuidance.textContent = `🛡️ ${currentPlayer.name} 正在決定是否使用護身符抵銷蛇！`;
      dom.btnRollDice.classList.add('hidden');
      dom.btnAutoMove.classList.add('hidden');
      dom.diceBtn.disabled = true;
      dom.diceBtn.classList.remove('can-roll');
    }
  }

  /* ========================================================================
     Render: 6-Player Roster Cards
     ======================================================================== */
  function renderRoster(state) {
    const players = state.players || [];
    dom.rosterCount.textContent = `${players.length}/6`;

    if (players.length === 0) {
      dom.rosterList.innerHTML = '<div class="log-empty">尚未加入玩家，請點擊「設定玩家」</div>';
      return;
    }

    const html = players
      .map((p, idx) => {
        const isTurn = state.phase === 'playing' && idx === state.currentTurnIndex;
        const isWinner = state.phase === 'finished' && state.winnerId === p.id;
        const colorHex = resolveColorHex(p.color);
        const avatarEmoji = resolveAvatarEmoji(p.avatar);

        const stickers = [];
        if (p.amulets > 0) {
          stickers.push(`<span class="status-sticker sticker-amulet" title="下次踩到蛇可抵銷">🛡️ ×${p.amulets} 護身符</span>`);
        }
        if (p.frozen) {
          stickers.push('<span class="status-sticker sticker-frozen" title="下回合暫停一次">❄️ 凍結</span>');
        }
        if (p.hitchhikeTargetId) {
          const target = players.find((other) => other.id === p.hitchhikeTargetId);
          const targetName = target ? target.name : '隊友';
          stickers.push(`<span class="status-sticker sticker-hitch" title="跟隨目標下次前進">🚗 順風車→${escapeHtml(targetName)}</span>`);
        }
        if (Number(p.diceMultiplier) === 2) {
          stickers.push('<span class="status-sticker sticker-mult2" title="下回合擲骰點數 ×2">✖️2 下回合×2</span>');
        } else if (Number(p.diceMultiplier) >= 3) {
          stickers.push(`<span class="status-sticker sticker-mult3" title="下回合擲骰點數 ×${p.diceMultiplier}">🔥×${p.diceMultiplier} 下回合×${p.diceMultiplier}</span>`);
        }
        if (p.canChooseDice) {
          stickers.push('<span class="status-sticker sticker-choose" title="下回合可自選 1～6 骰數">🎯 自選骰數</span>');
        }

        const rowClasses = ['roster-card'];
        if (isTurn) rowClasses.push('is-turn');
        if (isWinner) rowClasses.push('is-winner');

        return `
          <div class="${rowClasses.join(' ')}" role="listitem">
            <span class="roster-turn-arrow" aria-hidden="true">${isWinner ? '🏆' : isTurn ? '▶' : ''}</span>
            <div class="roster-avatar" style="background:${colorHex};">${escapeHtml(avatarEmoji)}</div>
            <div class="roster-info">
              <div class="roster-name-line">
                <span class="roster-name">${escapeHtml(p.name)}</span>
              </div>
              ${stickers.length ? `<div class="roster-stickers">${stickers.join('')}</div>` : ''}
            </div>
            <span class="roster-pos">#${p.position} / 60</span>
          </div>
        `;
      })
      .join('');

    dom.rosterList.innerHTML = html;
  }

  /* ========================================================================
     Render: Live Activity Log
     ======================================================================== */
  function renderActivityLog(state) {
    const logs = Array.isArray(state.logs) ? state.logs : [];
    if (logs.length === 0) {
      dom.activityLog.innerHTML = '<div class="log-empty">擲出第一顆骰子開始紀錄冒險歷程！</div>';
      return;
    }

    const recent = logs.slice(-40).reverse();
    dom.activityLog.innerHTML = recent
      .map((entry) => {
        const text = typeof entry === 'string' ? entry : (entry.text || entry.message || '');
        let timeStr = '';
        if (typeof entry === 'object' && entry) {
          if (typeof entry.time === 'string' && entry.time.includes(':')) {
            timeStr = entry.time;
          } else if (entry.timestamp || entry.ts || entry.at) {
            timeStr = formatTime(entry.timestamp || entry.ts || entry.at);
          }
        }
        let cls = 'log-item';
        if (text.includes('獲勝') || text.includes('奪冠') || text.includes('🏆')) cls += ' log-win';
        else if (text.includes('護身符') && (text.includes('抵銷') || text.includes('擋下') || text.includes('🛡️'))) cls += ' log-shield';
        else if (text.includes('梯子') || text.includes('爬上') || text.includes('🪜')) cls += ' log-ladder';
        else if (text.includes('蛇') || text.includes('滑落') || text.includes('滑回') || text.includes('🐍')) cls += ' log-snake';
        else if (text.includes('小任務') || text.includes('獎勵卡') || text.includes('未能成功') || text.includes('掌聲') || text.includes('🎯')) cls += ' log-mission';
        else if (text.includes('抽到') || text.includes('任務卡') || text.includes('🃏') || text.includes('交換')) cls += ' log-card';

        return `
          <div class="${cls}">
            ${timeStr ? `<span class="log-time">${escapeHtml(timeStr)}</span>` : ''}
            <span>${escapeHtml(text)}</span>
          </div>
        `;
      })
      .join('');
  }

  /* ========================================================================
     Gameplay Actions: Roll Dice, Auto/Click Move, Token Drag/Drop
     ======================================================================== */
  async function handleRollDice(chosenRoll) {
    const state = appState.gameState;
    if (!state || state.phase !== 'playing' || state.turnStage !== 'waiting_roll') return;
    if (appState.isRollingAnim || appState.isMovingAnim) return;

    const currentPlayer = state.players[state.currentTurnIndex];
    if (!currentPlayer) return;

    dom.btnRollDice.disabled = true;
    dom.btnSkipTurn.disabled = true;
    dom.diceBtn.disabled = true;
    dom.chooseDicePanel.querySelectorAll('.choose-dice-btn').forEach((b) => {
      b.disabled = true;
    });

    const isChosen = typeof chosenRoll === 'number' && chosenRoll >= 1 && chosenRoll <= 6;
    const action = {
      type: 'ROLL_DICE',
      playerId: currentPlayer.id
    };
    if (isChosen) {
      action.chosenRoll = chosenRoll;
    }

    try {
      const resultState = await sync.dispatch(action);
      const rollVal = (resultState && resultState.lastDice) || (appState.gameState && appState.gameState.lastDice) || 1;
      await playDiceTumbleAnimation(rollVal);
      if (appState.gameState) {
        renderTurnAndDice(appState.gameState);
      }
    } catch (err) {
      showToast('擲骰失敗：' + (err.message || err), 'error');
      if (appState.gameState) renderTurnAndDice(appState.gameState);
    }
  }

  async function handleSkipTurn() {
    const state = appState.gameState;
    if (!state || state.phase !== 'playing' || state.turnStage !== 'waiting_roll') return;
    if (appState.isRollingAnim || appState.isMovingAnim) return;

    const currentPlayer = state.players[state.currentTurnIndex];
    if (!currentPlayer) return;

    dom.btnRollDice.disabled = true;
    dom.btnSkipTurn.disabled = true;
    dom.diceBtn.disabled = true;
    dom.chooseDicePanel.querySelectorAll('.choose-dice-btn').forEach((b) => {
      b.disabled = true;
    });

    try {
      await sync.dispatch({
        type: 'SKIP_TURN',
        playerId: currentPlayer.id
      });
    } catch (err) {
      showToast('跳過回合失敗：' + (err.message || err), 'error');
      if (appState.gameState) renderTurnAndDice(appState.gameState);
    }
  }

  async function handleAnimatedCompleteMove() {
    const state = appState.gameState;
    if (!state || state.phase !== 'playing' || state.turnStage !== 'waiting_move' || !state.pendingMove) return;
    if (appState.isMovingAnim) return;

    const pm = state.pendingMove;
    appState.isMovingAnim = true;
    dom.btnAutoMove.disabled = true;

    try {
      if (board && typeof board.animatePath === 'function' && Array.isArray(pm.path) && pm.path.length > 0) {
        const movingPlayer = (state.players || []).find((p) => p.id === pm.playerId);
        const ladder = (Engine.LADDERS || []).find((l) => l.from === pm.landingTile);
        const snake = (Engine.SNAKES || []).find((s) => s.from === pm.landingTile);
        let extraJump = null;
        if (ladder) {
          extraJump = { type: 'ladder', from: ladder.from, to: ladder.to };
        } else if (snake && (!movingPlayer || movingPlayer.amulets <= 0)) {
          extraJump = { type: 'snake', from: snake.from, to: snake.to };
        }

        const hopTimers = [];
        pm.path.forEach((_, idx) => {
          hopTimers.push(setTimeout(() => sfx.stepHop(idx), idx * 160));
        });
        if (extraJump) {
          hopTimers.push(
            setTimeout(
              () => (extraJump.type === 'ladder' ? sfx.ladderClimb() : sfx.snakeSlide()),
              pm.path.length * 160 + 90
            )
          );
        }
        await board.animatePath(pm.playerId, pm.path, extraJump);
        hopTimers.forEach(clearTimeout);
      }
      await sync.dispatch({
        type: 'COMPLETE_MOVE',
        playerId: pm.playerId
      });
    } catch (err) {
      showToast('移動失敗：' + (err.message || err), 'error');
    } finally {
      appState.isMovingAnim = false;
      if (appState.gameState) renderTurnAndDice(appState.gameState);
    }
  }

  async function handleBoardTokenDrop(playerId, toTile) {
    const state = appState.gameState;
    if (!state || state.phase === 'finished') return;

    sfx.stepHop(2);
    try {
      await sync.dispatch({
        type: 'MANUAL_DRAG_TOKEN',
        playerId,
        toTile
      });
    } catch (err) {
      showToast('無法移動棋子：' + (err.message || err), 'error');
      if (board && appState.gameState) board.render(appState.gameState);
    }
  }

  function handleBoardTokenDragMove(payload) {
    if (sync && typeof sync.broadcastDrag === 'function') {
      sync.broadcastDrag(payload);
    }
  }

  function handleBoardTargetTileClick(tile) {
    const state = appState.gameState;
    if (
      state &&
      state.phase === 'playing' &&
      state.turnStage === 'waiting_move' &&
      state.pendingMove &&
      state.pendingMove.landingTile === tile
    ) {
      handleAnimatedCompleteMove();
    }
  }

  /* ========================================================================
     Interactive 7-Card Action Modal (3D Flip)
     ======================================================================== */
  function clearQaTimer() {
    if (appState.qaTimerInterval) {
      clearInterval(appState.qaTimerInterval);
      appState.qaTimerInterval = null;
    }
  }

  function syncActionCardModal(state) {
    if (state.phase !== 'playing' || state.turnStage !== 'resolving_card' || !state.activeCard) {
      if (!dom.modalCard.classList.contains('hidden')) {
        dom.modalCard.classList.add('hidden');
        dom.cardFlipInner.classList.remove('is-revealed');
        clearQaTimer();
        appState.shownCardKey = null;
        appState.selectedCardTargetId = null;
      }
      return;
    }

    const active = state.activeCard;
    const cardObj = active.card || CARDS.find((c) => c.id === active.cardId) || {
      id: active.cardId || 'unknown',
      title: '神秘任務卡',
      icon: '🃏',
      color: '#0288D1',
      description: '完成指定任務後繼續遊戲！'
    };
    const key = `${active.playerId}_${cardObj.id}_${active.drawnAt || ''}`;
    if (appState.shownCardKey === key && !dom.modalCard.classList.contains('hidden')) {
      return;
    }

    appState.shownCardKey = key;
    appState.selectedCardTargetId = null;
    clearQaTimer();

    const drawer = (state.players || []).find((p) => p.id === active.playerId) || state.players[state.currentTurnIndex];
    dom.cardModalHeader.style.background = cardObj.color || '#0288D1';
    dom.cardDrawerAvatar.textContent = drawer ? resolveAvatarEmoji(drawer.avatar) : '🎲';
    dom.cardDrawerName.textContent = drawer ? drawer.name : '玩家';
    dom.cardModalIcon.textContent = cardObj.icon || '🃏';
    dom.cardModalTitle.textContent = cardObj.title || '任務卡';
    dom.cardModalDesc.textContent = cardObj.description || '';

    renderCardInteractiveControls(state, drawer, cardObj);

    dom.cardFlipInner.classList.remove('is-revealed');
    dom.modalCard.classList.remove('hidden');
    requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        dom.cardFlipInner.classList.add('is-revealed');
      });
    });
  }

  function renderCardInteractiveControls(state, drawer, card) {
    const players = state.players || [];
    const others = players.filter((p) => p.id !== drawer.id);
    const drawerIndex = players.findIndex((p) => p.id === drawer.id);
    const nextPlayer = players.length > 1 ? players[(drawerIndex + 1) % players.length] : drawer;

    const area = dom.cardInteractiveArea;
    area.innerHTML = '';

    const resolveCard = async (choice) => {
      clearQaTimer();
      sfx.click();
      try {
        await sync.dispatch({
          type: 'RESOLVE_CARD',
          playerId: drawer.id,
          choice: choice || {}
        });
      } catch (err) {
        showToast('任務卡結算失敗：' + (err.message || err), 'error');
      }
    };

    // 1. 快問快答 (quick_qa)
    if (card.id === 'quick_qa') {
      const label = document.createElement('p');
      label.className = 'card-prompt-label';
      label.textContent = '請指定一位玩家向你發問：';
      area.appendChild(label);

      const chipGrid = buildTargetChipGrid(others, (pid) => {
        appState.selectedCardTargetId = pid;
        confirmBtn.disabled = false;
      });
      area.appendChild(chipGrid);

      appState.qaSecondsLeft = 30;
      const timerBox = document.createElement('div');
      timerBox.className = 'qa-timer-box';
      timerBox.innerHTML = `
        <div class="qa-timer-top">
          <span id="qa-timer-text">⏱️ 選用 30 秒答題倒數</span>
          <button id="btn-qa-timer" class="btn btn-sm btn-secondary" type="button">開始計時</button>
        </div>
        <div class="qa-timer-track"><div id="qa-timer-fill" class="qa-timer-fill"></div></div>
      `;
      area.appendChild(timerBox);

      const btnTimer = timerBox.querySelector('#btn-qa-timer');
      const timerText = timerBox.querySelector('#qa-timer-text');
      const timerFill = timerBox.querySelector('#qa-timer-fill');
      btnTimer.addEventListener('click', () => {
        if (appState.qaTimerInterval) {
          clearQaTimer();
          btnTimer.textContent = '繼續計時';
          return;
        }
        if (appState.qaSecondsLeft <= 0) appState.qaSecondsLeft = 30;
        btnTimer.textContent = '暫停計時';
        sfx.click();
        appState.qaTimerInterval = setInterval(() => {
          appState.qaSecondsLeft -= 1;
          timerText.textContent = appState.qaSecondsLeft > 0
            ? `⏱️ 剩餘 ${appState.qaSecondsLeft} 秒`
            : '⏰ 時間到！請完成回答';
          timerFill.style.width = `${Math.max(0, (appState.qaSecondsLeft / 30) * 100)}%`;
          if (appState.qaSecondsLeft <= 0) {
            clearQaTimer();
            btnTimer.textContent = '重新計時';
            sfx.bounceBack();
          }
        }, 1000);
      });

      const confirmBtn = document.createElement('button');
      confirmBtn.className = 'btn btn-primary btn-lg btn-block';
      confirmBtn.type = 'button';
      confirmBtn.textContent = '✅ 回答完成過關';
      confirmBtn.disabled = others.length > 0 && !appState.selectedCardTargetId;
      confirmBtn.addEventListener('click', () => {
        resolveCard({ targetPlayerId: appState.selectedCardTargetId || (others[0] && others[0].id) });
      });
      area.appendChild(confirmBtn);
      return;
    }

    // 2. 讚美時間 (praise)
    if (card.id === 'praise') {
      const box = document.createElement('div');
      box.className = 'praise-target-card';
      box.innerHTML = `
        <div class="praise-target-avatar" style="background:${resolveColorHex(nextPlayer.color)}">
          ${escapeHtml(resolveAvatarEmoji(nextPlayer.avatar))}
        </div>
        <div class="praise-target-text">
          請讚美下一順位：${escapeHtml(nextPlayer.name)}（目前第 ${nextPlayer.position} 格）一個優點！
        </div>
      `;
      area.appendChild(box);

      const confirmBtn = document.createElement('button');
      confirmBtn.className = 'btn btn-primary btn-lg btn-block';
      confirmBtn.type = 'button';
      confirmBtn.style.background = 'linear-gradient(135deg, #db2777, #be185d)';
      confirmBtn.textContent = '💖 完成讚美';
      confirmBtn.addEventListener('click', () => resolveCard({ targetPlayerId: nextPlayer.id }));
      area.appendChild(confirmBtn);
      return;
    }

    // 3. 命運交換 (fate_swap)
    if (card.id === 'fate_swap') {
      const sortedDesc = [...others].sort((a, b) => b.position - a.position);
      const leader = sortedDesc[0] || drawer;
      const trailer = sortedDesc[sortedDesc.length - 1] || drawer;

      const label = document.createElement('p');
      label.className = 'card-prompt-label';
      label.textContent = '請選擇你要交換位置的對象：';
      area.appendChild(label);

      const btnLeader = document.createElement('button');
      btnLeader.className = 'swap-choice-btn';
      btnLeader.type = 'button';
      btnLeader.innerHTML = `
        <span>👑 與最領先者交換（${escapeHtml(resolveAvatarEmoji(leader.avatar))} ${escapeHtml(leader.name)}，第 ${leader.position} 格）</span>
        <span>⇄</span>
      `;
      btnLeader.addEventListener('click', () => {
        resolveCard({ mode: 'leader', targetPlayerId: leader.id });
      });

      const btnTrailer = document.createElement('button');
      btnTrailer.className = 'swap-choice-btn';
      btnTrailer.type = 'button';
      btnTrailer.innerHTML = `
        <span>🐢 與最落後者交換（${escapeHtml(resolveAvatarEmoji(trailer.avatar))} ${escapeHtml(trailer.name)}，第 ${trailer.position} 格）</span>
        <span>⇄</span>
      `;
      btnTrailer.addEventListener('click', () => {
        resolveCard({ mode: 'trailer', targetPlayerId: trailer.id });
      });

      area.appendChild(btnLeader);
      area.appendChild(btnTrailer);
      return;
    }

    // 4. 順風車 (hitchhike)
    if (card.id === 'hitchhike') {
      const label = document.createElement('p');
      label.className = 'card-prompt-label';
      label.textContent = '選擇搭誰的順風車（下回合他前進幾步，你跟著前進幾步）：';
      area.appendChild(label);

      const chipGrid = buildTargetChipGrid(others, (pid) => {
        appState.selectedCardTargetId = pid;
        confirmBtn.disabled = false;
      });
      area.appendChild(chipGrid);

      const confirmBtn = document.createElement('button');
      confirmBtn.className = 'btn btn-success btn-lg btn-block';
      confirmBtn.type = 'button';
      confirmBtn.textContent = '🚗 確認搭車';
      confirmBtn.disabled = others.length > 0 && !appState.selectedCardTargetId;
      confirmBtn.addEventListener('click', () => {
        resolveCard({ targetPlayerId: appState.selectedCardTargetId || (others[0] && others[0].id) });
      });
      area.appendChild(confirmBtn);
      return;
    }

    // 5. 凍結一回合 (freeze)
    if (card.id === 'freeze') {
      const btn = document.createElement('button');
      btn.className = 'btn btn-primary btn-lg btn-block';
      btn.type = 'button';
      btn.textContent = '❄️ 確認（下回合暫停一次）';
      btn.addEventListener('click', () => resolveCard({}));
      area.appendChild(btn);
      return;
    }

    // 6. 再擲一次 (extra_roll)
    if (card.id === 'extra_roll') {
      const btn = document.createElement('button');
      btn.className = 'btn btn-primary btn-lg btn-block';
      btn.type = 'button';
      btn.style.background = 'linear-gradient(135deg, #f59e0b, #d97706)';
      btn.textContent = '🎲 太棒了！再擲一次';
      btn.addEventListener('click', () => resolveCard({}));
      area.appendChild(btn);
      return;
    }

    // 7. 護身符 (amulet)
    if (card.id === 'amulet') {
      const btn = document.createElement('button');
      btn.className = 'btn btn-success btn-lg btn-block';
      btn.type = 'button';
      btn.textContent = '🛡️ 收下護身符貼紙';
      btn.addEventListener('click', () => resolveCard({}));
      area.appendChild(btn);
      return;
    }

    const fallbackBtn = document.createElement('button');
    fallbackBtn.className = 'btn btn-primary btn-lg btn-block';
    fallbackBtn.type = 'button';
    fallbackBtn.textContent = '✅ 確認繼續';
    fallbackBtn.addEventListener('click', () => resolveCard({}));
    area.appendChild(fallbackBtn);
  }

  function buildTargetChipGrid(candidates, onSelect) {
    const grid = document.createElement('div');
    grid.className = 'target-chip-grid';
    candidates.forEach((p, idx) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'target-chip' + (idx === 0 ? ' selected' : '');
      btn.innerHTML = `
        <span class="color-dot" style="background:${resolveColorHex(p.color)}"></span>
        <span>${escapeHtml(resolveAvatarEmoji(p.avatar))} ${escapeHtml(p.name)}</span>
        <span class="target-chip-pos">#${p.position}</span>
      `;
      if (idx === 0) {
        appState.selectedCardTargetId = p.id;
      }
      btn.addEventListener('click', () => {
        sfx.click();
        grid.querySelectorAll('.target-chip').forEach((el) => el.classList.remove('selected'));
        btn.classList.add('selected');
        onSelect(p.id);
      });
      grid.appendChild(btn);
    });
    return grid;
  }

  /* ========================================================================
     Mission Tile Modal (🎯 小任務 + 5 獎勵卡 / 3 未能成功卡)
     ======================================================================== */
  function syncMissionModal(state) {
    if (state.phase !== 'playing' || state.turnStage !== 'resolving_mission' || !state.activeMission) {
      if (!dom.modalMission.classList.contains('hidden')) {
        dom.modalMission.classList.add('hidden');
        dom.missionCardFlipInner.classList.remove('is-revealed');
        appState.shownMissionKey = null;
      }
      return;
    }

    const mission = state.activeMission;
    const player =
      (state.players || []).find((p) => p.id === mission.playerId) ||
      state.players[state.currentTurnIndex];
    const card = mission.card || null;
    const key = `${mission.playerId}_${mission.tile}_${mission.status}_${card ? card.id : 'none'}`;

    if (appState.shownMissionKey === key && !dom.modalMission.classList.contains('hidden')) {
      return;
    }
    appState.shownMissionKey = key;

    if (mission.status === 'pending' || !card) {
      // Stage 1: Super clean title 🎯 小任務 + player pill + Success / Fail buttons
      const colorHex = player ? resolveColorHex(player.color) : '#2563eb';
      dom.missionPlayerAvatar.textContent = player ? resolveAvatarEmoji(player.avatar) : '🎯';
      dom.missionPlayerAvatar.style.background = colorHex;
      dom.missionPlayerName.textContent = player ? player.name : '玩家';

      dom.btnMissionSuccess.disabled = false;
      dom.btnMissionFail.disabled = false;

      dom.missionStagePending.classList.remove('hidden');
      dom.missionStageCard.classList.add('hidden');
      dom.missionCardFlipInner.classList.remove('is-revealed');
      dom.modalMission.classList.remove('hidden');
      return;
    }

    // Stage 2: 3D Flip Reveal of Reward Card or Penalty Card
    const isReward = mission.status === 'reward_drawn';
    const isNextTurn =
      card.timing === 'next_turn' ||
      card.id === 'next_x2' ||
      card.id === 'next_x3' ||
      card.id === 'choose_dice';

    dom.missionCardHeader.style.background = card.color || (isReward ? '#2E7D32' : '#C62828');
    dom.missionOutcomePill.textContent = isReward ? '🎁 挑戰成功！獲得獎勵卡' : '💪 任務失敗！未能成功卡';
    dom.missionTimingTag.textContent = isNextTurn ? '⏳ 下一回合生效' : '⚡ 立即生效';
    dom.missionCardIcon.textContent = card.icon || (isReward ? '🎁' : '👣');
    dom.missionCardTitle.textContent = card.title || '小任務結果';
    dom.missionCardDesc.textContent = card.description || '';

    let btnText = '✨ 確認套用';
    if (card.id === 'forward_5') btnText = '🚀 確認前進 5 格';
    else if (card.id === 'applause') btnText = '👏 收下掌聲鼓勵';
    else if (card.id === 'back_5' || card.id === 'back_3' || card.id === 'back_1') {
      btnText = `👣 確認後退 ${card.steps || ''} 步`;
    } else if (isNextTurn) {
      btnText = '✨ 確認套用（下回合生效）';
    }
    dom.btnApplyMissionCard.textContent = btnText;
    dom.btnApplyMissionCard.disabled = false;

    dom.missionStagePending.classList.add('hidden');
    dom.missionStageCard.classList.remove('hidden');
    dom.missionCardFlipInner.classList.remove('is-revealed');
    dom.modalMission.classList.remove('hidden');

    requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        dom.missionCardFlipInner.classList.add('is-revealed');
      });
    });
  }

  async function handleMissionOutcome(success) {
    const state = appState.gameState;
    if (!state || !state.activeMission || state.activeMission.status !== 'pending') return;
    dom.btnMissionSuccess.disabled = true;
    dom.btnMissionFail.disabled = true;
    sfx.click();
    try {
      await sync.dispatch({
        type: 'CHOOSE_MISSION_OUTCOME',
        playerId: state.activeMission.playerId,
        success: Boolean(success)
      });
    } catch (err) {
      showToast('處理小任務失敗：' + (err.message || err), 'error');
      dom.btnMissionSuccess.disabled = false;
      dom.btnMissionFail.disabled = false;
    }
  }

  async function handleApplyMissionCard() {
    const state = appState.gameState;
    if (!state || !state.activeMission || !state.activeMission.card) return;
    if (appState.isMovingAnim) return;

    const mission = state.activeMission;
    const card = mission.card;
    const player = (state.players || []).find((p) => p.id === mission.playerId);

    dom.btnApplyMissionCard.disabled = true;
    sfx.click();

    // Hide modal first so player can clearly watch any forward/backward hop animation
    dom.modalMission.classList.add('hidden');
    dom.missionCardFlipInner.classList.remove('is-revealed');

    try {
      // Smooth pre-commit hop animation for immediate movement cards (forward_5 or back_1/3/5)
      if (player && board && typeof board.animatePath === 'function') {
        let animPath = null;
        let extraJump = null;
        let isBackward = false;

        if (card.id === 'forward_5' && typeof Engine.computeMovePath === 'function') {
          const move = Engine.computeMovePath(player.position, 5);
          animPath = move.path;
          const ladder = (Engine.LADDERS || []).find((l) => l.from === move.finalTile);
          const snake = (Engine.SNAKES || []).find((s) => s.from === move.finalTile);
          if (ladder) {
            extraJump = { type: 'ladder', from: ladder.from, to: ladder.to };
          } else if (snake && player.amulets <= 0) {
            extraJump = { type: 'snake', from: snake.from, to: snake.to };
          }
        } else if (
          (card.id === 'back_5' || card.id === 'back_3' || card.id === 'back_1') &&
          typeof Engine.computeBackwardPath === 'function'
        ) {
          isBackward = true;
          const back = Engine.computeBackwardPath(player.position, card.steps || 1);
          animPath = back.path;
        }

        if (Array.isArray(animPath) && animPath.length > 0) {
          appState.isMovingAnim = true;
          const hopTimers = [];
          animPath.forEach((_, idx) => {
            hopTimers.push(
              setTimeout(() => (isBackward ? sfx.stepHop(Math.max(0, 5 - idx)) : sfx.stepHop(idx)), idx * 160)
            );
          });
          if (extraJump) {
            hopTimers.push(
              setTimeout(
                () => (extraJump.type === 'ladder' ? sfx.ladderClimb() : sfx.snakeSlide()),
                animPath.length * 160 + 90
              )
            );
          }
          await board.animatePath(player.id, animPath, extraJump);
          hopTimers.forEach(clearTimeout);
        }
      }

      await sync.dispatch({
        type: 'APPLY_MISSION_CARD',
        playerId: mission.playerId
      });
    } catch (err) {
      showToast('套用任務卡失敗：' + (err.message || err), 'error');
    } finally {
      appState.isMovingAnim = false;
      if (appState.gameState) renderTurnAndDice(appState.gameState);
    }
  }

  /* ========================================================================
     Snake Amulet Shield Modal
     ======================================================================== */
  function syncSnakeShieldModal(state) {
    if (state.phase !== 'playing' || state.turnStage !== 'resolving_snake_shield' || !state.pendingSnake) {
      dom.modalSnakeShield.classList.add('hidden');
      return;
    }

    const ps = state.pendingSnake;
    const snake = ps.snake || ps;
    const player = (state.players || []).find((p) => p.id === ps.playerId) || state.players[state.currentTurnIndex];
    const amulets = player ? player.amulets : 1;

    dom.snakeShieldDesc.textContent =
      `🐍 踩到第 ${snake.from} 格的蛇（滑回第 ${snake.to} 格）！${player ? player.name : '你'} 擁有 ${amulets} 張護身符貼紙！`;
    dom.btnUseAmulet.textContent = `🛡️ 使用護身符抵銷（留在第 ${snake.from} 格）`;
    dom.modalSnakeShield.classList.remove('hidden');
  }

  async function resolveSnakeShield(useAmulet) {
    const state = appState.gameState;
    if (!state || !state.pendingSnake) return;
    sfx.click();
    try {
      await sync.dispatch({
        type: 'RESOLVE_SNAKE_SHIELD',
        playerId: state.pendingSnake.playerId,
        useAmulet: Boolean(useAmulet)
      });
    } catch (err) {
      showToast('處理護身符失敗：' + (err.message || err), 'error');
    }
  }

  /* ========================================================================
     Victory Celebration Modal + CSS Confetti
     ======================================================================== */
  function spawnConfetti() {
    dom.confettiLayer.innerHTML = '';
    const colors = ['#ef4444', '#f59e0b', '#10b981', '#3b82f6', '#8b5cf6', '#ec4899'];
    for (let i = 0; i < 48; i += 1) {
      const el = document.createElement('span');
      el.className = 'confetti-piece';
      el.style.left = `${Math.random() * 100}%`;
      el.style.background = colors[i % colors.length];
      el.style.animationDuration = `${2.4 + Math.random() * 2.2}s`;
      el.style.animationDelay = `${Math.random() * 1.4}s`;
      el.style.transform = `rotate(${Math.random() * 360}deg)`;
      dom.confettiLayer.appendChild(el);
    }
  }

  function syncVictoryModal(state) {
    if (state.phase !== 'finished') {
      dom.modalVictory.classList.add('hidden');
      appState.lastVictoryShownKey = null;
      return;
    }

    const key = `${state.winnerId}_${(state.logs || []).length}`;
    if (appState.lastVictoryShownKey === key && !dom.modalVictory.classList.contains('hidden')) {
      return;
    }
    appState.lastVictoryShownKey = key;

    const players = state.players || [];
    const winner = players.find((p) => p.id === state.winnerId) || players[0];
    if (winner) {
      const c = resolveColorHex(winner.color);
      dom.victoryWinnerBadge.style.borderColor = c;
      dom.victoryWinnerBadge.innerHTML = `
        <span class="roster-avatar" style="background:${c};width:34px;height:34px;font-size:18px;">
          ${escapeHtml(resolveAvatarEmoji(winner.avatar))}
        </span>
        <span>${escapeHtml(winner.name)}</span>
      `;
      dom.victoryTitle.textContent = `恭喜 ${winner.name} 奪得冠軍！`;
    }

    const sorted = [...players].sort((a, b) => {
      if (a.id === state.winnerId) return -1;
      if (b.id === state.winnerId) return 1;
      return b.position - a.position;
    });

    const medals = ['🥇', '🥈', '🥉'];
    dom.victoryLeaderboard.innerHTML = sorted
      .map((p, i) => `
        <li class="lb-row ${i === 0 ? 'lb-first' : ''}">
          <span class="lb-rank">${medals[i] || (i + 1)}</span>
          <span class="roster-avatar" style="background:${resolveColorHex(p.color)};width:24px;height:24px;font-size:13px;">
            ${escapeHtml(resolveAvatarEmoji(p.avatar))}
          </span>
          <span>${escapeHtml(p.name)}</span>
          <span class="lb-pos">第 ${p.position} 格</span>
        </li>
      `)
      .join('');

    spawnConfetti();
    dom.modalVictory.classList.remove('hidden');
  }

  /* ========================================================================
     Lobby Modal: Kid-Friendly 2–6 Player Setup
     ======================================================================== */
  function openLobbyModal() {
    if (
      appState.gameState &&
      appState.gameState.phase !== 'lobby' &&
      appState.gameState.players &&
      appState.gameState.players.length >= 2
    ) {
      appState.localDrafts = appState.gameState.players.map((p) => ({
        id: p.id,
        name: p.name,
        avatar: resolveAvatarEmoji(p.avatar),
        color: resolveColorHex(p.color)
      }));
    }

    renderLocalPlayersEditor();
    if (appState.gameState) {
      renderLobbyCloseButtons(appState.gameState);
    }
    dom.modalLobby.classList.remove('hidden');
  }

  function closeLobbyModal() {
    hideAvatarPopover();
    dom.modalLobby.classList.add('hidden');
  }

  function renderLocalPlayersEditor() {
    const drafts = appState.localDrafts;
    dom.btnAddLocalPlayer.disabled = drafts.length >= 6;
    dom.lobbyCountHint.textContent = `已設定 ${drafts.length} 位玩家（支援 2～6 位同屏遊玩）`;
    dom.localPlayersEditor.innerHTML = '';

    drafts.forEach((p, idx) => {
      const row = document.createElement('div');
      row.className = 'local-player-row';

      const colorButtons = PLAYER_COLORS.map((c) => {
        const selected = resolveColorHex(p.color).toLowerCase() === c.hex.toLowerCase();
        return `<button type="button" class="color-swatch-btn ${selected ? 'selected' : ''}" data-color="${c.hex}" title="${c.name}" style="background:${c.hex}"></button>`;
      }).join('');

      row.innerHTML = `
        <span class="seat-num">P${idx + 1}</span>
        <button type="button" class="avatar-trigger" style="background:${resolveColorHex(p.color)}" title="點擊更換頭像">
          ${escapeHtml(resolveAvatarEmoji(p.avatar))}
        </button>
        <input type="text" class="text-input local-name-input" maxlength="12" value="${escapeHtml(p.name)}" placeholder="小朋友 ${idx + 1} 名稱" />
        <div class="inline-colors">${colorButtons}</div>
        <button type="button" class="btn-remove-seat" title="移除此玩家" ${drafts.length <= 2 ? 'disabled' : ''}>✕</button>
      `;

      const avBtn = row.querySelector('.avatar-trigger');
      avBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        sfx.click();
        openAvatarPopover(idx, avBtn);
      });

      const nameInput = row.querySelector('.local-name-input');
      nameInput.addEventListener('input', () => {
        appState.localDrafts[idx].name = nameInput.value;
        saveDraftsToStorage(appState.localDrafts);
      });

      row.querySelectorAll('.color-swatch-btn').forEach((btn) => {
        btn.addEventListener('click', () => {
          sfx.click();
          appState.localDrafts[idx].color = btn.dataset.color;
          saveDraftsToStorage(appState.localDrafts);
          renderLocalPlayersEditor();
        });
      });

      const rmBtn = row.querySelector('.btn-remove-seat');
      rmBtn.addEventListener('click', () => {
        if (appState.localDrafts.length <= 2) return;
        sfx.click();
        appState.localDrafts.splice(idx, 1);
        saveDraftsToStorage(appState.localDrafts);
        renderLocalPlayersEditor();
      });

      dom.localPlayersEditor.appendChild(row);
    });
  }

  function openAvatarPopover(draftIdx, anchorEl) {
    appState.activePopoverDraftIdx = draftIdx;
    const currentAvatar = resolveAvatarEmoji(appState.localDrafts[draftIdx].avatar);
    dom.avatarPopover.innerHTML = AVATARS.map((av) => `
      <button type="button" class="avatar-option-btn ${av.emoji === currentAvatar ? 'selected' : ''}" data-emoji="${av.emoji}">
        <span class="avatar-option-emoji">${av.emoji}</span>
        <span class="avatar-option-label">${av.label}</span>
      </button>
    `).join('');

    dom.avatarPopover.querySelectorAll('.avatar-option-btn').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        sfx.click();
        appState.localDrafts[draftIdx].avatar = btn.dataset.emoji;
        saveDraftsToStorage(appState.localDrafts);
        hideAvatarPopover();
        renderLocalPlayersEditor();
      });
    });

    const rect = anchorEl.getBoundingClientRect();
    dom.avatarPopover.classList.remove('hidden');
    const popW = 230;
    const popH = dom.avatarPopover.offsetHeight || 220;
    const left = Math.min(window.innerWidth - popW - 12, Math.max(12, rect.left));
    const top = rect.bottom + popH + 12 < window.innerHeight ? rect.bottom + 6 : Math.max(12, rect.top - popH - 6);
    dom.avatarPopover.style.left = `${left}px`;
    dom.avatarPopover.style.top = `${top}px`;
  }

  function hideAvatarPopover() {
    dom.avatarPopover.classList.add('hidden');
    appState.activePopoverDraftIdx = null;
  }

  function addLocalPlayerSeat() {
    if (appState.localDrafts.length >= 6) return;
    sfx.click();
    const usedColors = new Set(appState.localDrafts.map((p) => resolveColorHex(p.color).toLowerCase()));
    const usedAvatars = new Set(appState.localDrafts.map((p) => resolveAvatarEmoji(p.avatar)));
    const nextColor = PLAYER_COLORS.find((c) => !usedColors.has(c.hex.toLowerCase())) || PLAYER_COLORS[appState.localDrafts.length % PLAYER_COLORS.length];
    const nextAvatar = AVATARS.find((a) => !usedAvatars.has(a.emoji)) || AVATARS[appState.localDrafts.length % AVATARS.length];
    appState.localDrafts.push({
      id: genId('p'),
      name: nextAvatar.label + '玩家',
      avatar: nextAvatar.emoji,
      color: nextColor.hex
    });
    saveDraftsToStorage(appState.localDrafts);
    renderLocalPlayersEditor();
  }

  function handleResetDefaultDrafts() {
    sfx.click();
    hideAvatarPopover();
    appState.localDrafts = createDefaultLocalDrafts();
    saveDraftsToStorage(appState.localDrafts);
    renderLocalPlayersEditor();
    showToast('↺ 已恢復預設的 4 位玩家！');
  }

  async function startLocalGameFromLobby() {
    const cleaned = appState.localDrafts.map((p, idx) => ({
      id: p.id || genId('p'),
      name: (p.name || '').trim() || `玩家 ${idx + 1}`,
      avatar: resolveAvatarEmoji(p.avatar),
      color: resolveColorHex(p.color)
    }));
    if (cleaned.length < 2) {
      showToast('至少需要 2 位玩家才能開始遊戲！', 'error');
      return;
    }

    sfx.click();
    appState.localDrafts = cleaned;
    saveDraftsToStorage(cleaned);

    sync.startLocal(cleaned);
    await sync.dispatch({ type: 'START_GAME' });
    closeLobbyModal();
    showToast('🚀 蛇棋大冒險開局！請第一位玩家擲骰子！', 'success');
  }

  /* ========================================================================
     Rules Modal Population
     ======================================================================== */
  function populateRulesCardsGrid() {
    const renderCards = (list, defaultColor) =>
      list
        .map((c) => `
          <div class="rule-card-mini" style="border-left-color:${c.color || defaultColor}">
            <span class="rule-card-icon">${escapeHtml(c.icon || '🃏')}</span>
            <div>
              <div class="rule-card-title">${escapeHtml(c.title)}</div>
              <div class="rule-card-desc">${escapeHtml(c.description)}</div>
            </div>
          </div>
        `)
        .join('');

    dom.rulesCardsGrid.innerHTML = renderCards(CARDS, '#2563eb');
    if (dom.rulesRewardCardsGrid) {
      dom.rulesRewardCardsGrid.innerHTML = renderCards(REWARD_CARDS, '#2E7D32');
    }
    if (dom.rulesPenaltyCardsGrid) {
      dom.rulesPenaltyCardsGrid.innerHTML = renderCards(PENALTY_CARDS, '#C62828');
    }
  }

  /* ========================================================================
     Reset Game
     ======================================================================== */
  async function handleResetGame() {
    const state = appState.gameState;
    if (!state || !state.players || state.players.length < 2) {
      openLobbyModal();
      return;
    }
    sfx.click();
    try {
      await sync.dispatch({ type: 'RESET_GAME', keepPlayers: true });
      if (appState.gameState && appState.gameState.phase === 'lobby') {
        await sync.dispatch({ type: 'START_GAME' });
      }
      dom.modalVictory.classList.add('hidden');
      showToast('🔄 已重新開始新的一局（保留原玩家）！', 'success');
    } catch (err) {
      showToast('重新開始失敗：' + (err.message || err), 'error');
    }
  }

  /* ========================================================================
     Event Bindings & Initialization
     ======================================================================== */
  function bindEvents() {
    // Top bar
    dom.btnRules.addEventListener('click', () => {
      sfx.click();
      dom.modalRules.classList.remove('hidden');
    });
    dom.btnCloseRules.addEventListener('click', () => dom.modalRules.classList.add('hidden'));
    dom.btnRulesOk.addEventListener('click', () => dom.modalRules.classList.add('hidden'));
    dom.modalRules.addEventListener('click', (e) => {
      if (e.target === dom.modalRules) dom.modalRules.classList.add('hidden');
    });

    dom.btnSound.addEventListener('click', () => {
      sfx.setEnabled(!sfx.enabled);
      renderSoundButton();
    });

    dom.btnLobby.addEventListener('click', () => {
      sfx.click();
      openLobbyModal();
    });
    dom.btnQuickCustomize.addEventListener('click', () => {
      sfx.click();
      openLobbyModal();
    });
    dom.btnReset.addEventListener('click', handleResetGame);

    // Dice & Move
    dom.diceBtn.addEventListener('click', () => handleRollDice());
    dom.btnRollDice.addEventListener('click', () => handleRollDice());
    dom.btnSkipTurn.addEventListener('click', handleSkipTurn);
    dom.btnAutoMove.addEventListener('click', handleAnimatedCompleteMove);

    // Next-turn reward: 1–6 choose dice buttons
    if (dom.chooseDicePanel) {
      dom.chooseDicePanel.querySelectorAll('.choose-dice-btn').forEach((btn) => {
        btn.addEventListener('click', () => {
          const num = Number(btn.dataset.roll);
          if (num >= 1 && num <= 6) {
            sfx.click();
            handleRollDice(num);
          }
        });
      });
    }

    // Keyboard shortcut: Space to roll when no modal open
    document.addEventListener('keydown', (e) => {
      if (e.code !== 'Space') return;
      const tag = document.activeElement && document.activeElement.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'BUTTON') return;
      const anyModalOpen =
        !dom.modalLobby.classList.contains('hidden') ||
        !dom.modalCard.classList.contains('hidden') ||
        !dom.modalMission.classList.contains('hidden') ||
        !dom.modalSnakeShield.classList.contains('hidden') ||
        !dom.modalVictory.classList.contains('hidden') ||
        !dom.modalRules.classList.contains('hidden');
      if (anyModalOpen) return;
      const st = appState.gameState;
      if (st && st.phase === 'playing' && st.turnStage === 'waiting_roll') {
        e.preventDefault();
        handleRollDice();
      }
    });

    // Lobby actions
    dom.btnCloseLobby.addEventListener('click', closeLobbyModal);
    dom.btnLobbyResumeLocal.addEventListener('click', closeLobbyModal);
    dom.btnResetDefaults.addEventListener('click', handleResetDefaultDrafts);
    dom.btnAddLocalPlayer.addEventListener('click', addLocalPlayerSeat);
    dom.btnStartLocal.addEventListener('click', startLocalGameFromLobby);

    // Mission modal actions
    dom.btnMissionSuccess.addEventListener('click', () => handleMissionOutcome(true));
    dom.btnMissionFail.addEventListener('click', () => handleMissionOutcome(false));
    dom.btnApplyMissionCard.addEventListener('click', handleApplyMissionCard);

    // Snake Shield actions
    dom.btnUseAmulet.addEventListener('click', () => resolveSnakeShield(true));
    dom.btnSkipAmulet.addEventListener('click', () => resolveSnakeShield(false));

    // Victory actions
    dom.btnPlayAgain.addEventListener('click', handleResetGame);
    dom.btnVictoryLobby.addEventListener('click', () => {
      dom.modalVictory.classList.add('hidden');
      openLobbyModal();
    });

    // Close avatar popover on outside click
    document.addEventListener('click', (e) => {
      if (
        !dom.avatarPopover.classList.contains('hidden') &&
        !dom.avatarPopover.contains(e.target)
      ) {
        hideAvatarPopover();
      }
    });
  }

  function init() {
    renderSoundButton();
    populateRulesCardsGrid();
    bindEvents();

    // Initialize BoardRenderer
    if (window.BoardRenderer) {
      board = new window.BoardRenderer(dom.boardStage, {
        onTokenDrop: handleBoardTokenDrop,
        onTokenDragMove: handleBoardTokenDragMove,
        onTargetTileClick: handleBoardTargetTileClick
      });
    } else {
      console.error('[App] window.BoardRenderer 未載入！');
    }

    // Initialize SyncClient in pure local mode (zero network requests)
    if (window.SyncClient) {
      sync = new window.SyncClient({
        onState: handleIncomingState,
        onDrag: (payload) => {
          if (board && typeof board.showRemoteDrag === 'function') {
            board.showRemoteDrag(payload);
          }
        }
      });
    } else {
      console.error('[App] window.SyncClient 未載入！');
      return;
    }

    // Start local preview with saved (or default 4) players and open setup lobby
    sync.startLocal(appState.localDrafts);
    openLobbyModal();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
