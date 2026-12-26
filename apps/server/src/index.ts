import http from 'node:http';
import type { ClientToServerEvents, ServerToClientEvents } from '@card-room/shared';
import cors from 'cors';
import express from 'express';
import { Server } from 'socket.io';
import { ChatManager } from './chat/chat-manager.js';
import { RoomManager } from './rooms/room-manager.js';
import { registerSocketHandlers } from './sockets/register-handlers.js';
import { loadEnv, parseAllowedOrigins } from './utils/env.js';

export interface ServerInstance {
  httpServer: http.Server;
  io: Server<ClientToServerEvents, ServerToClientEvents>;
  roomManager: RoomManager;
  chatManager: ChatManager;
  close: () => Promise<void>;
}

export function createCardRoomServer(envOverrides?: Partial<Record<string, string>>): ServerInstance {
  const env = loadEnv(envOverrides);
  const allowedOrigins = parseAllowedOrigins(env.CLIENT_ORIGIN);

  const app = express();
  app.use(express.json({ limit: '64kb' }));
  app.use(
    cors({
      origin: (origin, callback) => {
        if (!origin || allowedOrigins.includes('*') || allowedOrigins.includes(origin)) {
          callback(null, true);
        } else {
          callback(new Error(`Origin ${origin} not allowed by CORS`));
        }
      },
      credentials: true,
    }),
  );

  const roomManager = new RoomManager({
    turnDurationSeconds: env.TURN_DURATION_SECONDS,
    reconnectGraceSeconds: env.RECONNECT_GRACE_SECONDS,
    roomExpirationMinutes: env.ROOM_EXPIRATION_MINUTES,
  });
  const chatManager = new ChatManager();

  app.get('/health', (_req, res) => {
    res.json({
      status: 'ok',
      service: 'card-room-server',
      uptimeSeconds: Math.floor(process.uptime()),
      activeRooms: roomManager.getRoomCount(),
      timestamp: Date.now(),
    });
  });

  app.get('/', (_req, res) => {
    res.json({
      name: 'Card Room Realtime Server',
      status: 'running',
      health: '/health',
    });
  });

  const httpServer = http.createServer(app);
  const io = new Server<ClientToServerEvents, ServerToClientEvents>(httpServer, {
    cors: {
      origin: (origin, callback) => {
        if (!origin || allowedOrigins.includes('*') || allowedOrigins.includes(origin)) {
          callback(null, true);
        } else {
          callback(new Error(`Origin ${origin} not allowed by CORS`));
        }
      },
      credentials: true,
    },
    pingInterval: 15000,
    pingTimeout: 10000,
    transports: ['websocket', 'polling'],
  });

  const stopHandlers = registerSocketHandlers({
    io,
    roomManager,
    chatManager,
    reconnectGraceSeconds: env.RECONNECT_GRACE_SECONDS,
  });

  const close = async (): Promise<void> => {
    stopHandlers();
    roomManager.dispose();
    await new Promise<void>((resolve) => io.close(() => resolve()));
    await new Promise<void>((resolve) => httpServer.close(() => resolve()));
  };

  return { httpServer, io, roomManager, chatManager, close };
}

const isMain = process.argv[1] && process.argv[1].endsWith('index.ts') || process.argv[1]?.endsWith('index.js');

if (isMain && process.env.NODE_ENV !== 'test') {
  const env = loadEnv();
  const server = createCardRoomServer();
  server.httpServer.listen(env.PORT, '0.0.0.0', () => {
    console.log(
      `[card-room-server] Listening on http://0.0.0.0:${env.PORT} (origins: ${env.CLIENT_ORIGIN})`,
    );
  });

  const shutdown = () => {
    console.log('[card-room-server] Shutting down...');
    server.close().then(() => process.exit(0));
  };
  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}
