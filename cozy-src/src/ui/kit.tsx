import type { ButtonHTMLAttributes, ReactNode } from 'react';
import { useEffect, useRef } from 'react';

type Variant = 'primary' | 'soft' | 'ghost' | 'danger';

export function Btn({ variant = 'soft', className = '', children, ...rest }: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant }) {
  const v: Record<Variant, string> = {
    primary: 'bg-button text-on-button shadow-[var(--shadow-pop)] active:translate-y-[2px] active:shadow-none',
    soft: 'bg-secondary text-text active:translate-y-[1px]',
    ghost: 'bg-transparent text-text border-2 border-border',
    danger: 'bg-transparent text-[#d0566a] border-2 border-[#f0c2ca]',
  };
  return (
    <button
      type="button"
      className={`inline-flex min-h-11 items-center justify-center gap-2 rounded-2xl px-4 py-2 text-[15px] font-medium transition disabled:opacity-50 ${v[variant]} ${className}`}
      {...rest}
    >
      {children}
    </button>
  );
}

/** Bottom sheet on phones, floating card on wider screens. Esc / backdrop closes. */
export function Sheet({ title, onClose, children, wide = false }: { title: string; onClose: () => void; children: ReactNode; wide?: boolean }) {
  const ref = useRef<HTMLDivElement>(null);
  const close = useRef(onClose);
  close.current = onClose;
  // focus the sheet once when it opens; re-running this on every render (the parent passes a
  // new onClose each time) used to steal focus from inputs after every keystroke
  useEffect(() => {
    const k = (e: KeyboardEvent) => { if (e.key === 'Escape') close.current(); };
    window.addEventListener('keydown', k);
    if (!ref.current?.contains(document.activeElement)) ref.current?.focus();
    return () => window.removeEventListener('keydown', k);
  }, []);
  return (
    <div className="fixed inset-0 z-40 flex items-end justify-center sm:items-center" role="dialog" aria-modal="true" aria-label={title}>
      <button type="button" aria-label="ปิด" className="absolute inset-0 cursor-default bg-black/20" onClick={onClose} />
      <div
        ref={ref}
        tabIndex={-1}
        className={`pop-in relative flex max-h-[86dvh] w-full flex-col rounded-t-[28px] border-2 border-border bg-card shadow-[var(--shadow-soft)] outline-none sm:rounded-[28px] ${wide ? 'sm:max-w-xl' : 'sm:max-w-md'}`}
      >
        <div className="flex items-center justify-between gap-3 px-5 pb-2 pt-4">
          <h2 className="m-0 text-xl font-semibold">{title}</h2>
          <button type="button" onClick={onClose} aria-label="ปิด" className="grid size-10 place-items-center rounded-full bg-secondary text-lg">✕</button>
        </div>
        <div className="overflow-y-auto px-5 pb-[max(20px,env(safe-area-inset-bottom))]">{children}</div>
      </div>
    </div>
  );
}

export function Chip({ on, children, className = '', ...rest }: ButtonHTMLAttributes<HTMLButtonElement> & { on: boolean }) {
  return (
    <button
      type="button"
      aria-pressed={on}
      className={`min-h-11 rounded-2xl border-2 px-3 py-2 text-[15px] transition ${on ? 'border-primary bg-primary text-on-primary' : 'border-border bg-card text-text'} ${className}`}
      {...rest}
    >
      {children}
    </button>
  );
}

export function Label({ children }: { children: ReactNode }) {
  return <div className="mb-2 mt-4 text-sm text-soft">{children}</div>;
}

/**
 * Docked panel that leaves the 3D room visible: a right-hand column on wide
 * screens, a shorter bottom sheet on phones. No dimming backdrop.
 */
export function Dock({ title, onClose, children, testId }: { title: string; onClose: () => void; children: ReactNode; testId?: string }) {
  useEffect(() => {
    const k = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  }, [onClose]);
  return (
    <section
      data-testid={testId} aria-label={title}
      className="pop-in fixed inset-x-0 bottom-0 z-40 flex max-h-[60dvh] flex-col rounded-t-[28px] border-2 border-border bg-card shadow-[var(--shadow-soft)] sm:inset-x-auto sm:bottom-3 sm:right-3 sm:top-3 sm:max-h-none sm:w-[400px] sm:rounded-[28px]"
    >
      <div className="flex items-center justify-between gap-3 px-5 pb-2 pt-4">
        <h2 className="m-0 text-xl font-semibold">{title}</h2>
        <button type="button" onClick={onClose} aria-label="ปิด" className="grid size-10 place-items-center rounded-full bg-secondary text-lg">✕</button>
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto px-5 pb-[max(16px,env(safe-area-inset-bottom))]">{children}</div>
    </section>
  );
}

export function Tabs<T extends string>({ value, onChange, items, testPrefix }: { value: T; onChange: (v: T) => void; items: { id: T; label: string }[]; testPrefix?: string }) {
  return (
    <div className="no-scrollbar -mx-1 flex gap-1.5 overflow-x-auto px-1 pb-1" role="tablist">
      {items.map(t => (
        <button
          key={t.id} type="button" role="tab" aria-selected={value === t.id} onClick={() => onChange(t.id)}
          data-testid={testPrefix ? `${testPrefix}-${t.id}` : undefined}
          className={`min-h-10 shrink-0 rounded-full border-2 px-3 text-sm transition ${value === t.id ? 'border-primary bg-primary text-on-primary' : 'border-border bg-card text-text'}`}
        >
          {t.label}
        </button>
      ))}
    </div>
  );
}

export function Swatches({ colors, value, onPick, label, className = 'flex-wrap' }: { colors: string[]; value: string | null; onPick: (c: string) => void; label: string; className?: string }) {
  return (
    <div className={`flex gap-2 ${className}`} role="radiogroup" aria-label={label}>
      {colors.map(c => (
        <button
          key={c} type="button" role="radio" aria-checked={value === c} aria-label={c} onClick={() => onPick(c)}
          className={`size-9 shrink-0 rounded-full border-2 transition ${value === c ? 'scale-110 border-text' : 'border-border'}`}
          style={{ background: c }}
        />
      ))}
    </div>
  );
}

/** Small confirmation card (centered). */
export function Confirm({ title, body, okLabel, onOk, onCancel, busy = false, okTestId }: {
  title: string; body: ReactNode; okLabel: string; onOk: () => void; onCancel: () => void; busy?: boolean; okTestId?: string;
}) {
  return (
    <div className="fixed inset-0 z-50 grid place-items-center p-4" role="alertdialog" aria-modal="true" aria-label={title}>
      <button type="button" aria-label="ยกเลิก" className="absolute inset-0 bg-black/25" onClick={onCancel} />
      <div className="pop-in relative w-full max-w-sm rounded-[26px] border-2 border-border bg-card p-5 shadow-[var(--shadow-soft)]">
        <h3 className="m-0 text-lg font-semibold">{title}</h3>
        <div className="mt-2 text-[15px] text-soft">{body}</div>
        <div className="mt-4 flex gap-2">
          <Btn variant="ghost" className="flex-1" onClick={onCancel}>ยกเลิก</Btn>
          <Btn variant="primary" className="flex-1" onClick={onOk} disabled={busy} data-testid={okTestId}>{okLabel}</Btn>
        </div>
      </div>
    </div>
  );
}
