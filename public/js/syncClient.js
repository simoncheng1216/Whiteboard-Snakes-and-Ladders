(function (root, factory) {
  const SyncClient = factory(root);
  if (typeof module === 'object' && module.exports) {
    module.exports = SyncClient;
  }
  if (root) {
    root.SyncClient = SyncClient;
  }
})(typeof globalThis !== 'undefined' ? globalThis : (typeof window !== 'undefined' ? window : this), function (root) {
  'use strict';

  const LOCAL_CHANNEL_NAME = 'snake-whiteboard-local';
  const DRAG_THROTTLE_MS = 40;
  const RECONNECT_DELAY_MS = 2000;

  class SyncClient {
    constructor(options) {
      const opts = options && typeof options === 'object' ? options : {};
      this._onState = typeof opts.onState === 'function' ? opts.onState : () => {};
      this._onDrag = typeof opts.onDrag === 'function' ? opts.onDrag : () => {};
      this._onConnectionChange = typeof opts.onConnectionChange === 'function' ? opts.onConnectionChange : () => {};

      this._clientId = 'c_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 8);
      this._mode = 'local';
      this._roomId = null;
      this._state = null;
      this._eventSource = null;
      this._channel = null;
      this._reconnectTimer = null;
      this._disconnected = false;

      this._lastDragSentAt = 0;
      this._dragTimer = null;
      this._pendingDrag = null;
    }

    getMode() {
      return this._mode;
    }

    getRoomId() {
      return this._roomId;
    }

    getState() {
      return this._state;
    }

    _notifyConnection(status) {
      this._onConnectionChange({
        mode: this._mode,
        status,
        roomId: this._roomId
      });
    }

    _teardownTransports() {
      if (this._reconnectTimer) {
        clearTimeout(this._reconnectTimer);
        this._reconnectTimer = null;
      }
      if (this._dragTimer) {
        clearTimeout(this._dragTimer);
        this._dragTimer = null;
      }
      this._pendingDrag = null;

      if (this._eventSource) {
        try {
          this._eventSource.close();
        } catch (_) {
          // ignore
        }
        this._eventSource = null;
      }

      if (this._channel) {
        try {
          this._channel.close();
        } catch (_) {
          // ignore
        }
        this._channel = null;
      }
    }

    disconnect() {
      this._disconnected = true;
      this._teardownTransports();
      this._notifyConnection('disconnected');
    }

    startLocal(players) {
      const Engine = root && root.SnakeGameEngine;
      if (!Engine) {
        throw new Error('SnakeGameEngine 尚未載入。');
      }

      this._teardownTransports();
      this._disconnected = false;
      this._mode = 'local';
      this._roomId = null;
      this._state = Engine.createInitialState({
        roomId: null,
        players: Array.isArray(players) ? players : []
      });

      if (typeof BroadcastChannel !== 'undefined') {
        try {
          this._channel = new BroadcastChannel(LOCAL_CHANNEL_NAME);
          this._channel.onmessage = ev => {
            const msg = ev && ev.data;
            if (!msg || msg.clientId === this._clientId) return;
            if (msg.type === 'state' && msg.state) {
              this._state = msg.state;
              this._onState(this._state);
            } else if (msg.type === 'drag' && msg.payload) {
              this._onDrag(msg.payload);
            }
          };
        } catch (_) {
          this._channel = null;
        }
      }

      this._notifyConnection('connected');
      this._onState(this._state);
      this._postLocalMessage({ type: 'state', state: this._state });
      return this._state;
    }

    async createRoom(players) {
      this._teardownTransports();
      this._disconnected = false;

      const res = await fetch('/api/rooms', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ players: Array.isArray(players) ? players : [] })
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.roomId) {
        throw new Error(data.error || '建立線上房間失敗，請稍後再試。');
      }

      this._mode = 'online';
      this._roomId = data.roomId;
      this._state = data.state;
      this._connectSSE(data.roomId);
      this._onState(this._state);
      return { roomId: data.roomId, state: data.state };
    }

    async joinRoom(roomId) {
      const code = String(roomId || '').trim().toUpperCase();
      if (!code) {
        throw new Error('請輸入有效的房號。');
      }

      this._teardownTransports();
      this._disconnected = false;

      const res = await fetch(`/api/rooms/${encodeURIComponent(code)}`, {
        method: 'GET',
        headers: { 'Accept': 'application/json' }
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.roomId) {
        throw new Error(data.error || '找不到此房間，請確認房號是否正確。');
      }

      this._mode = 'online';
      this._roomId = data.roomId;
      this._state = data.state;
      this._connectSSE(data.roomId);
      this._onState(this._state);
      return { roomId: data.roomId, state: data.state };
    }

    _connectSSE(roomId) {
      if (this._disconnected || typeof EventSource === 'undefined') return;
      if (this._eventSource) {
        try {
          this._eventSource.close();
        } catch (_) {
          // ignore
        }
      }

      this._notifyConnection('connecting');
      const url = `/api/rooms/${encodeURIComponent(roomId)}/events`;
      const es = new EventSource(url);
      this._eventSource = es;

      es.onopen = () => {
        if (this._eventSource !== es) return;
        this._notifyConnection('connected');
      };

      es.addEventListener('state', ev => {
        if (this._eventSource !== es) return;
        try {
          const nextState = JSON.parse(ev.data);
          this._state = nextState;
          this._onState(nextState);
        } catch (_) {
          // ignore malformed SSE payload
        }
      });

      es.addEventListener('drag', ev => {
        if (this._eventSource !== es) return;
        try {
          const payload = JSON.parse(ev.data);
          if (payload && payload.clientId && payload.clientId === this._clientId) {
            return;
          }
          this._onDrag(payload);
        } catch (_) {
          // ignore malformed SSE payload
        }
      });

      es.onerror = () => {
        if (this._eventSource !== es || this._disconnected) return;
        this._notifyConnection('reconnecting');
        if (es.readyState === 2) {
          // CLOSED: schedule manual reconnect
          try {
            es.close();
          } catch (_) {
            // ignore
          }
          this._eventSource = null;
          if (!this._reconnectTimer) {
            this._reconnectTimer = setTimeout(() => {
              this._reconnectTimer = null;
              if (!this._disconnected && this._mode === 'online' && this._roomId === roomId) {
                this._connectSSE(roomId);
              }
            }, RECONNECT_DELAY_MS);
          }
        }
      };
    }

    async dispatch(action) {
      if (!action || typeof action !== 'object' || !action.type) {
        throw new Error('無效的遊戲操作指令。');
      }

      if (this._mode === 'online' && this._roomId) {
        const res = await fetch(`/api/rooms/${encodeURIComponent(this._roomId)}/action`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(action)
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok || !data.state) {
          throw new Error(data.error || '同步操作失敗，請稍後再試。');
        }
        this._state = data.state;
        this._onState(this._state);
        return this._state;
      }

      const Engine = root && root.SnakeGameEngine;
      if (!Engine) {
        throw new Error('SnakeGameEngine 尚未載入。');
      }
      if (!this._state) {
        this._state = Engine.createInitialState();
      }
      this._state = Engine.applyAction(this._state, action);
      this._postLocalMessage({ type: 'state', state: this._state });
      this._onState(this._state);
      return this._state;
    }

    broadcastDrag(payload) {
      if (!payload || typeof payload !== 'object' || !payload.playerId) return;

      const normalized = {
        playerId: payload.playerId,
        xPercent: Number(payload.xPercent) || 0,
        yPercent: Number(payload.yPercent) || 0,
        dragging: Boolean(payload.dragging),
        clientId: this._clientId
      };

      // Always send drop/end drag immediately without throttle delay
      if (!normalized.dragging) {
        if (this._dragTimer) {
          clearTimeout(this._dragTimer);
          this._dragTimer = null;
        }
        this._pendingDrag = null;
        this._lastDragSentAt = Date.now();
        this._sendDragNow(normalized);
        return;
      }

      const now = Date.now();
      const elapsed = now - this._lastDragSentAt;
      if (elapsed >= DRAG_THROTTLE_MS) {
        this._lastDragSentAt = now;
        this._pendingDrag = null;
        this._sendDragNow(normalized);
      } else {
        this._pendingDrag = normalized;
        if (!this._dragTimer) {
          this._dragTimer = setTimeout(() => {
            this._dragTimer = null;
            if (this._pendingDrag) {
              const latest = this._pendingDrag;
              this._pendingDrag = null;
              this._lastDragSentAt = Date.now();
              this._sendDragNow(latest);
            }
          }, DRAG_THROTTLE_MS - elapsed);
        }
      }
    }

    _sendDragNow(payload) {
      if (this._mode === 'online' && this._roomId) {
        fetch(`/api/rooms/${encodeURIComponent(this._roomId)}/drag`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload)
        }).catch(() => {
          // Best-effort real-time drag broadcast; ignore transient network drops
        });
      } else {
        this._postLocalMessage({ type: 'drag', payload });
      }
    }

    _postLocalMessage(message) {
      if (!this._channel) return;
      try {
        this._channel.postMessage({
          ...message,
          clientId: this._clientId
        });
      } catch (_) {
        // ignore channel closed errors
      }
    }
  }

  return SyncClient;
});
