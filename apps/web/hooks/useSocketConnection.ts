'use client';

import { useEffect, useRef } from 'react';
import { getSocket } from '@/lib/socket';
import { clearSession, loadSession, saveSession } from '@/lib/utils';
import { useGameStore } from '@/stores/useGameStore';

export function useSocketConnection(): void {
  const initializedRef = useRef(false);

  useEffect(() => {
    if (initializedRef.current) return;
    initializedRef.current = true;

    const socket = getSocket();
    const store = useGameStore.getState;

    const onConnect = () => {
      store().setConnectionState('connected');
      const existing = loadSession();
      if (existing) {
        socket.emit(
          'session:resume',
          { roomCode: existing.roomCode, sessionToken: existing.sessionToken },
          (res) => {
            if (res?.ok) {
              saveSession(res.data.session);
              store().setSession(res.data.session);
              store().setRoom(res.data.room);
              store().setChatMessages(res.data.chatHistory);
              if (res.data.privateHand) {
                socket.emit('game:handOrder',res.data.privateHand.gameId,store().sortDescending);
                store().setHand(
                  res.data.privateHand.cards,
                  res.data.privateHand.originalThreeSpadesHolder,
                );
              }
            } else {
              // Room expired or server restarted
              clearSession();
              if (store().room) {
                store().resetRoomState();
                store().showToast('Session expired. Please create or join a room.', 'error');
              }
            }
          },
        );
      }
    };

    const onDisconnect = () => {
      store().setConnectionState('reconnecting');
    };

    const onConnectError = () => {
      store().setConnectionState('disconnected');
    };

    socket.on('connect', onConnect);
    socket.on('disconnect', onDisconnect);
    socket.on('connect_error', onConnectError);

    socket.on('room:updated', (room) => {
      store().setRoom(room);
    });

    socket.on('room:closed', (payload) => {
      clearSession();
      store().resetRoomState();
      store().showToast(payload.reason || 'Room closed.', 'info');
    });

    socket.on('game:started', (game) => {
      store().setGame(game);
      store().clearSelection();
      store().setFinishedModal(null);
      store().setReconnectingPlayerBanner(null);
    });

    socket.on('game:state', (game) => {
      store().setGame(game);
    });

    socket.on('game:privateHand', (payload) => {
      store().setHand(payload.cards, payload.originalThreeSpadesHolder);
    });

    socket.on('game:finished', (summary) => {
      store().setFinishedModal(summary);
      store().clearSelection();
      store().setPendingAction(false);
    });

    socket.on('game:invalidMove', (err) => {
      store().setPendingAction(false);
      store().showToast(err.message, 'error');
    });

    socket.on('chat:message', (msg) => {
      store().addChatMessage(msg);
    });

    socket.on('chat:typing', ({ playerId, nickname }) => {
      if (playerId === store().session?.playerId) return;
      store().setTypingPlayer(playerId, nickname);
    });

    socket.on('chat:stopTyping', ({ playerId }) => {
      store().clearTypingPlayer(playerId);
    });

    socket.on('player:connected', ({ playerId, nickname }) => {
      if (playerId !== store().session?.playerId) {
        store().setReconnectingPlayerBanner(null);
        store().showToast(`${nickname} is online.`, 'success');
      }
    });

    socket.on('player:disconnected', ({ nickname, graceSeconds }) => {
      store().setReconnectingPlayerBanner(
        `${nickname} disconnected. Waiting up to ${graceSeconds}s to reconnect...`,
      );
    });

    socket.on('server:error', (err) => {
      store().setPendingAction(false);
      store().showToast(err.message, 'error');
    });

    socket.connect();

    // Lightweight latency ping every 10s
    const pingTimer = setInterval(() => {
      if (!socket.connected) return;
      const start = Date.now();
      socket.emit('latency:ping', start, () => {
        store().setLatencyMs(Math.max(1, Date.now() - start));
      });
    }, 10_000);

    return () => {
      clearInterval(pingTimer);
      socket.off('connect', onConnect);
      socket.off('disconnect', onDisconnect);
      socket.off('connect_error', onConnectError);
      socket.off('room:updated');
      socket.off('room:closed');
      socket.off('game:started');
      socket.off('game:state');
      socket.off('game:privateHand');
      socket.off('game:finished');
      socket.off('game:invalidMove');
      socket.off('chat:message');
      socket.off('chat:typing');
      socket.off('chat:stopTyping');
      socket.off('player:connected');
      socket.off('player:disconnected');
      socket.off('server:error');
    };
  }, []);
}
