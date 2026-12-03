/**
 * Storage abstraction. Phase 1 saves to localStorage; Phase 3 adds a Supabase
 * implementation of the same interface (server stays the source of truth for
 * coins, the local copy becomes a cache).
 */
import { migrate, migrationStoredCount, SAVE_VERSION, type SaveData } from './schema';

export interface SaveRepository {
  load(): Promise<{ data: SaveData | null; warning?: string; info?: string }>;
  save(data: SaveData): Promise<void>;
  clear(): Promise<void>;
}

export interface KV {
  getItem(k: string): string | null;
  setItem(k: string, v: string): void;
  removeItem(k: string): void;
}

export const SAVE_KEY = 'cozy-life:save';

export class LocalSaveRepository implements SaveRepository {
  private BACKUP_KEY: string;
  /** `key`: the guest save uses SAVE_KEY; a signed-in account keeps its local cache under its own key */
  constructor(private kv: KV, private now: () => number = Date.now, private SAVE_KEY_: string = SAVE_KEY) {
    this.BACKUP_KEY = `${SAVE_KEY_}:backup`;
  }

  async load(): Promise<{ data: SaveData | null; warning?: string; info?: string }> {
    let text: string | null = null;
    try {
      text = this.kv.getItem(this.SAVE_KEY_);
    } catch {
      return { data: null, warning: 'เบราว์เซอร์นี้ไม่อนุญาตให้บันทึกข้อมูล (เช่น โหมดไม่ระบุตัวตน) ความคืบหน้าจะหายเมื่อปิดหน้า' };
    }
    if (!text) return this.loadBackup(null);
    try {
      const raw = JSON.parse(text);
      const v = typeof raw?.version === 'number' ? raw.version : 0;
      const data = migrate(raw, this.now());
      if (v < SAVE_VERSION) {
        // keep the untouched old save next to the new one, just in case
        try { this.kv.setItem(`${this.SAVE_KEY_}:v${v}`, text); } catch { /* storage full */ }
        const moved = migrationStoredCount(raw, this.now());
        return { data, info: `อัปเดตเซฟเป็นเวอร์ชันใหม่แล้ว ของเดิมอยู่ครบ${moved ? ` (${moved} ชิ้นถูกเก็บเข้าคลังเพราะวางที่เดิมไม่ได้)` : ''}` };
      }
      return { data };
    } catch (e) {
      try { this.kv.setItem(`${this.SAVE_KEY_}:corrupt:${this.now()}`, text); } catch { /* storage full */ }
      return this.loadBackup(`ไฟล์เซฟเสียหาย (${(e as Error).message}) เก็บสำเนาไว้แล้ว`);
    }
  }

  private loadBackup(warning: string | null): { data: SaveData | null; warning?: string } {
    try {
      const b = this.kv.getItem(this.BACKUP_KEY);
      if (b) {
        const data = migrate(JSON.parse(b), this.now());
        return { data, warning: warning ? `${warning} · กู้คืนจากสำเนาสำรองล่าสุด` : undefined };
      }
    } catch { /* ignore broken backup */ }
    return { data: null, warning: warning ?? undefined };
  }

  async save(data: SaveData): Promise<void> {
    const text = JSON.stringify({ ...data, updatedAt: this.now() });
    try {
      const prev = this.kv.getItem(this.SAVE_KEY_);
      this.kv.setItem(this.SAVE_KEY_, text);
      if (prev) this.kv.setItem(this.BACKUP_KEY, prev);
    } catch (e) {
      throw new Error(`บันทึกไม่สำเร็จ: ${(e as Error).message}`);
    }
  }

  async clear(): Promise<void> {
    this.kv.removeItem(this.SAVE_KEY_);
    this.kv.removeItem(this.BACKUP_KEY);
  }
}

export class MemoryKV implements KV {
  map = new Map<string, string>();
  getItem(k: string) { return this.map.get(k) ?? null; }
  setItem(k: string, v: string) { this.map.set(k, v); }
  removeItem(k: string) { this.map.delete(k); }
}
