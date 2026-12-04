(function (root, factory) {
  const exportsObj = factory();
  if (typeof module === 'object' && module.exports) {
    module.exports = exportsObj;
  }
  if (root) {
    root.SnakeGameEngine = exportsObj;
  }
})(typeof globalThis !== 'undefined' ? globalThis : (typeof window !== 'undefined' ? window : this), function () {
  'use strict';

  const BOARD_COLS = 10;
  const BOARD_ROWS = 6;
  const TOTAL_TILES = 60;
  const MIN_PLAYERS = 2;
  const MAX_PLAYERS = 6;
  const MAX_LOGS = 80;

  // 5 ladders: spans 8–15, 2 in tiles 1–20, 3 in tiles 21–45, no top > 55
  const LADDERS = Object.freeze([
    Object.freeze({ id: 'L1', from: 3, to: 16 }),
    Object.freeze({ id: 'L2', from: 12, to: 27 }),
    Object.freeze({ id: 'L3', from: 22, to: 37 }),
    Object.freeze({ id: 'L4', from: 33, to: 45 }),
    Object.freeze({ id: 'L5', from: 43, to: 55 })
  ]);

  // 6 snakes: spans 6–14, including 2 dramatic pre-finish snakes at 56 and 59
  const SNAKES = Object.freeze([
    Object.freeze({ id: 'S1', from: 14, to: 6 }),
    Object.freeze({ id: 'S2', from: 24, to: 17 }),
    Object.freeze({ id: 'S3', from: 35, to: 26 }),
    Object.freeze({ id: 'S4', from: 48, to: 34 }),
    Object.freeze({ id: 'S5', from: 56, to: 44 }),
    Object.freeze({ id: 'S6', from: 59, to: 46 })
  ]);

  // 11 evenly distributed action/task tiles on non-snake/non-ladder tiles
  const ACTION_TILES = Object.freeze([5, 10, 15, 20, 25, 30, 36, 40, 47, 52, 57]);

  // 6 high-contrast player colors
  const PLAYER_COLORS = Object.freeze([
    Object.freeze({ id: 'red', name: '活力紅', hex: '#E53935' }),
    Object.freeze({ id: 'blue', name: '海洋藍', hex: '#1E88E5' }),
    Object.freeze({ id: 'yellow', name: '向日黃', hex: '#F9A825' }),
    Object.freeze({ id: 'green', name: '森林綠', hex: '#2E7D32' }),
    Object.freeze({ id: 'purple', name: '夢幻紫', hex: '#8E24AA' }),
    Object.freeze({ id: 'orange', name: '陽光橙', hex: '#FB8C00' })
  ]);

  // 12 selectable avatar icons
  const AVATARS = Object.freeze([
    Object.freeze({ id: 'cat', emoji: '🐱', label: '小貓' }),
    Object.freeze({ id: 'dog', emoji: '🐶', label: '柴犬' }),
    Object.freeze({ id: 'fox', emoji: '🦊', label: '狐狸' }),
    Object.freeze({ id: 'panda', emoji: '🐼', label: '熊貓' }),
    Object.freeze({ id: 'rabbit', emoji: '🐰', label: '兔子' }),
    Object.freeze({ id: 'bear', emoji: '🐻', label: '小熊' }),
    Object.freeze({ id: 'frog', emoji: '🐸', label: '青蛙' }),
    Object.freeze({ id: 'unicorn', emoji: '🦄', label: '獨角獸' }),
    Object.freeze({ id: 'owl', emoji: '🦉', label: '貓頭鷹' }),
    Object.freeze({ id: 'penguin', emoji: '🐧', label: '企鵝' }),
    Object.freeze({ id: 'rocket', emoji: '🚀', label: '火箭' }),
    Object.freeze({ id: 'star', emoji: '⭐', label: '星星' })
  ]);

  // 7 interactive action cards
  const CARDS = Object.freeze([
    Object.freeze({
      id: 'quick_qa',
      title: '快問快答',
      icon: '❓',
      color: '#0288D1',
      description: '指定現場任何一位玩家問你一個問題，回答後過關。',
      needsTarget: 'any_other'
    }),
    Object.freeze({
      id: 'praise',
      title: '讚美時間',
      icon: '💖',
      color: '#D81B60',
      description: '讚美排在你「下一順位」的玩家一個優點。',
      needsTarget: 'next_player'
    }),
    Object.freeze({
      id: 'fate_swap',
      title: '命運交換',
      icon: '🔄',
      color: '#7B1FA2',
      description: '與目前最領先（或最落後）的玩家交換位置。',
      needsTarget: 'leader_or_trailer'
    }),
    Object.freeze({
      id: 'hitchhike',
      title: '順風車',
      icon: '🚗',
      color: '#00897B',
      description: '指定任意一位玩家，下回合他前進幾步，你跟著前進幾步。',
      needsTarget: 'any_other'
    }),
    Object.freeze({
      id: 'freeze',
      title: '凍結一回合',
      icon: '❄️',
      color: '#1976D2',
      description: '暫停一次！下輪到你時將跳過一回合。',
      needsTarget: null
    }),
    Object.freeze({
      id: 'extra_roll',
      title: '再擲一次',
      icon: '🎲',
      color: '#F57C00',
      description: '獲得額外一次擲骰子的機會！',
      needsTarget: null
    }),
    Object.freeze({
      id: 'amulet',
      title: '護身符',
      icon: '🛡️',
      color: '#2E7D32',
      description: '獲得一張虛擬貼紙，下次踩到蛇時可抵銷一次。',
      needsTarget: null
    })
  ]);

  function clampTile(tile) {
    const n = Math.floor(Number(tile));
    if (!Number.isFinite(n)) return 1;
    return Math.max(1, Math.min(TOTAL_TILES, n));
  }

  /**
   * S-shaped (boustrophedon) grid conversion:
   * - rowFromBottom = 0 (visual row 5): tiles 1..10 left -> right
   * - rowFromBottom = 1 (visual row 4): tiles 11..20 right -> left
   * - ...
   * - rowFromBottom = 5 (visual row 0): tiles 51..60 right -> left (tile 60 at col 0, row 0)
   */
  function tileToGrid(tile) {
    const t = clampTile(tile);
    const idx = t - 1;
    const rowFromBottom = Math.floor(idx / BOARD_COLS);
    const posInRow = idx % BOARD_COLS;
    const col = rowFromBottom % 2 === 0 ? posInRow : (BOARD_COLS - 1 - posInRow);
    const row = BOARD_ROWS - 1 - rowFromBottom;
    return { col, row, rowFromBottom };
  }

  function tileToPercent(tile) {
    const { col, row } = tileToGrid(tile);
    return {
      x: (col + 0.5) * (100 / BOARD_COLS),
      y: (row + 0.5) * (100 / BOARD_ROWS)
    };
  }

  function percentToTile(xPercent, yPercent) {
    const x = Math.max(0, Math.min(99.9999, Number(xPercent) || 0));
    const y = Math.max(0, Math.min(99.9999, Number(yPercent) || 0));
    const col = Math.floor((x / 100) * BOARD_COLS);
    const row = Math.floor((y / 100) * BOARD_ROWS);
    const rowFromBottom = BOARD_ROWS - 1 - row;
    const posInRow = rowFromBottom % 2 === 0 ? col : (BOARD_COLS - 1 - col);
    return rowFromBottom * BOARD_COLS + posInRow + 1;
  }

  /**
   * Computes step-by-step path with exact-60 bounce-back rule.
   * E.g., startTile=58, steps=5 -> path=[59, 60, 59, 58, 57], finalTile=57, bounced=true, overflow=3.
   */
  function computeMovePath(startTile, steps) {
    const start = clampTile(startTile);
    const totalSteps = Math.max(0, Math.floor(Number(steps) || 0));
    if (totalSteps === 0) {
      return { path: [], finalTile: start, bounced: false, overflow: 0 };
    }

    let current = start;
    let direction = 1;
    let bounced = false;
    let overflow = 0;
    const path = [];

    for (let i = 0; i < totalSteps; i++) {
      if (current === TOTAL_TILES && direction === 1) {
        direction = -1;
        bounced = true;
      }
      if (direction === -1) {
        overflow += 1;
      }
      current += direction;
      if (current < 1) {
        current = 1;
        direction = 1;
      }
      path.push(current);
    }

    return {
      path,
      finalTile: current,
      bounced,
      overflow
    };
  }

  function resolveAvatar(input, fallbackIndex) {
    if (input && typeof input === 'object') {
      const byId = AVATARS.find(a => a.id === input.id);
      if (byId) return { avatar: byId.emoji, avatarId: byId.id };
      if (typeof input.emoji === 'string' && input.emoji.trim()) {
        const byEmoji = AVATARS.find(a => a.emoji === input.emoji.trim());
        return { avatar: input.emoji.trim(), avatarId: byEmoji ? byEmoji.id : 'custom' };
      }
    }
    if (typeof input === 'string' && input.trim()) {
      const val = input.trim();
      const byId = AVATARS.find(a => a.id === val);
      if (byId) return { avatar: byId.emoji, avatarId: byId.id };
      const byEmoji = AVATARS.find(a => a.emoji === val);
      if (byEmoji) return { avatar: byEmoji.emoji, avatarId: byEmoji.id };
      return { avatar: val, avatarId: 'custom' };
    }
    const fallback = AVATARS[fallbackIndex % AVATARS.length];
    return { avatar: fallback.emoji, avatarId: fallback.id };
  }

  function resolveColor(input, fallbackIndex) {
    if (input && typeof input === 'object' && typeof input.hex === 'string') {
      return input.hex;
    }
    if (typeof input === 'string' && input.trim()) {
      const val = input.trim();
      const byId = PLAYER_COLORS.find(c => c.id === val || c.name === val);
      if (byId) return byId.hex;
      return val;
    }
    return PLAYER_COLORS[fallbackIndex % PLAYER_COLORS.length].hex;
  }

  function normalizePlayer(raw, index) {
    const src = raw && typeof raw === 'object' ? raw : {};
    const id = (typeof src.id === 'string' && src.id.trim())
      ? src.id.trim()
      : 'p' + (index + 1);
    const rawName = typeof src.name === 'string' ? src.name.trim() : '';
    const name = rawName ? rawName.slice(0, 20) : ('玩家 ' + (index + 1));
    const { avatar, avatarId } = resolveAvatar(src.avatar !== undefined ? src.avatar : src.avatarId, index);
    const color = resolveColor(src.color, index);

    return {
      id,
      name,
      avatar,
      avatarId,
      color,
      position: clampTile(src.position !== undefined ? src.position : 1),
      amulets: Math.max(0, Math.floor(Number(src.amulets) || 0)),
      frozen: Boolean(src.frozen),
      hitchhikeTargetId: typeof src.hitchhikeTargetId === 'string' && src.hitchhikeTargetId ? src.hitchhikeTargetId : null
    };
  }

  function cloneState(state) {
    return JSON.parse(JSON.stringify(state));
  }

  function formatTime(date) {
    const d = date || new Date();
    const hh = String(d.getHours()).padStart(2, '0');
    const mm = String(d.getMinutes()).padStart(2, '0');
    const ss = String(d.getSeconds()).padStart(2, '0');
    return `${hh}:${mm}:${ss}`;
  }

  function appendLog(state, text, type) {
    const now = new Date();
    state.logs.push({
      id: 'log_' + now.getTime() + '_' + Math.random().toString(36).slice(2, 6),
      text,
      type: type || 'info',
      time: formatTime(now),
      timestamp: now.getTime()
    });
    if (state.logs.length > MAX_LOGS) {
      state.logs = state.logs.slice(state.logs.length - MAX_LOGS);
    }
  }

  function createInitialState(options) {
    const opts = options && typeof options === 'object' ? options : {};
    const rawPlayers = Array.isArray(opts.players) ? opts.players.slice(0, MAX_PLAYERS) : [];
    const players = rawPlayers.map((p, idx) => normalizePlayer(p, idx));

    return {
      roomId: opts.roomId || null,
      phase: 'lobby',
      boardLocked: true,
      players,
      currentTurnIndex: 0,
      turnStage: 'waiting_roll',
      lastDice: null,
      pendingMove: null,
      activeCard: null,
      pendingSnake: null,
      lastEvent: null,
      winnerId: null,
      logs: [],
      version: 1
    };
  }

  function getNextPlayer(state) {
    if (!state || !Array.isArray(state.players) || state.players.length < 2) return null;
    const nextIdx = (state.currentTurnIndex + 1) % state.players.length;
    return state.players[nextIdx] || null;
  }

  function getLeaderAndTrailer(players, excludePlayerId) {
    const others = (Array.isArray(players) ? players : []).filter(p => p.id !== excludePlayerId);
    if (others.length === 0) return { leader: null, trailer: null };
    let leader = others[0];
    let trailer = others[0];
    for (let i = 1; i < others.length; i++) {
      if (others[i].position > leader.position) leader = others[i];
      if (others[i].position < trailer.position) trailer = others[i];
    }
    return { leader, trailer };
  }

  function advanceTurn(state) {
    state.pendingMove = null;
    state.activeCard = null;
    state.pendingSnake = null;
    state.turnStage = 'waiting_roll';

    if (state.phase !== 'playing' || state.players.length === 0) {
      return state;
    }

    state.currentTurnIndex = (state.currentTurnIndex + 1) % state.players.length;

    // Automatically skip frozen players (bounded by players.length to avoid infinite loop)
    let checks = 0;
    while (checks < state.players.length) {
      const nextPlayer = state.players[state.currentTurnIndex];
      if (nextPlayer && nextPlayer.frozen) {
        nextPlayer.frozen = false;
        appendLog(state, `❄️ ${nextPlayer.avatar} ${nextPlayer.name} 本回合凍結暫停一次！`, 'freeze');
        state.currentTurnIndex = (state.currentTurnIndex + 1) % state.players.length;
        checks += 1;
      } else {
        break;
      }
    }

    return state;
  }

  function executeCompleteMove(next, action) {
    const pm = next.pendingMove;
    if (!pm) return next;
    if (action.playerId && action.playerId !== pm.playerId) return next;

    const player = next.players.find(p => p.id === pm.playerId);
    if (!player) {
      next.pendingMove = null;
      next.turnStage = 'waiting_roll';
      return next;
    }

    player.position = clampTile(pm.landingTile);

    // Trigger any players hitchhiking on this player's turn
    const hitchhikeMoves = [];
    for (let i = 0; i < next.players.length; i++) {
      const follower = next.players[i];
      if (follower.id !== player.id && follower.hitchhikeTargetId === player.id) {
        const followerFrom = follower.position;
        const fMove = computeMovePath(followerFrom, pm.roll);
        follower.position = fMove.finalTile;
        follower.hitchhikeTargetId = null;
        hitchhikeMoves.push({
          playerId: follower.id,
          from: followerFrom,
          to: fMove.finalTile,
          steps: pm.roll,
          path: fMove.path,
          bounced: fMove.bounced
        });
        appendLog(
          next,
          `🚗 ${follower.avatar} ${follower.name} 搭上 ${player.name} 的順風車，前進 ${pm.roll} 步（第 ${followerFrom} 格 → 第 ${fMove.finalTile} 格）！`,
          'hitchhike'
        );
      }
    }

    next.pendingMove = null;

    // 1. Check win on exact tile 60
    if (player.position === TOTAL_TILES) {
      next.phase = 'finished';
      next.winnerId = player.id;
      next.turnStage = 'waiting_roll';
      appendLog(next, `🏆 恭喜 ${player.avatar} ${player.name} 精準抵達第 ${TOTAL_TILES} 格，贏得勝利！`, 'win');
      next.lastEvent = {
        type: 'game_won',
        playerId: player.id,
        tile: TOTAL_TILES,
        hitchhikeMoves
      };
      return next;
    }

    // 2. Check ladder
    const ladder = LADDERS.find(l => l.from === player.position);
    if (ladder) {
      const from = player.position;
      player.position = ladder.to;
      appendLog(next, `🪜 ${player.avatar} ${player.name} 爬上梯子！從第 ${from} 格登上第 ${ladder.to} 格！`, 'ladder');
      next.lastEvent = {
        type: 'ladder_climbed',
        playerId: player.id,
        ladder: { id: ladder.id, from: ladder.from, to: ladder.to },
        from,
        to: ladder.to,
        hitchhikeMoves
      };
      advanceTurn(next);
      return next;
    }

    // 3. Check snake
    const snake = SNAKES.find(s => s.from === player.position);
    if (snake) {
      if (player.amulets > 0) {
        next.turnStage = 'resolving_snake_shield';
        next.pendingSnake = {
          playerId: player.id,
          snake: { id: snake.id, from: snake.from, to: snake.to }
        };
        appendLog(
          next,
          `🐍 ${player.avatar} ${player.name} 踩到第 ${snake.from} 格的蛇！持有 ${player.amulets} 張 🛡️ 護身符貼紙，可選擇抵銷。`,
          'snake_shield'
        );
        next.lastEvent = {
          type: 'snake_shield_prompt',
          playerId: player.id,
          snake: { id: snake.id, from: snake.from, to: snake.to },
          amulets: player.amulets,
          hitchhikeMoves
        };
        return next;
      }

      const from = player.position;
      player.position = snake.to;
      appendLog(next, `🐍 哎呀！${player.avatar} ${player.name} 踩到第 ${from} 格的蛇，滑回第 ${snake.to} 格！`, 'snake');
      next.lastEvent = {
        type: 'snake_slid',
        playerId: player.id,
        snake: { id: snake.id, from: snake.from, to: snake.to },
        from,
        to: snake.to,
        hitchhikeMoves
      };
      advanceTurn(next);
      return next;
    }

    // 4. Check action/task tile
    if (ACTION_TILES.includes(player.position)) {
      let drawnCard = null;
      if (action.forcedCardId) {
        drawnCard = CARDS.find(c => c.id === action.forcedCardId) || null;
      }
      if (!drawnCard) {
        drawnCard = CARDS[Math.floor(Math.random() * CARDS.length)];
      }
      next.turnStage = 'resolving_card';
      next.activeCard = {
        card: {
          id: drawnCard.id,
          title: drawnCard.title,
          icon: drawnCard.icon,
          color: drawnCard.color,
          description: drawnCard.description,
          needsTarget: drawnCard.needsTarget
        },
        playerId: player.id,
        tile: player.position,
        drawnAt: Date.now()
      };
      appendLog(
        next,
        `🃏 ${player.avatar} ${player.name} 踏上第 ${player.position} 格功能格，抽到「${drawnCard.icon} ${drawnCard.title}」！`,
        'card'
      );
      next.lastEvent = {
        type: 'card_drawn',
        playerId: player.id,
        tile: player.position,
        card: next.activeCard.card,
        hitchhikeMoves
      };
      return next;
    }

    // 5. Check if any hitchhiker reached tile 60
    const winningHitchhiker = hitchhikeMoves.find(m => m.to === TOTAL_TILES);
    if (winningHitchhiker) {
      const winner = next.players.find(p => p.id === winningHitchhiker.playerId);
      if (winner) {
        next.phase = 'finished';
        next.winnerId = winner.id;
        next.turnStage = 'waiting_roll';
        appendLog(next, `🏆 ${winner.avatar} ${winner.name} 搭順風車抵達第 ${TOTAL_TILES} 格，贏得勝利！`, 'win');
        next.lastEvent = {
          type: 'game_won',
          playerId: winner.id,
          tile: TOTAL_TILES,
          viaHitchhike: true,
          hitchhikeMoves
        };
        return next;
      }
    }

    // 6. Regular blank tile
    next.lastEvent = {
      type: 'moved',
      playerId: player.id,
      from: pm.from,
      to: player.position,
      bounced: pm.bounced,
      hitchhikeMoves
    };
    advanceTurn(next);
    return next;
  }

  function applyAction(state, action) {
    const baseState = state && typeof state === 'object' ? state : createInitialState();
    if (!action || typeof action !== 'object' || typeof action.type !== 'string') {
      return cloneState(baseState);
    }

    const next = cloneState(baseState);
    next.boardLocked = true;
    next.version = (Number(next.version) || 0) + 1;

    switch (action.type) {
      case 'SET_PLAYERS': {
        const incoming = Array.isArray(action.players) ? action.players.slice(0, MAX_PLAYERS) : [];
        next.players = incoming.map((p, idx) => normalizePlayer(p, idx));
        if (next.currentTurnIndex >= next.players.length) {
          next.currentTurnIndex = 0;
        }
        if (next.phase === 'lobby') {
          next.winnerId = null;
          next.pendingMove = null;
          next.activeCard = null;
          next.pendingSnake = null;
          next.turnStage = 'waiting_roll';
        }
        appendLog(next, `👥 已更新玩家名單（目前共 ${next.players.length} 位玩家）。`, 'system');
        next.lastEvent = { type: 'players_updated', count: next.players.length };
        return next;
      }

      case 'UPSERT_PLAYER': {
        const raw = action.player && typeof action.player === 'object' ? action.player : action;
        const targetId = typeof raw.id === 'string' && raw.id.trim() ? raw.id.trim() : null;
        const existingIndex = targetId ? next.players.findIndex(p => p.id === targetId) : -1;

        if (existingIndex >= 0) {
          const prev = next.players[existingIndex];
          const updated = normalizePlayer(
            {
              ...prev,
              ...raw,
              id: prev.id,
              position: raw.position !== undefined ? raw.position : prev.position,
              amulets: raw.amulets !== undefined ? raw.amulets : prev.amulets,
              frozen: raw.frozen !== undefined ? raw.frozen : prev.frozen,
              hitchhikeTargetId: raw.hitchhikeTargetId !== undefined ? raw.hitchhikeTargetId : prev.hitchhikeTargetId
            },
            existingIndex
          );
          next.players[existingIndex] = updated;
          appendLog(next, `✏️ ${updated.avatar} ${updated.name} 更新了棋子設定。`, 'system');
          next.lastEvent = { type: 'player_upserted', playerId: updated.id, created: false };
          return next;
        }

        if (next.players.length >= MAX_PLAYERS) {
          next.lastEvent = { type: 'error', message: `房間已滿，最多支援 ${MAX_PLAYERS} 位玩家。` };
          return next;
        }

        const newPlayer = normalizePlayer(
          {
            ...raw,
            id: targetId || ('p_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 5)),
            position: 1,
            amulets: 0,
            frozen: false,
            hitchhikeTargetId: null
          },
          next.players.length
        );
        next.players.push(newPlayer);
        appendLog(next, `🎉 ${newPlayer.avatar} ${newPlayer.name} 加入了遊戲！`, 'system');
        next.lastEvent = { type: 'player_upserted', playerId: newPlayer.id, created: true };
        return next;
      }

      case 'REMOVE_PLAYER': {
        const removeId = action.playerId || action.id;
        const idx = next.players.findIndex(p => p.id === removeId);
        if (idx < 0) return next;
        const [removed] = next.players.splice(idx, 1);

        // Clear any hitchhike pointing to removed player
        for (let i = 0; i < next.players.length; i++) {
          if (next.players[i].hitchhikeTargetId === removeId) {
            next.players[i].hitchhikeTargetId = null;
          }
        }

        if (next.players.length === 0) {
          next.currentTurnIndex = 0;
        } else if (idx < next.currentTurnIndex) {
          next.currentTurnIndex = Math.max(0, next.currentTurnIndex - 1);
        } else if (next.currentTurnIndex >= next.players.length) {
          next.currentTurnIndex = 0;
        }

        if (next.phase === 'playing' && next.players.length < MIN_PLAYERS) {
          next.phase = 'lobby';
          next.turnStage = 'waiting_roll';
          next.pendingMove = null;
          next.activeCard = null;
          next.pendingSnake = null;
        } else if (
          (next.pendingMove && next.pendingMove.playerId === removeId) ||
          (next.activeCard && next.activeCard.playerId === removeId) ||
          (next.pendingSnake && next.pendingSnake.playerId === removeId)
        ) {
          next.pendingMove = null;
          next.activeCard = null;
          next.pendingSnake = null;
          next.turnStage = 'waiting_roll';
        }

        appendLog(next, `👋 ${removed.avatar} ${removed.name} 離開了遊戲。`, 'system');
        next.lastEvent = { type: 'player_removed', playerId: removeId };
        return next;
      }

      case 'START_GAME': {
        if (Array.isArray(action.players) && action.players.length > 0) {
          next.players = action.players.slice(0, MAX_PLAYERS).map((p, idx) => normalizePlayer(p, idx));
        }
        if (next.players.length < MIN_PLAYERS || next.players.length > MAX_PLAYERS) {
          next.lastEvent = {
            type: 'error',
            message: `需要 ${MIN_PLAYERS} 到 ${MAX_PLAYERS} 位玩家才能開始遊戲。`
          };
          return next;
        }

        next.players = next.players.map(p => ({
          ...p,
          position: 1,
          amulets: 0,
          frozen: false,
          hitchhikeTargetId: null
        }));
        next.phase = 'playing';
        next.currentTurnIndex = 0;
        next.turnStage = 'waiting_roll';
        next.lastDice = null;
        next.pendingMove = null;
        next.activeCard = null;
        next.pendingSnake = null;
        next.winnerId = null;
        next.logs = [];
        appendLog(
          next,
          `🚀 遊戲開始！共 ${next.players.length} 位玩家從第 1 格出發，先精準抵達第 ${TOTAL_TILES} 格獲勝！`,
          'start'
        );
        next.lastEvent = { type: 'game_started', playerCount: next.players.length };
        return next;
      }

      case 'RESET_GAME': {
        const keepPlayers = action.keepPlayers !== false;
        const toLobby = Boolean(action.toLobby);

        if (!keepPlayers) {
          next.players = [];
          next.phase = 'lobby';
        } else {
          next.players = next.players.map(p => ({
            ...p,
            position: 1,
            amulets: 0,
            frozen: false,
            hitchhikeTargetId: null
          }));
          next.phase = (!toLobby && next.players.length >= MIN_PLAYERS) ? 'playing' : 'lobby';
        }

        next.currentTurnIndex = 0;
        next.turnStage = 'waiting_roll';
        next.lastDice = null;
        next.pendingMove = null;
        next.activeCard = null;
        next.pendingSnake = null;
        next.winnerId = null;
        next.logs = [];

        if (next.phase === 'playing') {
          appendLog(next, '🔄 遊戲重新開始！所有玩家回到第 1 格。', 'start');
        } else {
          appendLog(next, '🔄 已回到大廳，請設定玩家名單。', 'system');
        }
        next.lastEvent = { type: 'game_reset', keepPlayers, phase: next.phase };
        return next;
      }

      case 'ROLL_DICE': {
        if (next.phase !== 'playing' || next.turnStage !== 'waiting_roll' || next.players.length < MIN_PLAYERS) {
          return next;
        }
        const currentPlayer = next.players[next.currentTurnIndex];
        if (!currentPlayer) return next;
        if (action.playerId && action.playerId !== currentPlayer.id) {
          return next;
        }

        // Safety net if current player is frozen
        if (currentPlayer.frozen) {
          currentPlayer.frozen = false;
          appendLog(next, `❄️ ${currentPlayer.avatar} ${currentPlayer.name} 本回合凍結暫停一次！`, 'freeze');
          next.lastEvent = { type: 'frozen_skip', playerId: currentPlayer.id };
          advanceTurn(next);
          return next;
        }

        let roll;
        if (action.forcedRoll !== undefined && action.forcedRoll !== null) {
          const forced = Math.floor(Number(action.forcedRoll));
          roll = Math.max(1, Math.min(6, Number.isFinite(forced) ? forced : 1));
        } else {
          roll = Math.floor(Math.random() * 6) + 1;
        }

        const move = computeMovePath(currentPlayer.position, roll);
        next.lastDice = roll;
        next.pendingMove = {
          playerId: currentPlayer.id,
          roll,
          from: currentPlayer.position,
          path: move.path,
          landingTile: move.finalTile,
          bounced: move.bounced,
          overflow: move.overflow
        };
        next.turnStage = 'waiting_move';

        if (move.bounced) {
          appendLog(
            next,
            `🎲 ${currentPlayer.avatar} ${currentPlayer.name} 擲出 ${roll} 點！超過第 60 格多出 ${move.overflow} 步，倒退至第 ${move.finalTile} 格。`,
            'roll'
          );
        } else {
          appendLog(
            next,
            `🎲 ${currentPlayer.avatar} ${currentPlayer.name} 擲出 ${roll} 點（第 ${currentPlayer.position} 格 → 第 ${move.finalTile} 格）。`,
            'roll'
          );
        }

        next.lastEvent = {
          type: 'dice_rolled',
          playerId: currentPlayer.id,
          roll,
          from: currentPlayer.position,
          landingTile: move.finalTile,
          path: move.path,
          bounced: move.bounced,
          overflow: move.overflow
        };
        return next;
      }

      case 'COMPLETE_MOVE': {
        if (next.phase !== 'playing' || next.turnStage !== 'waiting_move' || !next.pendingMove) {
          return next;
        }
        return executeCompleteMove(next, action);
      }

      case 'MANUAL_DRAG_TOKEN': {
        const targetTile = clampTile(action.toTile);
        const dragPlayerId = action.playerId;

        if (
          next.phase === 'playing' &&
          next.turnStage === 'waiting_move' &&
          next.pendingMove &&
          next.pendingMove.playerId === dragPlayerId &&
          targetTile === next.pendingMove.landingTile
        ) {
          return executeCompleteMove(next, {
            playerId: dragPlayerId,
            forcedCardId: action.forcedCardId
          });
        }

        const player = next.players.find(p => p.id === dragPlayerId);
        if (!player) return next;
        const from = player.position;
        if (from === targetTile) return next;

        player.position = targetTile;
        appendLog(next, `✋ ${player.avatar} ${player.name} 的棋子被手動拖曳：第 ${from} 格 → 第 ${targetTile} 格。`, 'drag');
        next.lastEvent = {
          type: 'manual_drag',
          playerId: player.id,
          from,
          to: targetTile
        };
        return next;
      }

      case 'RESOLVE_SNAKE_SHIELD': {
        if (next.phase !== 'playing' || next.turnStage !== 'resolving_snake_shield' || !next.pendingSnake) {
          return next;
        }
        const { playerId, snake } = next.pendingSnake;
        if (action.playerId && action.playerId !== playerId) return next;
        const player = next.players.find(p => p.id === playerId);
        if (!player) {
          advanceTurn(next);
          return next;
        }

        if (action.useAmulet && player.amulets > 0) {
          player.amulets -= 1;
          appendLog(
            next,
            `🛡️ ${player.avatar} ${player.name} 使用護身符抵銷第 ${snake.from} 格的蛇！安全留在原地（剩餘 ${player.amulets} 張）。`,
            'shield'
          );
          next.lastEvent = {
            type: 'snake_blocked',
            playerId: player.id,
            snake,
            remainingAmulets: player.amulets
          };
        } else {
          player.position = snake.to;
          appendLog(
            next,
            `🐍 ${player.avatar} ${player.name} 保留護身符，從第 ${snake.from} 格滑回第 ${snake.to} 格！`,
            'snake'
          );
          next.lastEvent = {
            type: 'snake_slid',
            playerId: player.id,
            snake,
            from: snake.from,
            to: snake.to
          };
        }

        next.pendingSnake = null;
        advanceTurn(next);
        return next;
      }

      case 'RESOLVE_CARD': {
        if (next.phase !== 'playing' || next.turnStage !== 'resolving_card' || !next.activeCard) {
          return next;
        }
        const { card, playerId } = next.activeCard;
        if (action.playerId && action.playerId !== playerId) return next;
        const player = next.players.find(p => p.id === playerId);
        if (!player) {
          advanceTurn(next);
          return next;
        }

        const choice = action.choice && typeof action.choice === 'object' ? action.choice : {};

        switch (card.id) {
          case 'quick_qa': {
            const target = next.players.find(p => p.id === choice.targetPlayerId && p.id !== player.id) || null;
            appendLog(
              next,
              target
                ? `❓ ${player.avatar} ${player.name} 完成「快問快答」（${target.avatar} ${target.name} 出題），順利過關！`
                : `❓ ${player.avatar} ${player.name} 完成「快問快答」，順利過關！`,
              'card'
            );
            next.lastEvent = {
              type: 'card_resolved',
              cardId: 'quick_qa',
              playerId: player.id,
              targetPlayerId: target ? target.id : null
            };
            advanceTurn(next);
            return next;
          }

          case 'praise': {
            const nextPlayer = getNextPlayer(next);
            appendLog(
              next,
              nextPlayer
                ? `💖 ${player.avatar} ${player.name} 讚美了下一順位 ${nextPlayer.avatar} ${nextPlayer.name} 的優點！`
                : `💖 ${player.avatar} ${player.name} 完成了「讚美時間」！`,
              'card'
            );
            next.lastEvent = {
              type: 'card_resolved',
              cardId: 'praise',
              playerId: player.id,
              targetPlayerId: nextPlayer ? nextPlayer.id : null
            };
            advanceTurn(next);
            return next;
          }

          case 'fate_swap': {
            const others = next.players.filter(p => p.id !== player.id);
            let target = null;
            if (choice.targetPlayerId) {
              target = others.find(p => p.id === choice.targetPlayerId) || null;
            }
            if (!target && others.length > 0) {
              const { leader, trailer } = getLeaderAndTrailer(next.players, player.id);
              target = choice.mode === 'trailer' ? trailer : leader;
            }
            if (target) {
              const playerOld = player.position;
              const targetOld = target.position;
              player.position = targetOld;
              target.position = playerOld;
              appendLog(
                next,
                `🔄 命運交換！${player.avatar} ${player.name}（第 ${playerOld} 格）與 ${target.avatar} ${target.name}（第 ${targetOld} 格）互換位置！`,
                'card'
              );
              next.lastEvent = {
                type: 'card_resolved',
                cardId: 'fate_swap',
                playerId: player.id,
                targetPlayerId: target.id,
                from: playerOld,
                to: targetOld
              };
            } else {
              appendLog(next, `🔄 ${player.avatar} ${player.name} 抽到命運交換，但沒有其他玩家可交換。`, 'card');
              next.lastEvent = {
                type: 'card_resolved',
                cardId: 'fate_swap',
                playerId: player.id,
                targetPlayerId: null
              };
            }
            advanceTurn(next);
            return next;
          }

          case 'hitchhike': {
            const target = next.players.find(p => p.id === choice.targetPlayerId && p.id !== player.id)
              || next.players.find(p => p.id !== player.id)
              || null;
            if (target) {
              player.hitchhikeTargetId = target.id;
              appendLog(
                next,
                `🚗 ${player.avatar} ${player.name} 搭上了 ${target.avatar} ${target.name} 的順風車！下回合將跟著同步前進。`,
                'card'
              );
            }
            next.lastEvent = {
              type: 'card_resolved',
              cardId: 'hitchhike',
              playerId: player.id,
              targetPlayerId: target ? target.id : null
            };
            advanceTurn(next);
            return next;
          }

          case 'freeze': {
            player.frozen = true;
            appendLog(next, `❄️ ${player.avatar} ${player.name} 抽到凍結一回合！下次輪到時將暫停一次。`, 'freeze');
            next.lastEvent = {
              type: 'card_resolved',
              cardId: 'freeze',
              playerId: player.id
            };
            advanceTurn(next);
            return next;
          }

          case 'extra_roll': {
            appendLog(next, `🎲 ${player.avatar} ${player.name} 獲得「再擲一次」機會！立刻再擲骰子！`, 'card');
            next.activeCard = null;
            next.pendingMove = null;
            next.pendingSnake = null;
            next.turnStage = 'waiting_roll';
            next.lastEvent = {
              type: 'card_resolved',
              cardId: 'extra_roll',
              playerId: player.id
            };
            // Intentionally do NOT advance currentTurnIndex
            return next;
          }

          case 'amulet': {
            player.amulets += 1;
            appendLog(
              next,
              `🛡️ ${player.avatar} ${player.name} 獲得護身符貼紙（目前共 ${player.amulets} 張），下次踩到蛇可抵銷一次！`,
              'shield'
            );
            next.lastEvent = {
              type: 'card_resolved',
              cardId: 'amulet',
              playerId: player.id,
              amulets: player.amulets
            };
            advanceTurn(next);
            return next;
          }

          default: {
            advanceTurn(next);
            return next;
          }
        }
      }

      default:
        return next;
    }
  }

  return {
    BOARD_COLS,
    BOARD_ROWS,
    TOTAL_TILES,
    MIN_PLAYERS,
    MAX_PLAYERS,
    LADDERS,
    SNAKES,
    ACTION_TILES,
    PLAYER_COLORS,
    AVATARS,
    CARDS,
    tileToGrid,
    tileToPercent,
    percentToTile,
    computeMovePath,
    createInitialState,
    applyAction,
    advanceTurn,
    getNextPlayer,
    getLeaderAndTrailer
  };
});
