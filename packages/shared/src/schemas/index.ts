import { z } from 'zod';
import {
  CHAT_MAX_LENGTH,
  MAX_PLAY_CARDS,
  NICKNAME_MAX_LENGTH,
  NICKNAME_MIN_LENGTH,
  ROOM_CODE_LENGTH,
} from '../constants/index.js';

export const nicknameSchema = z
  .string()
  .trim()
  .min(NICKNAME_MIN_LENGTH, 'Display name is required')
  .max(NICKNAME_MAX_LENGTH, `Display name must be ${NICKNAME_MAX_LENGTH} characters or fewer`)
  .regex(/^[\p{L}\p{N} _.-]+$/u, 'Display name contains unsupported characters');

export const roomCodeSchema = z
  .string()
  .trim()
  .toUpperCase()
  .length(ROOM_CODE_LENGTH, `Room code must be ${ROOM_CODE_LENGTH} characters`)
  .regex(/^[A-Z0-9]+$/, 'Room code must be alphanumeric');

export const actionIdSchema = z.string().trim().min(6).max(64);
export const sessionTokenSchema = z.string().trim().min(16).max(128);
export const cardIdSchema = z.string().regex(/^(3|4|5|6|7|8|9|10|J|Q|K|A|2)[DCHS]$/);

export const roomCreateSchema = z.object({
  nickname: nicknameSchema,
  actionId: actionIdSchema.optional(),
});

export const roomJoinSchema = z.object({
  roomCode: roomCodeSchema,
  nickname: nicknameSchema,
  actionId: actionIdSchema.optional(),
});

export const roomLeaveSchema = z.object({
  roomCode: roomCodeSchema,
  sessionToken: sessionTokenSchema,
  actionId: actionIdSchema.optional(),
});

export const roomReadySchema = z.object({
  roomCode: roomCodeSchema,
  sessionToken: sessionTokenSchema,
  ready: z.boolean(),
  actionId: actionIdSchema.optional(),
});

export const roomStartSchema = z.object({
  roomCode: roomCodeSchema,
  sessionToken: sessionTokenSchema,
  actionId: actionIdSchema.optional(),
});

export const gamePlaySchema = z.object({
  roomCode: roomCodeSchema,
  sessionToken: sessionTokenSchema,
  cardIds: z
    .array(cardIdSchema)
    .min(1)
    .max(12)
    .refine((cards) => cards.length <= MAX_PLAY_CARDS || cards.length === 8 || cards.length === 12),
  expectedStateVersion: z.number().int().nonnegative(),
  actionId: actionIdSchema,
});

export const gamePassSchema = z.object({
  roomCode: roomCodeSchema,
  sessionToken: sessionTokenSchema,
  expectedStateVersion: z.number().int().nonnegative(),
  actionId: actionIdSchema,
});

export const gameSyncSchema = z.object({
  roomCode: roomCodeSchema,
  sessionToken: sessionTokenSchema,
});

export const gameRematchSchema = z.object({
  roomCode: roomCodeSchema,
  sessionToken: sessionTokenSchema,
  actionId: actionIdSchema.optional(),
});

export const chatSendSchema = z.object({
  roomCode: roomCodeSchema,
  sessionToken: sessionTokenSchema,
  text: z
    .string()
    .trim()
    .min(1, 'Message cannot be empty')
    .max(CHAT_MAX_LENGTH, `Message must be ${CHAT_MAX_LENGTH} characters or fewer`),
  actionId: actionIdSchema.optional(),
});

export const chatTypingSchema = z.object({
  roomCode: roomCodeSchema,
  sessionToken: sessionTokenSchema,
});

export const sessionResumeSchema = z.object({
  roomCode: roomCodeSchema,
  sessionToken: sessionTokenSchema,
});

export type RoomCreateInput = z.infer<typeof roomCreateSchema>;
export type RoomJoinInput = z.infer<typeof roomJoinSchema>;
export type RoomLeaveInput = z.infer<typeof roomLeaveSchema>;
export type RoomReadyInput = z.infer<typeof roomReadySchema>;
export type RoomStartInput = z.infer<typeof roomStartSchema>;
export type GamePlayInput = z.infer<typeof gamePlaySchema>;
export type GamePassInput = z.infer<typeof gamePassSchema>;
export type GameSyncInput = z.infer<typeof gameSyncSchema>;
export type GameRematchInput = z.infer<typeof gameRematchSchema>;
export type ChatSendInput = z.infer<typeof chatSendSchema>;
export type ChatTypingInput = z.infer<typeof chatTypingSchema>;
export type SessionResumeInput = z.infer<typeof sessionResumeSchema>;
