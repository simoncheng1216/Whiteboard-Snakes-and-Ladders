/**
 * Collaborative Whiteboard Snakes & Ladders — 10x6 Interactive Board Renderer
 * Owned by: board (d:\Web\public\js\boardRenderer.js)
 *
 * Renders:
 *  - Object-locked whiteboard background, 60 S-shaped tiles, directional arrows,
 *    custom SVG wooden ladders (5) and expressive curved SVG snakes (6).
 *  - Guided pending-move stepping stones & clickable glowing landing target.
 *  - Up to 6 high-visibility player tokens (< 1/4 tile area) in non-overlapping
 *    3x2 sub-slots with Pointer Events drag-and-drop & real-time remote drag preview.
 */
(function (global) {
  'use strict';

  const SVG_NS = 'http://www.w3.org/2000/svg';

  const FALLBACK_COLS = 10;
  const FALLBACK_ROWS = 6;
  const FALLBACK_TOTAL = 60;

  const FALLBACK_LADDERS = [
    { id: 'L1', from: 3, to: 16 },
    { id: 'L2', from: 12, to: 27 },
    { id: 'L3', from: 22, to: 37 },
    { id: 'L4', from: 33, to: 45 },
    { id: 'L5', from: 43, to: 55 },
  ];

  const FALLBACK_SNAKES = [
    { id: 'S1', from: 14, to: 6 },
    { id: 'S2', from: 24, to: 17 },
    { id: 'S3', from: 35, to: 26 },
    { id: 'S4', from: 48, to: 34 },
    { id: 'S5', from: 56, to: 44 },
    { id: 'S6', from: 59, to: 46 },
  ];

  const FALLBACK_ACTION_TILES = [5, 10, 15, 20, 25, 30, 36, 40, 47, 52, 57];
  const FALLBACK_MISSION_TILES = [7, 13, 19, 28, 32, 39, 49, 54];

  const FALLBACK_COLORS = [
    { id: 'red', hex: '#E53935' },
    { id: 'blue', hex: '#1E88E5' },
    { id: 'yellow', hex: '#F9A825' },
    { id: 'green', hex: '#2E7D32' },
    { id: 'purple', hex: '#8E24AA' },
    { id: 'orange', hex: '#FB8C00' },
  ];

  const FALLBACK_AVATARS = [
    { id: 'cat', emoji: '🐱' },
    { id: 'dog', emoji: '🐶' },
    { id: 'fox', emoji: '🦊' },
    { id: 'panda', emoji: '🐼' },
    { id: 'rabbit', emoji: '🐰' },
    { id: 'bear', emoji: '🐻' },
    { id: 'frog', emoji: '🐸' },
    { id: 'unicorn', emoji: '🦄' },
    { id: 'owl', emoji: '🦉' },
    { id: 'penguin', emoji: '🐧' },
    { id: 'rocket', emoji: '🚀' },
    { id: 'star', emoji: '⭐' },
  ];

  // Expressive snake color themes (S5 @ 56 and S6 @ 59 get extra dramatic styling)
  const SNAKE_THEMES = {
    S1: { body: '#16A34A', outline: '#14532D', spot: '#BBF7D0', belly: '#86EFAC', danger: false, waves: 2, amp: 24, flip: 1 },
    S2: { body: '#F97316', outline: '#9A3412', spot: '#FFEDD5', belly: '#FDBA74', danger: false, waves: 2, amp: 26, flip: -1 },
    S3: { body: '#0D9488', outline: '#115E59', spot: '#CCFBF1', belly: '#5EEAD4', danger: false, waves: 2, amp: 26, flip: 1 },
    S4: { body: '#9333EA', outline: '#581C87', spot: '#F3E8FF', belly: '#D8B4FE', danger: false, waves: 2, amp: 28, flip: -1 },
    S5: { body: '#DC2626', outline: '#7F1D1D', spot: '#FEF08A', belly: '#FCA5A5', danger: true, waves: 2, amp: 28, flip: 1 },
    S6: { body: '#BE123C', outline: '#4C0519', spot: '#FDE047', belly: '#FDA4AF', danger: true, waves: 3, amp: 27, flip: -1 },
  };

  // Non-overlapping sub-slots inside a tile (fractions of tile width & height)
  const SUB_SLOTS = {
    1: [[0, -0.02]],
    2: [[-0.25, -0.02], [0.25, -0.02]],
    3: [[-0.26, -0.18], [0.26, -0.18], [0, 0.21]],
    4: [[-0.26, -0.23], [0.26, -0.23], [-0.26, 0.21], [0.26, 0.21]],
    5: [[-0.325, -0.23], [0, -0.23], [0.325, -0.23], [-0.22, 0.21], [0.22, 0.21]],
    6: [[-0.325, -0.23], [0, -0.23], [0.325, -0.23], [-0.325, 0.21], [0, 0.21], [0.325, 0.21]],
  };

  function getEngine() {
    return global.SnakeGameEngine || {};
  }

  function clamp(value, min, max) {
    return Math.max(min, Math.min(max, value));
  }

  function createSvgEl(tag, attrs) {
    const el = document.createElementNS(SVG_NS, tag);
    if (attrs) {
      for (const [k, v] of Object.entries(attrs)) {
        el.setAttribute(k, String(v));
      }
    }
    return el;
  }

  function resolveTileToGrid(tile) {
    const engine = getEngine();
    const t = clamp(Math.round(Number(tile) || 1), 1, FALLBACK_TOTAL);
    if (typeof engine.tileToGrid === 'function') {
      return engine.tileToGrid(t);
    }
    const rowFromBottom = Math.floor((t - 1) / FALLBACK_COLS);
    const row = FALLBACK_ROWS - 1 - rowFromBottom;
    const posInRow = (t - 1) % FALLBACK_COLS;
    const col = rowFromBottom % 2 === 0 ? posInRow : FALLBACK_COLS - 1 - posInRow;
    return { col, row, rowFromBottom };
  }

  function resolveTileToPercent(tile) {
    const engine = getEngine();
    const t = clamp(Math.round(Number(tile) || 1), 1, FALLBACK_TOTAL);
    if (typeof engine.tileToPercent === 'function') {
      return engine.tileToPercent(t);
    }
    const { col, row } = resolveTileToGrid(t);
    return {
      x: (col + 0.5) * (100 / FALLBACK_COLS),
      y: (row + 0.5) * (100 / FALLBACK_ROWS),
    };
  }

  function tileToSvgCenter(tile) {
    const { col, row } = resolveTileToGrid(tile);
    return {
      x: (col + 0.5) * 100,
      y: (row + 0.5) * 100,
    };
  }

  function percentToTile(xPercent, yPercent) {
    const col = clamp(Math.floor(xPercent / 10), 0, FALLBACK_COLS - 1);
    const row = clamp(Math.floor(yPercent / (100 / FALLBACK_ROWS)), 0, FALLBACK_ROWS - 1);
    const rowFromBottom = FALLBACK_ROWS - 1 - row;
    const posInRow = rowFromBottom % 2 === 0 ? col : FALLBACK_COLS - 1 - col;
    return clamp(rowFromBottom * FALLBACK_COLS + posInRow + 1, 1, FALLBACK_TOTAL);
  }

  function resolveAvatarEmoji(avatar) {
    if (!avatar) return '🙂';
    if (typeof avatar === 'object') {
      if (avatar.emoji) return avatar.emoji;
      if (avatar.id) avatar = avatar.id;
    }
    const str = String(avatar).trim();
    if (!str) return '🙂';
    const avatars = getEngine().AVATARS || FALLBACK_AVATARS;
    const match = avatars.find((item) => item.id === str || item.emoji === str);
    return match ? match.emoji : str;
  }

  function resolvePlayerColor(color, index) {
    const palette = getEngine().PLAYER_COLORS || FALLBACK_COLORS;
    if (color && typeof color === 'object') {
      if (color.hex) return color.hex;
      if (color.id) color = color.id;
    }
    if (typeof color === 'string' && color.trim()) {
      const trimmed = color.trim();
      if (trimmed.startsWith('#') || trimmed.startsWith('rgb') || trimmed.startsWith('hsl')) {
        return trimmed;
      }
      const match = palette.find((c) => c.id === trimmed || c.name === trimmed);
      if (match) return match.hex;
    }
    const fallback = palette[index % palette.length];
    return fallback ? fallback.hex : '#1E88E5';
  }

  function waitMs(ms) {
    return new Promise((resolve) => setTimeout(resolve, ms));
  }

  class BoardRenderer {
    constructor(containerEl, callbacks) {
      if (!containerEl) {
        throw new Error('BoardRenderer requires a valid container element.');
      }

      this.containerEl = containerEl;
      this.callbacks = callbacks || {};
      this._state = null;
      this._destroyed = false;

      // DOM registries
      this._tileEls = new Map();
      this._tokenEls = new Map();

      // Active interaction states
      this._dragState = null;
      this._lastDragBroadcastAt = 0;
      this._hoveredTile = null;
      this._remoteDrags = new Map(); // playerId -> { xPercent, yPercent, timerId }
      this._animatingPlayers = new Map(); // playerId -> { cancelled: boolean }

      // Bound listeners for clean teardown
      this._boundPointerMove = this._onPointerMove.bind(this);
      this._boundPointerUp = this._onPointerUp.bind(this);
      this._boundWindowResize = this._syncBoardSize.bind(this);

      this._buildStaticBoard();
      this._initResizeObserver();
    }

    _getBoardConfig() {
      const engine = getEngine();
      return {
        cols: engine.BOARD_COLS || FALLBACK_COLS,
        rows: engine.BOARD_ROWS || FALLBACK_ROWS,
        total: engine.TOTAL_TILES || FALLBACK_TOTAL,
        ladders: engine.LADDERS || FALLBACK_LADDERS,
        snakes: engine.SNAKES || FALLBACK_SNAKES,
        actionTiles: new Set(engine.ACTION_TILES || FALLBACK_ACTION_TILES),
        missionTiles: new Set(engine.MISSION_TILES || FALLBACK_MISSION_TILES),
      };
    }

    _buildStaticBoard() {
      const cfg = this._getBoardConfig();
      const snakeByFrom = new Map(cfg.snakes.map((s) => [s.from, s]));

      this.containerEl.innerHTML = '';

      // Outer centered shell
      const shell = document.createElement('div');
      shell.className = 'board-whiteboard-shell';

      // Whiteboard card frame
      const frame = document.createElement('div');
      frame.className = 'board-frame';
      frame.dataset.boardLocked = 'true';

      // Exact 10:6 interactive surface
      const surface = document.createElement('div');
      surface.className = 'board-surface';

      // 1. Object-Locked Layer (Background, 60 Tiles, Directional Arrows, Ladders, Snakes)
      const lockedLayer = document.createElement('div');
      lockedLayer.className = 'board-locked-layer';
      lockedLayer.dataset.locked = 'true';
      lockedLayer.setAttribute('draggable', 'false');

      // 1a. 10x6 Tile Grid (visual top-to-bottom, left-to-right)
      const gridLayer = document.createElement('div');
      gridLayer.className = 'board-grid-layer';

      for (let row = 0; row < cfg.rows; row++) {
        const rowFromBottom = cfg.rows - 1 - row;
        const isLeftToRight = rowFromBottom % 2 === 0;

        for (let col = 0; col < cfg.cols; col++) {
          const posInRow = isLeftToRight ? col : cfg.cols - 1 - col;
          const tileNum = rowFromBottom * cfg.cols + posInRow + 1;

          const tileEl = document.createElement('div');
          tileEl.className = `board-tile row-tint-${rowFromBottom}`;
          if ((row + col) % 2 === 1) {
            tileEl.classList.add('is-alt');
          }
          tileEl.dataset.tile = String(tileNum);

          const isStart = tileNum === 1;
          const isFinish = tileNum === cfg.total;
          const isAction = cfg.actionTiles.has(tileNum);
          const isMission = cfg.missionTiles.has(tileNum);
          const snake = snakeByFrom.get(tileNum);
          const isDangerSnake = Boolean(snake && snake.from >= 56);

          if (isStart) tileEl.classList.add('is-start');
          if (isFinish) tileEl.classList.add('is-finish');
          if (isAction) tileEl.classList.add('is-action');
          if (isMission) tileEl.classList.add('is-mission');
          if (isDangerSnake) tileEl.classList.add('is-danger-snake');

          // Top-left tile number
          const numEl = document.createElement('span');
          numEl.className = 'board-tile-num';
          numEl.textContent = String(tileNum);
          tileEl.appendChild(numEl);

          // Subtle directional arrow indicator on top-right of normal/turn tiles
          if (tileNum < cfg.total) {
            const isRowEnd = tileNum % cfg.cols === 0;
            const dirEl = document.createElement('span');
            dirEl.className = 'board-tile-dir' + (isRowEnd ? ' is-turn' : '');
            dirEl.textContent = isRowEnd ? '↑' : isLeftToRight ? '→' : '←';
            tileEl.appendChild(dirEl);
          }

          // Special tile badges (Start & Finish stay on base tiles; Action & Mission elevate to hintsLayer above SVG)
          if (isStart) {
            const badge = document.createElement('span');
            badge.className = 'board-tile-badge badge-start';
            badge.textContent = 'START 起點';
            tileEl.appendChild(badge);
          } else if (isFinish) {
            const badge = document.createElement('span');
            badge.className = 'board-tile-badge badge-finish';
            badge.textContent = '🏆 終點 60';
            tileEl.appendChild(badge);
          }

          gridLayer.appendChild(tileEl);
          this._tileEls.set(tileNum, tileEl);
        }
      }

      lockedLayer.appendChild(gridLayer);

      // 1b. SVG Artwork Layer (S-path turn curves, 5 wooden ladders, 6 curved snakes)
      const svg = this._buildBoardSvg(cfg);
      lockedLayer.appendChild(svg);

      // 1c. Elevated Non-Interactive Badges & Destination Hints Layer (above SVG, still object-locked)
      const hintsLayer = document.createElement('div');
      hintsLayer.className = 'board-hints-layer';

      for (const actionTile of cfg.actionTiles) {
        const { col, row } = resolveTileToGrid(actionTile);
        const badge = document.createElement('span');
        badge.className = 'board-tile-badge badge-action';
        badge.dataset.tile = String(actionTile);
        badge.style.gridColumn = String(col + 1);
        badge.style.gridRow = String(row + 1);
        badge.innerHTML =
          '<span class="board-badge-icon">✨</span> <span class="board-badge-text">抽卡</span>';
        hintsLayer.appendChild(badge);
      }

      for (const missionTile of cfg.missionTiles) {
        const { col, row } = resolveTileToGrid(missionTile);
        const badge = document.createElement('span');
        badge.className = 'board-tile-badge badge-mission';
        badge.dataset.tile = String(missionTile);
        badge.style.gridColumn = String(col + 1);
        badge.style.gridRow = String(row + 1);
        badge.innerHTML =
          '<span class="board-badge-icon">🎯</span> <span class="board-badge-text">小任務</span>';
        hintsLayer.appendChild(badge);
      }

      for (const ladder of cfg.ladders) {
        const { col, row } = resolveTileToGrid(ladder.from);
        const hint = document.createElement('span');
        hint.className = 'board-tile-hint hint-ladder';
        hint.dataset.tile = String(ladder.from);
        hint.style.gridColumn = String(col + 1);
        hint.style.gridRow = String(row + 1);
        hint.textContent = `🪜→${ladder.to}`;
        hintsLayer.appendChild(hint);
      }
      for (const snake of cfg.snakes) {
        const { col, row } = resolveTileToGrid(snake.from);
        const isDangerSnake = snake.from >= 56;
        const hint = document.createElement('span');
        hint.className = 'board-tile-hint ' + (isDangerSnake ? 'hint-danger' : 'hint-snake');
        hint.dataset.tile = String(snake.from);
        hint.style.gridColumn = String(col + 1);
        hint.style.gridRow = String(row + 1);
        hint.textContent = isDangerSnake ? `⚠️↓${snake.to}` : `🐍↓${snake.to}`;
        hintsLayer.appendChild(hint);
      }
      lockedLayer.appendChild(hintsLayer);

      surface.appendChild(lockedLayer);

      // 2. Guided Move Path & Clickable Target Layer
      const targetLayer = document.createElement('div');
      targetLayer.className = 'board-target-layer';
      surface.appendChild(targetLayer);

      // 3. Interactive Draggable Player Tokens Layer
      const tokensLayer = document.createElement('div');
      tokensLayer.className = 'board-tokens-layer';
      surface.appendChild(tokensLayer);

      frame.appendChild(surface);

      // Unobtrusive bottom legend & Object Lock watermark
      const legend = document.createElement('div');
      legend.className = 'board-frame-legend';
      legend.innerHTML =
        '<span class="board-legend-item">🪜 梯子前進</span>' +
        '<span class="board-legend-item">🐍 蛇滑退</span>' +
        '<span class="board-legend-item">✨ 功能抽卡</span>' +
        '<span class="board-legend-item">🎯 小任務</span>' +
        '<span class="board-legend-item">🎯 剛好第60格獲勝</span>';
      frame.appendChild(legend);

      const lockMark = document.createElement('div');
      lockMark.className = 'board-lock-watermark';
      lockMark.textContent = '🔒 底圖與蛇梯已鎖定';
      frame.appendChild(lockMark);

      shell.appendChild(frame);
      this.containerEl.appendChild(shell);

      // Save key DOM references
      this._shellEl = shell;
      this._frameEl = frame;
      this._surfaceEl = surface;
      this._lockedLayerEl = lockedLayer;
      this._targetLayerEl = targetLayer;
      this._tokensLayerEl = tokensLayer;
      this._lockMarkEl = lockMark;
    }

    _buildBoardSvg(cfg) {
      const svg = createSvgEl('svg', {
        class: 'board-svg-layer',
        viewBox: '0 0 1000 600',
        preserveAspectRatio: 'none',
        'aria-hidden': 'true',
      });

      // Shared SVG defs (drop shadows & gradients)
      const defs = createSvgEl('defs');

      const ladderShadow = createSvgEl('filter', {
        id: 'board-ladder-shadow',
        x: '-15%',
        y: '-15%',
        width: '130%',
        height: '130%',
      });
      ladderShadow.appendChild(
        createSvgEl('feDropShadow', {
          dx: '1.5',
          dy: '3',
          stdDeviation: '2.2',
          'flood-color': '#0f172a',
          'flood-opacity': '0.22',
        })
      );
      defs.appendChild(ladderShadow);

      const snakeShadow = createSvgEl('filter', {
        id: 'board-snake-shadow',
        x: '-18%',
        y: '-18%',
        width: '136%',
        height: '136%',
      });
      snakeShadow.appendChild(
        createSvgEl('feDropShadow', {
          dx: '1.5',
          dy: '3.5',
          stdDeviation: '2.6',
          'flood-color': '#0f172a',
          'flood-opacity': '0.25',
        })
      );
      defs.appendChild(snakeShadow);

      svg.appendChild(defs);

      // Group 1: Subtle S-path row-turn flow connectors (10->11, 20->21, ..., 50->51)
      const flowGroup = createSvgEl('g', { class: 'svg-flow-arrows' });
      const turnStarts = [10, 20, 30, 40, 50];
      for (const fromTile of turnStarts) {
        const toTile = fromTile + 1;
        const p1 = tileToSvgCenter(fromTile);
        const p2 = tileToSvgCenter(toTile);
        const onRightEdge = p1.x > 500;
        const edgeX = onRightEdge ? 986 : 14;
        const ctrlX = onRightEdge ? 997 : 3;
        const startY = p1.y - 16;
        const endY = p2.y + 16;

        flowGroup.appendChild(
          createSvgEl('path', {
            d: `M ${edgeX} ${startY} Q ${ctrlX} ${(startY + endY) / 2} ${edgeX} ${endY}`,
            fill: 'none',
            stroke: 'rgba(100, 116, 139, 0.45)',
            'stroke-width': '2.4',
            'stroke-linecap': 'round',
            'stroke-dasharray': '4 4',
          })
        );

        // Small upward arrowhead at endY
        flowGroup.appendChild(
          createSvgEl('polygon', {
            points: `${edgeX},${endY - 5} ${edgeX - 4.5},${endY + 3} ${edgeX + 4.5},${endY + 3}`,
            fill: 'rgba(100, 116, 139, 0.6)',
          })
        );
      }
      svg.appendChild(flowGroup);

      // Group 2: 5 Custom Wooden Ladders
      const laddersGroup = createSvgEl('g', {
        class: 'svg-ladders',
        filter: 'url(#board-ladder-shadow)',
      });
      for (const ladder of cfg.ladders) {
        laddersGroup.appendChild(this._createLadderSvgGroup(ladder));
      }
      svg.appendChild(laddersGroup);

      // Group 3: 6 Expressive Curved Snakes
      const snakesGroup = createSvgEl('g', {
        class: 'svg-snakes',
        filter: 'url(#board-snake-shadow)',
      });
      for (const snake of cfg.snakes) {
        snakesGroup.appendChild(this._createSnakeSvgGroup(snake));
      }
      svg.appendChild(snakesGroup);

      return svg;
    }

    _createLadderSvgGroup(ladder) {
      const g = createSvgEl('g', { 'data-ladder-id': ladder.id });
      const rawStart = tileToSvgCenter(ladder.from);
      const rawEnd = tileToSvgCenter(ladder.to);

      // Slightly bias downward/right from tile center so top-left tile numbers stay 100% clear
      const sx = rawStart.x + 2;
      const sy = rawStart.y + 6;
      const ex = rawEnd.x + 2;
      const ey = rawEnd.y + 4;

      const dx = ex - sx;
      const dy = ey - sy;
      const len = Math.hypot(dx, dy) || 1;
      const ux = dx / len;
      const uy = dy / len;
      const nx = -uy;
      const ny = ux;

      // Trim endpoints slightly inside the tiles
      const trim = 10;
      const x1 = sx + ux * trim;
      const y1 = sy + uy * trim;
      const x2 = ex - ux * trim;
      const y2 = ey - uy * trim;

      const halfWidth = 10.5;
      const rail1Start = { x: x1 + nx * halfWidth, y: y1 + ny * halfWidth };
      const rail1End = { x: x2 + nx * halfWidth, y: y2 + ny * halfWidth };
      const rail2Start = { x: x1 - nx * halfWidth, y: y1 - ny * halfWidth };
      const rail2End = { x: x2 - nx * halfWidth, y: y2 - ny * halfWidth };

      // Anchor markers (bottom emerald climb ring, top warm gold cap)
      g.appendChild(
        createSvgEl('circle', {
          cx: sx.toFixed(1),
          cy: sy.toFixed(1),
          r: '7',
          fill: 'rgba(254, 243, 199, 0.9)',
          stroke: '#B45309',
          'stroke-width': '2',
        })
      );
      g.appendChild(
        createSvgEl('circle', {
          cx: ex.toFixed(1),
          cy: ey.toFixed(1),
          r: '6',
          fill: 'rgba(253, 224, 71, 0.92)',
          stroke: '#B45309',
          'stroke-width': '2',
        })
      );

      // Evenly spaced rungs perpendicular to rails
      const usableLen = Math.max(24, len - trim * 2);
      const rungCount = Math.max(4, Math.round(usableLen / 24));
      for (let i = 1; i < rungCount; i++) {
        const t = i / rungCount;
        const cx = x1 + (x2 - x1) * t;
        const cy = y1 + (y2 - y1) * t;
        const rx1 = cx + nx * (halfWidth - 0.5);
        const ry1 = cy + ny * (halfWidth - 0.5);
        const rx2 = cx - nx * (halfWidth - 0.5);
        const ry2 = cy - ny * (halfWidth - 0.5);

        // Dark wood outline
        g.appendChild(
          createSvgEl('line', {
            x1: rx1.toFixed(1),
            y1: ry1.toFixed(1),
            x2: rx2.toFixed(1),
            y2: ry2.toFixed(1),
            stroke: '#78350F',
            'stroke-width': '5.4',
            'stroke-linecap': 'round',
          })
        );
        // Warm golden wood fill
        g.appendChild(
          createSvgEl('line', {
            x1: rx1.toFixed(1),
            y1: ry1.toFixed(1),
            x2: rx2.toFixed(1),
            y2: ry2.toFixed(1),
            stroke: '#F59E0B',
            'stroke-width': '3.2',
            'stroke-linecap': 'round',
          })
        );
        // Specular highlight
        g.appendChild(
          createSvgEl('line', {
            x1: rx1.toFixed(1),
            y1: ry1.toFixed(1),
            x2: rx2.toFixed(1),
            y2: ry2.toFixed(1),
            stroke: '#FEF3C7',
            'stroke-width': '1',
            'stroke-linecap': 'round',
            opacity: '0.8',
          })
        );
      }

      // Two parallel wooden rails (layered outline -> fill -> highlight)
      const rails = [
        [rail1Start, rail1End],
        [rail2Start, rail2End],
      ];
      for (const [rStart, rEnd] of rails) {
        g.appendChild(
          createSvgEl('line', {
            x1: rStart.x.toFixed(1),
            y1: rStart.y.toFixed(1),
            x2: rEnd.x.toFixed(1),
            y2: rEnd.y.toFixed(1),
            stroke: '#78350F',
            'stroke-width': '6.8',
            'stroke-linecap': 'round',
          })
        );
        g.appendChild(
          createSvgEl('line', {
            x1: rStart.x.toFixed(1),
            y1: rStart.y.toFixed(1),
            x2: rEnd.x.toFixed(1),
            y2: rEnd.y.toFixed(1),
            stroke: '#D97706',
            'stroke-width': '4.2',
            'stroke-linecap': 'round',
          })
        );
        g.appendChild(
          createSvgEl('line', {
            x1: rStart.x.toFixed(1),
            y1: rStart.y.toFixed(1),
            x2: rEnd.x.toFixed(1),
            y2: rEnd.y.toFixed(1),
            stroke: '#FDE68A',
            'stroke-width': '1.3',
            'stroke-linecap': 'round',
            opacity: '0.78',
          })
        );
      }

      return g;
    }

    _createSnakeSvgGroup(snake) {
      const g = createSvgEl('g', { 'data-snake-id': snake.id });
      const theme = SNAKE_THEMES[snake.id] || {
        body: '#16A34A',
        outline: '#14532D',
        spot: '#BBF7D0',
        belly: '#86EFAC',
        danger: snake.from >= 56,
        waves: 2,
        amp: 25,
        flip: 1,
      };

      const rawHead = tileToSvgCenter(snake.from);
      const rawTail = tileToSvgCenter(snake.to);

      // Keep snake head slightly centered-right so top-left tile number is never hidden
      const hx = rawHead.x + 4;
      const hy = rawHead.y + 4;
      const tx = rawTail.x + 2;
      const ty = rawTail.y + 8;

      const dx = tx - hx;
      const dy = ty - hy;
      const len = Math.hypot(dx, dy) || 1;
      const ux = dx / len;
      const uy = dy / len;
      const nx = -uy;
      const ny = ux;

      const waves = len > 250 ? 3 : theme.waves;
      const amp = theme.amp * theme.flip;
      const samples = 52;
      const centerPts = [];

      for (let i = 0; i <= samples; i++) {
        const t = i / samples;
        // Smooth S-wave with gentle taper near head & tail
        const wave = Math.sin(t * Math.PI * waves) * amp * Math.pow(Math.sin(t * Math.PI), 0.35);
        centerPts.push({
          x: hx + dx * t + nx * wave,
          y: hy + dy * t + ny * wave,
          t,
        });
      }

      // Compute tapered ribbon edges from head neck (thick) down to pointed tail tip
      const maxRadius = theme.danger ? 9.2 : 8.0;
      const leftPts = [];
      const rightPts = [];

      for (let i = 0; i <= samples; i++) {
        const prev = centerPts[Math.max(0, i - 1)];
        const next = centerPts[Math.min(samples, i + 1)];
        const tdx = next.x - prev.x;
        const tdy = next.y - prev.y;
        const tlen = Math.hypot(tdx, tdy) || 1;
        const pnx = -tdy / tlen;
        const pny = tdx / tlen;

        const t = centerPts[i].t;
        // Slight neck pinch at t=0, full body around t=0.18, smooth taper to 1.4px tail tip
        const neckBoost = t < 0.1 ? 0.85 + t * 1.5 : 1;
        const radius = Math.max(1.3, maxRadius * neckBoost * (1 - 0.84 * Math.pow(t, 1.35)));

        leftPts.push({
          x: centerPts[i].x + pnx * radius,
          y: centerPts[i].y + pny * radius,
        });
        rightPts.push({
          x: centerPts[i].x - pnx * radius,
          y: centerPts[i].y - pny * radius,
        });
      }

      // Build closed ribbon path for tapered body
      let bodyD = `M ${leftPts[0].x.toFixed(1)} ${leftPts[0].y.toFixed(1)}`;
      for (let i = 1; i < leftPts.length; i++) {
        bodyD += ` L ${leftPts[i].x.toFixed(1)} ${leftPts[i].y.toFixed(1)}`;
      }
      for (let i = rightPts.length - 1; i >= 0; i--) {
        bodyD += ` L ${rightPts[i].x.toFixed(1)} ${rightPts[i].y.toFixed(1)}`;
      }
      bodyD += ' Z';

      // Centerline path for subtle glossy highlight
      let spineD = `M ${centerPts[2].x.toFixed(1)} ${centerPts[2].y.toFixed(1)}`;
      for (let i = 3; i < centerPts.length - 4; i++) {
        spineD += ` L ${centerPts[i].x.toFixed(1)} ${centerPts[i].y.toFixed(1)}`;
      }

      // Draw tapered body
      g.appendChild(
        createSvgEl('path', {
          d: bodyD,
          fill: theme.body,
          stroke: theme.outline,
          'stroke-width': '2.3',
          'stroke-linejoin': 'round',
        })
      );

      // Subtle glossy highlight along spine
      g.appendChild(
        createSvgEl('path', {
          d: spineD,
          fill: 'none',
          stroke: theme.belly,
          'stroke-width': '2.2',
          'stroke-linecap': 'round',
          opacity: '0.45',
        })
      );

      // Decorative scales/spots along body
      const spotCount = len > 250 ? 11 : 6;
      for (let i = 1; i <= spotCount; i++) {
        const idx = Math.round((i / (spotCount + 1.4)) * samples);
        const pt = centerPts[clamp(idx, 3, samples - 5)];
        const prev = centerPts[Math.max(0, idx - 1)];
        const next = centerPts[Math.min(samples, idx + 1)];
        const angleDeg = (Math.atan2(next.y - prev.y, next.x - prev.x) * 180) / Math.PI;
        const scaleR = Math.max(2.1, (1 - pt.t * 0.68) * (theme.danger ? 4.3 : 3.7));

        if (theme.danger) {
          // Dramatic diamond scales on 56 & 59 danger snakes
          g.appendChild(
            createSvgEl('rect', {
              x: (pt.x - scaleR).toFixed(1),
              y: (pt.y - scaleR).toFixed(1),
              width: (scaleR * 2).toFixed(1),
              height: (scaleR * 2).toFixed(1),
              rx: '1.2',
              fill: theme.spot,
              opacity: '0.88',
              transform: `rotate(${(angleDeg + 45).toFixed(1)} ${pt.x.toFixed(1)} ${pt.y.toFixed(1)})`,
            })
          );
        } else {
          g.appendChild(
            createSvgEl('ellipse', {
              cx: pt.x.toFixed(1),
              cy: pt.y.toFixed(1),
              rx: (scaleR * 1.15).toFixed(1),
              ry: (scaleR * 0.78).toFixed(1),
              fill: theme.spot,
              opacity: '0.82',
              transform: `rotate(${angleDeg.toFixed(1)} ${pt.x.toFixed(1)} ${pt.y.toFixed(1)})`,
            })
          );
        }
      }

      // Expressive Snake Head oriented opposite the neck direction
      const neckPt = centerPts[3];
      const headAngleRad = Math.atan2(hy - neckPt.y, hx - neckPt.x);
      const headAngleDeg = (headAngleRad * 180) / Math.PI;

      const headGroup = createSvgEl('g', {
        transform: `translate(${hx.toFixed(1)} ${hy.toFixed(1)}) rotate(${headAngleDeg.toFixed(1)})`,
      });

      // Forked playful red tongue sticking out forward (+x in local head coords)
      headGroup.appendChild(
        createSvgEl('path', {
          d: 'M 11 0 L 18.5 0 M 18.5 0 L 22.5 -3.2 M 18.5 0 L 22.5 3.2',
          fill: 'none',
          stroke: '#EF4444',
          'stroke-width': '1.9',
          'stroke-linecap': 'round',
        })
      );

      // Head shape (cute rounded teardrop/oval)
      const headRx = theme.danger ? 12.8 : 11.4;
      const headRy = theme.danger ? 10.2 : 9.2;
      headGroup.appendChild(
        createSvgEl('ellipse', {
          cx: '1',
          cy: '0',
          rx: String(headRx),
          ry: String(headRy),
          fill: theme.body,
          stroke: theme.outline,
          'stroke-width': '2.3',
        })
      );

      // Cute eyes
      const eyePositions = [
        { cx: 3.5, cy: -4.2 },
        { cx: 3.5, cy: 4.2 },
      ];
      for (const ep of eyePositions) {
        headGroup.appendChild(
          createSvgEl('circle', {
            cx: String(ep.cx),
            cy: String(ep.cy),
            r: '3.2',
            fill: '#FFFFFF',
            stroke: theme.outline,
            'stroke-width': '0.9',
          })
        );
        headGroup.appendChild(
          createSvgEl('circle', {
            cx: String(ep.cx + 1.0),
            cy: String(ep.cy),
            r: '1.6',
            fill: '#0F172A',
          })
        );
        headGroup.appendChild(
          createSvgEl('circle', {
            cx: String(ep.cx + 1.5),
            cy: String(ep.cy - 0.8),
            r: '0.6',
            fill: '#FFFFFF',
          })
        );
      }

      // Mischievous angled brows on 56 & 59 danger snakes
      if (theme.danger) {
        headGroup.appendChild(
          createSvgEl('line', {
            x1: '1.5',
            y1: '-7.5',
            x2: '6.5',
            y2: '-5.2',
            stroke: '#450A0A',
            'stroke-width': '1.8',
            'stroke-linecap': 'round',
          })
        );
        headGroup.appendChild(
          createSvgEl('line', {
            x1: '1.5',
            y1: '7.5',
            x2: '6.5',
            y2: '5.2',
            stroke: '#450A0A',
            'stroke-width': '1.8',
            'stroke-linecap': 'round',
          })
        );
      }

      g.appendChild(headGroup);

      // Subtle danger halo ring on 56 & 59 snake heads
      if (theme.danger) {
        g.appendChild(
          createSvgEl('circle', {
            cx: hx.toFixed(1),
            cy: hy.toFixed(1),
            r: '16.5',
            fill: 'none',
            stroke: 'rgba(220, 38, 38, 0.42)',
            'stroke-width': '2',
            'stroke-dasharray': '4 3',
          })
        );
      }

      return g;
    }

    _initResizeObserver() {
      if (typeof ResizeObserver === 'function') {
        this._resizeObserver = new ResizeObserver(() => {
          this._syncBoardSize();
        });
        this._resizeObserver.observe(this._shellEl);
      }
      global.addEventListener('resize', this._boundWindowResize);
      // Initial pass after layout settles
      requestAnimationFrame(() => this._syncBoardSize());
    }

    _syncBoardSize() {
      if (this._destroyed || !this._shellEl || !this._frameEl || !this._surfaceEl) return;

      const shellW = this._shellEl.clientWidth;
      const shellH = this._shellEl.clientHeight;

      if (shellW > 120 && shellH > 120) {
        const frameStyle = global.getComputedStyle(this._frameEl);
        const chromeW =
          (parseFloat(frameStyle.paddingLeft) || 0) +
          (parseFloat(frameStyle.paddingRight) || 0) +
          (parseFloat(frameStyle.borderLeftWidth) || 0) +
          (parseFloat(frameStyle.borderRightWidth) || 0);
        const chromeH =
          (parseFloat(frameStyle.paddingTop) || 0) +
          (parseFloat(frameStyle.paddingBottom) || 0) +
          (parseFloat(frameStyle.borderTopWidth) || 0) +
          (parseFloat(frameStyle.borderBottomWidth) || 0);

        const shellStyle = global.getComputedStyle(this._shellEl);
        const padW =
          (parseFloat(shellStyle.paddingLeft) || 0) +
          (parseFloat(shellStyle.paddingRight) || 0);
        const padH =
          (parseFloat(shellStyle.paddingTop) || 0) +
          (parseFloat(shellStyle.paddingBottom) || 0);

        const availW = Math.max(240, shellW - padW);
        const availH = Math.max(160, shellH - padH);
        const ratio = 10 / 6;

        const maxSurfW = Math.max(200, availW - chromeW);
        const maxSurfH = Math.max(120, availH - chromeH);

        const surfW = Math.min(maxSurfW, maxSurfH * ratio);
        const surfH = surfW / ratio;

        this._frameEl.style.width = `${Math.floor(surfW + chromeW)}px`;
        this._frameEl.style.height = `${Math.floor(surfH + chromeH)}px`;
        this._frameEl.style.setProperty('--tile-size', `${(surfW / 10).toFixed(2)}px`);
      } else {
        this._frameEl.style.width = '';
        this._frameEl.style.height = '';
        const surfRect = this._surfaceEl.getBoundingClientRect();
        if (surfRect.width > 100) {
          this._frameEl.style.setProperty('--tile-size', `${(surfRect.width / 10).toFixed(2)}px`);
        }
      }
    }

    /**
     * Idempotent state render: updates lock state, guided target highlight, and all player tokens.
     */
    render(state) {
      if (this._destroyed || !state) return;
      this._state = state;

      // Sync object lock indicator
      const isLocked = state.boardLocked !== false;
      this._frameEl.dataset.boardLocked = String(isLocked);
      this._lockedLayerEl.dataset.locked = String(isLocked);
      if (this._lockMarkEl) {
        this._lockMarkEl.textContent = isLocked ? '🔒 底圖與蛇梯已鎖定' : '🔓 底圖已解鎖';
      }

      this._renderTargetOverlay(state);
      this._renderTokens(state);
    }

    _renderTargetOverlay(state) {
      this._targetLayerEl.innerHTML = '';

      if (state.phase !== 'playing' || state.turnStage !== 'waiting_move' || !state.pendingMove) {
        return;
      }

      const pm = state.pendingMove;
      const path = Array.isArray(pm.path) ? pm.path : [];
      const fromTile = Number(pm.from) || 1;
      const landingTile = Number(pm.landingTile || (path.length ? path[path.length - 1] : fromTile));
      const bounced = Boolean(pm.bounced);

      // Draw dotted SVG guide path connecting fromTile -> ... -> landingTile
      const fullRoute = [fromTile, ...path];
      const bouncePeakIdx = bounced ? path.indexOf(60) : -1;
      if (fullRoute.length >= 2) {
        const pathSvg = createSvgEl('svg', {
          class: 'board-path-svg',
          viewBox: '0 0 1000 600',
          preserveAspectRatio: 'none',
        });

        if (bounced && bouncePeakIdx >= 0) {
          // Split forward leg (blue, shifted slightly up) & return leg (amber, shifted slightly down)
          const forwardRoute = fullRoute.slice(0, bouncePeakIdx + 2);
          const returnRoute = fullRoute.slice(bouncePeakIdx + 1);

          if (forwardRoute.length >= 2) {
            const fwdPts = forwardRoute.map((tile) => {
              const pt = tileToSvgCenter(tile);
              return `${pt.x.toFixed(1)},${(pt.y - 6).toFixed(1)}`;
            });
            pathSvg.appendChild(
              createSvgEl('polyline', {
                points: fwdPts.join(' '),
                class: 'board-path-line',
              })
            );
          }

          if (returnRoute.length >= 2) {
            const retPts = returnRoute.map((tile) => {
              const pt = tileToSvgCenter(tile);
              return `${pt.x.toFixed(1)},${(pt.y + 8).toFixed(1)}`;
            });
            pathSvg.appendChild(
              createSvgEl('polyline', {
                points: retPts.join(' '),
                class: 'board-path-line is-bounced',
              })
            );
          }
        } else {
          const points = fullRoute.map((tile) => {
            const pt = tileToSvgCenter(tile);
            return `${pt.x.toFixed(1)},${pt.y.toFixed(1)}`;
          });
          pathSvg.appendChild(
            createSvgEl('polyline', {
              points: points.join(' '),
              class: 'board-path-line' + (bounced ? ' is-bounced' : ''),
            })
          );
        }

        this._targetLayerEl.appendChild(pathSvg);
      }

      // Track tiles visited in both forward & return legs so bounce-back dots never stack
      const returnTiles = new Set(
        bounced && bouncePeakIdx >= 0 ? path.slice(bouncePeakIdx + 1) : []
      );
      const stepDelayMs = path.length > 0 ? Math.min(45, Math.floor(380 / path.length)) : 45;

      // Draw numbered stepping-stone breadcrumbs along path (handles up to 18+ steps cleanly)
      path.forEach((tile, idx) => {
        const isLast = idx === path.length - 1;
        const isPeak = bounced && idx === bouncePeakIdx && !isLast;
        const isAfterBounce = bounced && bouncePeakIdx >= 0 && idx > bouncePeakIdx;

        // Leave the landing tile itself clean for the glowing target highlight ring
        if ((isLast && !isPeak) || (tile === landingTile && !isPeak)) return;

        const pct = resolveTileToPercent(tile);
        let topPct = pct.y;
        if (bounced && !isPeak && returnTiles.has(tile)) {
          // Separate forward vs. rebound step markers vertically on revisited tiles
          topPct = isAfterBounce ? pct.y + 2.5 : pct.y - 2.3;
        }

        const stepNum = idx + 1;
        const dot = document.createElement('div');
        dot.className = 'board-path-dot';
        if (isPeak) {
          dot.classList.add('is-bounce-peak');
          dot.textContent = '↩️ 60 彈回';
        } else {
          if (isAfterBounce) dot.classList.add('is-bounce-step');
          if (stepNum >= 10) dot.classList.add('is-two-digit');
          dot.textContent = String(stepNum);
        }
        dot.style.left = `${pct.x}%`;
        dot.style.top = `${topPct}%`;
        dot.style.animationDelay = `${idx * stepDelayMs}ms`;
        this._targetLayerEl.appendChild(dot);
      });

      // Clickable glowing target hotspot on landingTile
      const grid = resolveTileToGrid(landingTile);
      const hotspot = document.createElement('button');
      hotspot.type = 'button';
      hotspot.className = 'board-target-hotspot' + (bounced ? ' is-bounced' : '');
      hotspot.style.left = `${grid.col * 10}%`;
      hotspot.style.top = `${grid.row * (100 / 6)}%`;
      hotspot.dataset.targetTile = String(landingTile);
      hotspot.setAttribute('aria-label', `移動到第 ${landingTile} 格`);

      // Smart tooltip alignment so it never clips outside the board edges
      if (grid.row === 0) hotspot.classList.add('tooltip-below');
      if (grid.col <= 1) hotspot.classList.add('tooltip-left');
      else if (grid.col >= 8) hotspot.classList.add('tooltip-right');

      const tooltip = document.createElement('span');
      tooltip.className = 'board-target-tooltip';
      tooltip.textContent = bounced
        ? `↩️ 彈回第 ${landingTile} 格・點此或拖曳至此`
        : `點此或拖曳棋子至此 (#${landingTile})`;
      hotspot.appendChild(tooltip);

      hotspot.addEventListener('click', (e) => {
        e.stopPropagation();
        if (typeof this.callbacks.onTargetTileClick === 'function') {
          this.callbacks.onTargetTileClick(landingTile);
        } else if (typeof this.callbacks.onTileClick === 'function') {
          this.callbacks.onTileClick(landingTile);
        }
      });

      this._targetLayerEl.appendChild(hotspot);
    }

    _computeTokenSlotPercent(player, playersByTile) {
      const tile = clamp(Number(player.position) || 1, 1, FALLBACK_TOTAL);
      const group = playersByTile.get(tile) || [player];
      const count = clamp(group.length, 1, 6);
      const idxInGroup = Math.max(0, group.findIndex((p) => p.id === player.id));
      const slots = SUB_SLOTS[count] || SUB_SLOTS[6];
      const slot = slots[idxInGroup % slots.length];
      const center = resolveTileToPercent(tile);

      return {
        x: center.x + slot[0] * 10,
        y: center.y + slot[1] * (100 / 6),
      };
    }

    _renderTokens(state) {
      const players = Array.isArray(state.players) ? state.players : [];
      const activeIds = new Set(players.map((p) => p.id));

      // Remove tokens for players who left
      for (const [id, el] of this._tokenEls.entries()) {
        if (!activeIds.has(id)) {
          el.remove();
          this._tokenEls.delete(id);
        }
      }

      // Group players by tile so up to 6 share distinct 3x2 sub-slots without overlapping
      const playersByTile = new Map();
      for (const player of players) {
        const tile = clamp(Number(player.position) || 1, 1, FALLBACK_TOTAL);
        if (!playersByTile.has(tile)) playersByTile.set(tile, []);
        playersByTile.get(tile).push(player);
      }

      const currentPlayer =
        state.phase === 'playing' && players[state.currentTurnIndex]
          ? players[state.currentTurnIndex]
          : null;

      players.forEach((player, index) => {
        let tokenEl = this._tokenEls.get(player.id);
        if (!tokenEl) {
          tokenEl = this._createTokenElement(player.id);
          this._tokensLayerEl.appendChild(tokenEl);
          this._tokenEls.set(player.id, tokenEl);
        }

        const colorHex = resolvePlayerColor(player.color, index);
        const avatarEmoji = resolveAvatarEmoji(player.avatar);
        const isCurrentTurn = Boolean(currentPlayer && currentPlayer.id === player.id);
        const isWinner = Boolean(state.phase === 'finished' && state.winnerId === player.id);

        const tileNum = clamp(Number(player.position) || 1, 1, FALLBACK_TOTAL);
        const tileGroup = playersByTile.get(tileNum) || [player];
        const isCrowded = tileGroup.length >= 4;

        tokenEl.style.setProperty('--token-color', colorHex);
        tokenEl.dataset.tile = String(tileNum);
        tokenEl.classList.toggle('is-current-turn', isCurrentTurn);
        tokenEl.classList.toggle('is-frozen', Boolean(player.frozen));
        tokenEl.classList.toggle('is-crowded', isCrowded);
        tokenEl.title = `${player.name || '玩家'}（第 ${player.position || 1} 格）— 可拖曳移動`;

        const avatarEl = tokenEl.querySelector('.board-token-avatar');
        if (avatarEl && avatarEl.textContent !== avatarEmoji) {
          avatarEl.textContent = avatarEmoji;
        }

        const labelEl = tokenEl.querySelector('.board-token-label');
        const displayName = (player.name || `玩家${index + 1}`).trim();
        if (labelEl && labelEl.textContent !== displayName) {
          labelEl.textContent = displayName;
        }

        // Update mini status badges (multiplier, choose-dice, amulet, frozen, hitchhike)
        const badgesEl = tokenEl.querySelector('.board-token-badges');
        if (badgesEl) {
          badgesEl.innerHTML = '';
          if (Number(player.diceMultiplier) > 1) {
            const b = document.createElement('span');
            b.className = 'board-token-mini-badge badge-multiplier';
            b.textContent = `×${player.diceMultiplier}`;
            badgesEl.appendChild(b);
          }
          if (player.canChooseDice === true) {
            const b = document.createElement('span');
            b.className = 'board-token-mini-badge badge-choose-dice';
            b.textContent = '🎯';
            badgesEl.appendChild(b);
          }
          if (player.amulets > 0) {
            const b = document.createElement('span');
            b.className = 'board-token-mini-badge badge-amulet';
            b.textContent = player.amulets > 1 ? `🛡️${player.amulets}` : '🛡️';
            badgesEl.appendChild(b);
          }
          if (player.frozen) {
            const b = document.createElement('span');
            b.className = 'board-token-mini-badge badge-frozen';
            b.textContent = '❄️';
            badgesEl.appendChild(b);
          }
          if (player.hitchhikeTargetId) {
            const b = document.createElement('span');
            b.className = 'board-token-mini-badge badge-hitch';
            b.textContent = '🚗';
            badgesEl.appendChild(b);
          }
        }

        // Winner crown indicator
        let crownEl = tokenEl.querySelector('.board-token-crown');
        if (isWinner && !crownEl) {
          crownEl = document.createElement('span');
          crownEl.className = 'board-token-crown';
          crownEl.textContent = '👑';
          tokenEl.appendChild(crownEl);
        } else if (!isWinner && crownEl) {
          crownEl.remove();
        }

        // Position token unless currently controlled by local drag, remote drag, or path animation
        const isLocallyDragging = Boolean(this._dragState && this._dragState.playerId === player.id);
        const isRemotelyDragging = this._remoteDrags.has(player.id);
        const isAnimating = this._animatingPlayers.has(player.id);

        if (!isLocallyDragging && !isRemotelyDragging && !isAnimating) {
          const pos = this._computeTokenSlotPercent(player, playersByTile);
          tokenEl.style.left = `${pos.x.toFixed(3)}%`;
          tokenEl.style.top = `${pos.y.toFixed(3)}%`;
        }
      });
    }

    _createTokenElement(playerId) {
      const tokenEl = document.createElement('div');
      tokenEl.className = 'board-token';
      tokenEl.dataset.playerId = String(playerId);
      tokenEl.setAttribute('role', 'button');
      tokenEl.setAttribute('tabindex', '0');

      const halo = document.createElement('div');
      halo.className = 'board-token-halo';
      tokenEl.appendChild(halo);

      const disc = document.createElement('div');
      disc.className = 'board-token-disc';

      const avatar = document.createElement('span');
      avatar.className = 'board-token-avatar';
      disc.appendChild(avatar);
      tokenEl.appendChild(disc);

      const badges = document.createElement('div');
      badges.className = 'board-token-badges';
      tokenEl.appendChild(badges);

      const label = document.createElement('div');
      label.className = 'board-token-label';
      tokenEl.appendChild(label);

      tokenEl.addEventListener('pointerdown', (e) => this._onTokenPointerDown(e, playerId, tokenEl));
      return tokenEl;
    }

    /* ======================================================================
       Pointer Events Drag-and-Drop (Smooth Mouse + Touch Support)
       ====================================================================== */

    _clientToBoardPercent(clientX, clientY) {
      const rect = this._surfaceEl.getBoundingClientRect();
      if (!rect.width || !rect.height) return { xPercent: 5, yPercent: 91.6 };
      const xPercent = clamp(((clientX - rect.left) / rect.width) * 100, 0, 100);
      const yPercent = clamp(((clientY - rect.top) / rect.height) * 100, 0, 100);
      return { xPercent, yPercent };
    }

    _setHoveredTile(tile) {
      if (this._hoveredTile === tile) return;

      if (this._hoveredTile !== null) {
        const prevEl = this._tileEls.get(this._hoveredTile);
        if (prevEl) {
          prevEl.classList.remove('is-drag-hover', 'is-drag-hover-valid');
        }
      }

      this._hoveredTile = tile;

      if (tile !== null) {
        const nextEl = this._tileEls.get(tile);
        if (nextEl) {
          const isValidTarget = Boolean(
            this._state &&
              this._state.turnStage === 'waiting_move' &&
              this._state.pendingMove &&
              Number(this._state.pendingMove.landingTile) === tile
          );
          nextEl.classList.add('is-drag-hover');
          if (isValidTarget) nextEl.classList.add('is-drag-hover-valid');
        }
      }
    }

    _onTokenPointerDown(e, playerId, tokenEl) {
      if (this._destroyed) return;
      if (e.pointerType === 'mouse' && e.button !== 0) return;

      e.preventDefault();
      e.stopPropagation();

      // Cancel any running animation on this token so drag feels instant
      const anim = this._animatingPlayers.get(playerId);
      if (anim) {
        anim.cancelled = true;
        this._animatingPlayers.delete(playerId);
      }

      try {
        tokenEl.setPointerCapture(e.pointerId);
      } catch (_) {
        // Ignore if synthetic event lacks active pointer capture
      }

      const { xPercent, yPercent } = this._clientToBoardPercent(e.clientX, e.clientY);
      const startTile = Number(tokenEl.dataset.tile) || 1;

      this._dragState = {
        playerId,
        tokenEl,
        pointerId: e.pointerId,
        startClientX: e.clientX,
        startClientY: e.clientY,
        startTile,
        moved: false,
        lastXPercent: xPercent,
        lastYPercent: yPercent,
      };

      tokenEl.classList.add('is-dragging');
      tokenEl.classList.remove('is-hopping', 'is-climbing', 'is-sliding');

      global.addEventListener('pointermove', this._boundPointerMove);
      global.addEventListener('pointerup', this._boundPointerUp);
      global.addEventListener('pointercancel', this._boundPointerUp);

      if (typeof this.callbacks.onTokenDragMove === 'function') {
        this._lastDragBroadcastAt = Date.now();
        this.callbacks.onTokenDragMove({
          playerId,
          xPercent: Number(xPercent.toFixed(2)),
          yPercent: Number(yPercent.toFixed(2)),
          dragging: true,
        });
      }
    }

    _onPointerMove(e) {
      if (!this._dragState || e.pointerId !== this._dragState.pointerId) return;

      const ds = this._dragState;
      const dist = Math.hypot(e.clientX - ds.startClientX, e.clientY - ds.startClientY);
      if (dist > 4) ds.moved = true;

      const { xPercent, yPercent } = this._clientToBoardPercent(e.clientX, e.clientY);
      ds.lastXPercent = xPercent;
      ds.lastYPercent = yPercent;

      ds.tokenEl.style.left = `${xPercent.toFixed(2)}%`;
      ds.tokenEl.style.top = `${yPercent.toFixed(2)}%`;

      const hoveredTile = percentToTile(xPercent, yPercent);
      this._setHoveredTile(hoveredTile);

      const now = Date.now();
      if (
        typeof this.callbacks.onTokenDragMove === 'function' &&
        now - this._lastDragBroadcastAt >= 40
      ) {
        this._lastDragBroadcastAt = now;
        this.callbacks.onTokenDragMove({
          playerId: ds.playerId,
          xPercent: Number(xPercent.toFixed(2)),
          yPercent: Number(yPercent.toFixed(2)),
          dragging: true,
        });
      }
    }

    _onPointerUp(e) {
      if (!this._dragState || e.pointerId !== this._dragState.pointerId) return;

      const ds = this._dragState;
      this._dragState = null;

      global.removeEventListener('pointermove', this._boundPointerMove);
      global.removeEventListener('pointerup', this._boundPointerUp);
      global.removeEventListener('pointercancel', this._boundPointerUp);

      try {
        if (ds.tokenEl.hasPointerCapture(ds.pointerId)) {
          ds.tokenEl.releasePointerCapture(ds.pointerId);
        }
      } catch (_) {
        // Ignore
      }

      ds.tokenEl.classList.remove('is-dragging');
      this._setHoveredTile(null);

      const { xPercent, yPercent } = this._clientToBoardPercent(e.clientX, e.clientY);
      const droppedTile = percentToTile(xPercent, yPercent);

      if (typeof this.callbacks.onTokenDragMove === 'function') {
        this.callbacks.onTokenDragMove({
          playerId: ds.playerId,
          xPercent: Number(xPercent.toFixed(2)),
          yPercent: Number(yPercent.toFixed(2)),
          dragging: false,
        });
      }

      // Snap back to canonical state first; callback may immediately trigger a new render
      if (this._state) {
        this._renderTokens(this._state);
      }

      if (ds.moved || droppedTile !== ds.startTile) {
        if (typeof this.callbacks.onTokenDrop === 'function') {
          this.callbacks.onTokenDrop(ds.playerId, droppedTile);
        }
      }
    }

    /* ======================================================================
       Smooth Async Path Hop + Ladder Climb / Snake Slide Animation
       ====================================================================== */

    async animatePath(playerId, path, extraJump) {
      if (this._destroyed) return;
      const tokenEl = this._tokenEls.get(playerId);
      if (!tokenEl) return;

      // Cancel any existing animation for this player
      const existing = this._animatingPlayers.get(playerId);
      if (existing) existing.cancelled = true;

      const tokenAnim = { cancelled: false };
      this._animatingPlayers.set(playerId, tokenAnim);

      const steps = Array.isArray(path) ? path : [];
      const hopMs = steps.length > 6 ? Math.max(85, Math.round(1350 / steps.length)) : 160;

      try {
        for (let i = 0; i < steps.length; i++) {
          if (this._destroyed || tokenAnim.cancelled) return;
          const tile = clamp(Number(steps[i]) || 1, 1, FALLBACK_TOTAL);
          const pos = resolveTileToPercent(tile);

          tokenEl.classList.add('is-hopping');
          tokenEl.style.left = `${pos.x.toFixed(3)}%`;
          tokenEl.style.top = `${pos.y.toFixed(3)}%`;

          const tileEl = this._tileEls.get(tile);
          if (tileEl) tileEl.classList.add('is-step-pulse');

          await waitMs(hopMs);

          if (tileEl) tileEl.classList.remove('is-step-pulse');
          tokenEl.classList.remove('is-hopping');
        }

        if (extraJump && extraJump.to && !this._destroyed && !tokenAnim.cancelled) {
          await waitMs(110);
          if (this._destroyed || tokenAnim.cancelled) return;

          const targetTile = clamp(Number(extraJump.to), 1, FALLBACK_TOTAL);
          const pos = resolveTileToPercent(targetTile);
          const isSnake =
            extraJump.type === 'snake' ||
            (typeof extraJump.from === 'number' && extraJump.to < extraJump.from);

          tokenEl.classList.add(isSnake ? 'is-sliding' : 'is-climbing');
          tokenEl.style.left = `${pos.x.toFixed(3)}%`;
          tokenEl.style.top = `${pos.y.toFixed(3)}%`;

          await waitMs(460);
          tokenEl.classList.remove('is-climbing', 'is-sliding');
        }
      } finally {
        if (this._animatingPlayers.get(playerId) === tokenAnim) {
          this._animatingPlayers.delete(playerId);
          tokenEl.classList.remove('is-hopping', 'is-climbing', 'is-sliding');
          if (!this._destroyed && this._state) {
            this._renderTokens(this._state);
          }
        }
      }
    }

    /* ======================================================================
       Real-Time Remote Participant Drag Visualization
       ====================================================================== */

    showRemoteDrag(payload) {
      if (this._destroyed || !payload || !payload.playerId) return;
      const { playerId, xPercent, yPercent, dragging } = payload;

      // Ignore remote echoes if we are actively dragging this same token locally
      if (this._dragState && this._dragState.playerId === playerId) return;

      const tokenEl = this._tokenEls.get(playerId);
      if (!tokenEl) return;

      const prev = this._remoteDrags.get(playerId);
      if (prev && prev.timerId) {
        clearTimeout(prev.timerId);
      }

      if (!dragging) {
        this._clearRemoteDrag(playerId);
        return;
      }

      const clampedX = clamp(Number(xPercent) || 0, 0, 100);
      const clampedY = clamp(Number(yPercent) || 0, 0, 100);

      tokenEl.classList.add('is-remote-dragging');
      tokenEl.style.left = `${clampedX.toFixed(2)}%`;
      tokenEl.style.top = `${clampedY.toFixed(2)}%`;

      let tagEl = tokenEl.querySelector('.board-token-remote-tag');
      if (!tagEl) {
        tagEl = document.createElement('span');
        tagEl.className = 'board-token-remote-tag';
        tagEl.textContent = '拖曳中';
        tokenEl.appendChild(tagEl);
      }

      // Auto-expire remote drag after 4s in case remote user disconnected mid-drag
      const timerId = setTimeout(() => this._clearRemoteDrag(playerId), 4000);
      this._remoteDrags.set(playerId, { xPercent: clampedX, yPercent: clampedY, timerId });
    }

    _clearRemoteDrag(playerId) {
      const entry = this._remoteDrags.get(playerId);
      if (entry && entry.timerId) {
        clearTimeout(entry.timerId);
      }
      this._remoteDrags.delete(playerId);

      const tokenEl = this._tokenEls.get(playerId);
      if (tokenEl) {
        tokenEl.classList.remove('is-remote-dragging');
        const tagEl = tokenEl.querySelector('.board-token-remote-tag');
        if (tagEl) tagEl.remove();
      }

      if (!this._destroyed && this._state) {
        this._renderTokens(this._state);
      }
    }

    destroy() {
      this._destroyed = true;

      if (this._resizeObserver) {
        this._resizeObserver.disconnect();
        this._resizeObserver = null;
      }

      global.removeEventListener('resize', this._boundWindowResize);
      global.removeEventListener('pointermove', this._boundPointerMove);
      global.removeEventListener('pointerup', this._boundPointerUp);
      global.removeEventListener('pointercancel', this._boundPointerUp);

      for (const entry of this._remoteDrags.values()) {
        if (entry && entry.timerId) clearTimeout(entry.timerId);
      }
      this._remoteDrags.clear();

      for (const anim of this._animatingPlayers.values()) {
        anim.cancelled = true;
      }
      this._animatingPlayers.clear();

      this._tileEls.clear();
      this._tokenEls.clear();
      this._dragState = null;

      if (this.containerEl) {
        this.containerEl.innerHTML = '';
      }
    }
  }

  global.BoardRenderer = BoardRenderer;
})(window);
