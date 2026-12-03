/** Soft chimes (WebAudio, no audio files) and optional system notifications. */
let ctx: AudioContext | null = null;

function audio(): AudioContext | null {
  try {
    if (!ctx) ctx = new (window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext)();
    if (ctx.state === 'suspended') void ctx.resume();
    return ctx;
  } catch {
    return null;
  }
}

/** Call from a user gesture once so later chimes are allowed on mobile. */
export function unlockAudio() { audio(); }

export function chime(kind: 'focus-done' | 'break-done' | 'tap' | 'coin', volume: number) {
  const a = audio();
  if (!a || volume <= 0) return;
  const notes: Record<typeof kind, number[]> = {
    'focus-done': [659.25, 783.99, 1046.5],
    'break-done': [523.25, 659.25],
    tap: [880],
    coin: [987.77, 1318.5],
  };
  const t0 = a.currentTime + 0.01;
  notes[kind].forEach((f, i) => {
    const o = a.createOscillator();
    const g = a.createGain();
    o.type = 'sine';
    o.frequency.value = f;
    const t = t0 + i * 0.14;
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(0.18 * volume, t + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0001, t + (kind === 'tap' ? 0.12 : 0.9));
    o.connect(g).connect(a.destination);
    o.start(t);
    o.stop(t + 1);
  });
}

export async function requestNotify(): Promise<boolean> {
  if (!('Notification' in window)) return false;
  if (Notification.permission === 'granted') return true;
  if (Notification.permission === 'denied') return false;
  try {
    return (await Notification.requestPermission()) === 'granted';
  } catch {
    return false;
  }
}

export function notify(title: string, body: string) {
  try {
    if ('Notification' in window && Notification.permission === 'granted' && document.hidden) {
      new Notification(title, { body, tag: 'cozy-life' });
    }
  } catch { /* some mobile browsers only allow notifications from a service worker */ }
}

export function uid(prefix: string): string {
  const r = typeof crypto !== 'undefined' && 'randomUUID' in crypto
    ? crypto.randomUUID()
    : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
  return `${prefix}-${r}`;
}
