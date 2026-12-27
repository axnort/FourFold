'use client';

import type { ClientToServerEvents, ServerToClientEvents } from '@card-room/shared';
import { io, type Socket } from 'socket.io-client';
import { SOCKET_URL } from './utils';

export type GameSocket = Socket<ServerToClientEvents, ClientToServerEvents>;

let visitorId: string | undefined;

export function visitorAuth() {
  if (!visitorId) {
    const fresh = globalThis.crypto?.randomUUID?.();
    try {
      visitorId = localStorage.getItem('fourfold.visitor') || fresh;
      if (visitorId) localStorage.setItem('fourfold.visitor', visitorId);
    } catch {
      visitorId = fresh;
    }
  }
  return { visitorId };
}

let socketInstance: GameSocket | null = null;

export function getSocket(): GameSocket {
  if (!socketInstance) {
    socketInstance = io(SOCKET_URL, {
      autoConnect: false,
      auth: visitorAuth(),
      transports: ['websocket', 'polling'],
      reconnection: true,
      reconnectionAttempts: Infinity,
      reconnectionDelay: 1000,
      reconnectionDelayMax: 5000,
      timeout: 10000,
    });
  }
  return socketInstance;
}
