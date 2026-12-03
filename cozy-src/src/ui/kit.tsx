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
  useEffect(() => {
    const k = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', k);
    ref.current?.focus();
    return () => window.removeEventListener('keydown', k);
  }, [onClose]);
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
