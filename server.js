'use strict';

const http = require('http');
const fs = require('fs');
const path = require('path');
const SnakeGameEngine = require('./public/js/gameEngine.js');

const PUBLIC_DIR = path.join(__dirname, 'public');
const MAX_BODY_BYTES = 256 * 1024;
const HEARTBEAT_MS = 20000;
const ROOM_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.gif': 'image/gif',
  '.ico': 'image/x-icon',
  '.webp': 'image/webp',
  '.woff2': 'font/woff2',
  '.txt': 'text/plain; charset=utf-8'
};

const rooms = new Map();

function generateRoomId() {
  for (let attempt = 0; attempt < 50; attempt++) {
    let code = '';
    for (let i = 0; i < 6; i++) {
      code += ROOM_ALPHABET[Math.floor(Math.random() * ROOM_ALPHABET.length)];
    }
    if (!rooms.has(code)) return code;
  }
  return 'RM' + Date.now().toString(36).slice(-4).toUpperCase();
}

function normalizeRoomId(raw) {
  return String(raw || '').trim().toUpperCase();
}

function sendJson(res, statusCode, data) {
  const payload = JSON.stringify(data);
  res.writeHead(statusCode, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store'
  });
  res.end(payload);
}

function readJsonBody(req) {
  return new Promise((resolve, reject) => {
    let total = 0;
    const chunks = [];

    req.on('data', chunk => {
      total += chunk.length;
      if (total > MAX_BODY_BYTES) {
        const err = new Error('Payload too large');
        err.statusCode = 413;
        reject(err);
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });

    req.on('end', () => {
      if (chunks.length === 0) {
        resolve({});
        return;
      }
      const raw = Buffer.concat(chunks).toString('utf8').trim();
      if (!raw) {
        resolve({});
        return;
      }
      try {
        resolve(JSON.parse(raw));
      } catch (_) {
        const err = new Error('Invalid JSON body');
        err.statusCode = 400;
        reject(err);
      }
    });

    req.on('error', err => reject(err));
  });
}

function broadcastEvent(room, eventName, data) {
  const frame = `event: ${eventName}\ndata: ${JSON.stringify(data)}\n\n`;
  for (const client of Array.from(room.clients)) {
    try {
      client.res.write(frame);
    } catch (_) {
      cleanupClient(room, client);
    }
  }
}

function cleanupClient(room, client) {
  if (client.heartbeat) {
    clearInterval(client.heartbeat);
    client.heartbeat = null;
  }
  room.clients.delete(client);
}

function serveStaticFile(req, res, pathname) {
  let relPath = pathname === '/' ? '/index.html' : pathname;
  try {
    relPath = decodeURIComponent(relPath);
  } catch (_) {
    res.writeHead(400, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('Bad Request');
    return;
  }

  const normalized = path.normalize(relPath).replace(/^(\.\.[/\\])+/, '');
  const filePath = path.resolve(PUBLIC_DIR, '.' + path.sep + normalized);

  if (!filePath.startsWith(PUBLIC_DIR)) {
    res.writeHead(403, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('Forbidden');
    return;
  }

  fs.stat(filePath, (statErr, stats) => {
    if (statErr || !stats.isFile()) {
      res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('Not Found');
      return;
    }

    const ext = path.extname(filePath).toLowerCase();
    const contentType = MIME_TYPES[ext] || 'application/octet-stream';
    const headers = {
      'Content-Type': contentType,
      'Cache-Control': 'no-cache'
    };

    res.writeHead(200, headers);
    if (req.method === 'HEAD') {
      res.end();
      return;
    }
    const stream = fs.createReadStream(filePath);
    stream.on('error', () => {
      if (!res.headersSent) {
        res.writeHead(500, { 'Content-Type': 'text/plain; charset=utf-8' });
      }
      res.end();
    });
    stream.pipe(res);
  });
}

function createServer() {
  const activeClients = new Set();

  const server = http.createServer(async (req, res) => {
    const parsedUrl = new URL(req.url || '/', `http://${req.headers.host || 'localhost'}`);
    const pathname = parsedUrl.pathname;
    const method = (req.method || 'GET').toUpperCase();

    try {
      // GET /api/health
      if (method === 'GET' && pathname === '/api/health') {
        sendJson(res, 200, {
          ok: true,
          rooms: rooms.size,
          uptime: Math.floor(process.uptime())
        });
        return;
      }

      // POST /api/rooms
      if (method === 'POST' && pathname === '/api/rooms') {
        const body = await readJsonBody(req);
        const requestedId = body && typeof body.roomId === 'string'
          ? normalizeRoomId(body.roomId).replace(/[^A-Z0-9]/g, '').slice(0, 12)
          : '';
        const roomId = (requestedId && !rooms.has(requestedId)) ? requestedId : generateRoomId();
        const initialPlayers = Array.isArray(body.players) ? body.players : [];
        const state = SnakeGameEngine.createInitialState({ roomId, players: initialPlayers });
        const room = {
          roomId,
          state,
          clients: new Set(),
          createdAt: Date.now(),
          updatedAt: Date.now()
        };
        rooms.set(roomId, room);
        sendJson(res, 200, { ok: true, roomId, state });
        return;
      }

      // Match /api/rooms/:id(/events|/action|/drag)?
      const roomMatch = pathname.match(/^\/api\/rooms\/([^/]+)(?:\/(events|action|drag))?$/);
      if (roomMatch) {
        const roomId = normalizeRoomId(decodeURIComponent(roomMatch[1]));
        const subRoute = roomMatch[2] || '';
        const room = rooms.get(roomId);

        if (!room) {
          sendJson(res, 404, { ok: false, error: '找不到此房間，請確認房號是否正確。' });
          return;
        }

        // GET /api/rooms/:id
        if (method === 'GET' && subRoute === '') {
          sendJson(res, 200, { ok: true, roomId: room.roomId, state: room.state });
          return;
        }

        // GET /api/rooms/:id/events (SSE)
        if (method === 'GET' && subRoute === 'events') {
          res.writeHead(200, {
            'Content-Type': 'text/event-stream; charset=utf-8',
            'Cache-Control': 'no-cache, no-transform',
            'Connection': 'keep-alive',
            'X-Accel-Buffering': 'no'
          });
          if (typeof res.flushHeaders === 'function') {
            res.flushHeaders();
          }

          const client = { res, room, heartbeat: null };
          room.clients.add(client);
          activeClients.add(client);

          res.write(`event: state\ndata: ${JSON.stringify(room.state)}\n\n`);

          client.heartbeat = setInterval(() => {
            try {
              res.write(': heartbeat\n\n');
            } catch (_) {
              cleanupClient(room, client);
              activeClients.delete(client);
            }
          }, HEARTBEAT_MS);
          if (typeof client.heartbeat.unref === 'function') {
            client.heartbeat.unref();
          }

          const onClose = () => {
            cleanupClient(room, client);
            activeClients.delete(client);
          };
          req.on('close', onClose);
          res.on('close', onClose);
          return;
        }

        // POST /api/rooms/:id/action
        if (method === 'POST' && subRoute === 'action') {
          const body = await readJsonBody(req);
          const action = body && body.action && typeof body.action === 'object' ? body.action : body;
          if (!action || typeof action.type !== 'string') {
            sendJson(res, 400, { ok: false, error: '無效的操作指令（缺少 action.type）。' });
            return;
          }

          room.state = SnakeGameEngine.applyAction(room.state, action);
          room.state.roomId = room.roomId;
          room.updatedAt = Date.now();
          broadcastEvent(room, 'state', room.state);
          sendJson(res, 200, { ok: true, state: room.state });
          return;
        }

        // POST /api/rooms/:id/drag
        if (method === 'POST' && subRoute === 'drag') {
          const body = await readJsonBody(req);
          const playerId = typeof body.playerId === 'string' ? body.playerId.trim() : '';
          const xPercent = Number(body.xPercent);
          const yPercent = Number(body.yPercent);
          const dragging = Boolean(body.dragging);

          if (!playerId || !Number.isFinite(xPercent) || !Number.isFinite(yPercent)) {
            sendJson(res, 400, { ok: false, error: '無效的拖曳座標資料。' });
            return;
          }

          const dragPayload = {
            playerId,
            xPercent: Math.max(0, Math.min(100, xPercent)),
            yPercent: Math.max(0, Math.min(100, yPercent)),
            dragging,
            clientId: typeof body.clientId === 'string' ? body.clientId : null,
            timestamp: Date.now()
          };

          broadcastEvent(room, 'drag', dragPayload);
          sendJson(res, 200, { ok: true });
          return;
        }

        sendJson(res, 405, { ok: false, error: 'Method Not Allowed' });
        return;
      }

      // Unknown /api/* route
      if (pathname.startsWith('/api/')) {
        sendJson(res, 404, { ok: false, error: 'API 路徑不存在。' });
        return;
      }

      // Static files from public/
      if (method === 'GET' || method === 'HEAD') {
        serveStaticFile(req, res, pathname);
        return;
      }

      res.writeHead(405, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('Method Not Allowed');
    } catch (err) {
      const statusCode = err && err.statusCode ? err.statusCode : 500;
      sendJson(res, statusCode, {
        ok: false,
        error: statusCode === 500 ? '伺服器內部錯誤' : err.message
      });
    }
  });

  server.on('close', () => {
    for (const client of Array.from(activeClients)) {
      cleanupClient(client.room, client);
      activeClients.delete(client);
      try {
        client.res.end();
      } catch (_) {
        // ignore close errors
      }
    }
  });

  return server;
}

if (require.main === module) {
  const port = Number(process.env.PORT) || 3000;
  const host = '0.0.0.0';
  const server = createServer();
  server.listen(port, host, () => {
    console.log(`線上協作白板蛇棋伺服器已啟動：http://localhost:${port}`);
  });
}

module.exports = { createServer, rooms };
