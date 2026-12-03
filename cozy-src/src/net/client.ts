/**
 * Supabase client. Only the public URL + anon/publishable key are ever in the frontend;
 * every write goes through database functions that check auth.uid() (see supabase/migrations).
 *
 * Config: build-time VITE_SUPABASE_URL / VITE_SUPABASE_ANON_KEY, otherwise an optional
 * `net-config.json` ({ "url": "...", "anonKey": "..." }) next to index.html, so a deployed
 * build can be pointed at a project without rebuilding. Without either, the game stays a
 * single-player guest game (Phase 1/2 behaviour).
 */
import { createClient, type SupabaseClient } from '@supabase/supabase-js';

export interface NetConfig { url: string; anonKey: string }

let client: SupabaseClient | null = null;

export async function loadNetConfig(): Promise<NetConfig | null> {
  const env = import.meta.env as Record<string, string | undefined>;
  let cfg: NetConfig | null = null;
  if (env.VITE_SUPABASE_URL && env.VITE_SUPABASE_ANON_KEY) cfg = { url: env.VITE_SUPABASE_URL, anonKey: env.VITE_SUPABASE_ANON_KEY };
  else {
    try {
      const r = await fetch(`${import.meta.env.BASE_URL}net-config.json`, { cache: 'no-store' });
      if (r.ok) {
        const j = await r.json();
        if (typeof j?.url === 'string' && j.url && typeof j?.anonKey === 'string' && j.anonKey) cfg = { url: j.url, anonKey: j.anonKey };
      }
    } catch { /* no config: guest mode */ }
  }
  if (cfg) {
    client = createClient(cfg.url, cfg.anonKey, {
      auth: { persistSession: true, storageKey: 'cozy-life:auth', detectSessionInUrl: true, autoRefreshToken: true },
    });
  }
  return cfg;
}

export const hasNet = () => !!client;
export function sb(): SupabaseClient {
  if (!client) throw new NetError('ยังไม่ได้ตั้งค่าเซิร์ฟเวอร์ออนไลน์');
  return client;
}

export class NetError extends Error {
  constructor(message: string, public code?: string) { super(message); }
}

export function friendly(message: string): string {
  if (/failed to fetch|networkerror|fetch failed|load failed|network request failed/i.test(message)) return 'เชื่อมต่อเซิร์ฟเวอร์ไม่ได้ ตรวจอินเทอร์เน็ตแล้วลองใหม่';
  if (/jwt|not authenticated|ต้องเข้าสู่ระบบ/i.test(message)) return 'กรุณาเข้าสู่ระบบใหม่';
  if (/timing out|timeout/i.test(message)) return 'เซิร์ฟเวอร์ตอบช้า ลองใหม่อีกครั้ง';
  return message.replace(/^วางไม่ได้: /, 'วางไม่ได้: ');
}

/** Call a database function. Errors become NetError with a readable Thai message. */
export async function rpc<T = unknown>(fn: string, args: Record<string, unknown> = {}): Promise<T> {
  const { data, error } = await sb().rpc(fn, args);
  if (error) throw new NetError(friendly(error.message), error.code);
  return data as T;
}
