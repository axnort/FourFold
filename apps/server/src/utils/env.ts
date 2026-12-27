import dotenv from 'dotenv';
import { z } from 'zod';

dotenv.config();

const envSchema = z.object({
  PORT: z.coerce.number().int().min(0).max(65535).default(4000),
  NODE_ENV: z.enum(['development', 'production', 'test']).default('development'),
  CLIENT_ORIGIN: z.string().min(1).default('http://localhost:3000'),
  TURN_DURATION_SECONDS: z.coerce.number().int().min(5).max(300).default(20),
  RECONNECT_GRACE_SECONDS: z.coerce.number().int().min(5).max(600).default(60),
  ROOM_EXPIRATION_MINUTES: z.coerce.number().int().min(1).max(1440).default(60),
});

export type ServerEnv = z.infer<typeof envSchema>;

export function loadEnv(overrides?: Partial<Record<string, string>>): ServerEnv {
  const raw = { ...process.env, ...overrides };
  if (raw.RAILWAY_SERVICE_ID && !raw.CLIENT_ORIGIN) {
    raw.CLIENT_ORIGIN = 'https://fourfold-rouge.vercel.app';
  }
  const parsed = envSchema.safeParse(raw);
  if (!parsed.success) {
    const details = parsed.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join('; ');
    throw new Error(`Invalid server environment configuration: ${details}`);
  }
  return parsed.data;
}

export function parseAllowedOrigins(clientOrigin: string): string[] {
  return clientOrigin
    .split(',')
    .map((o) => o.trim())
    .filter(Boolean);
}
