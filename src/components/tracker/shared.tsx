'use client';
import { useEffect, useId, useRef, type ReactNode } from 'react';
import { X } from 'lucide-react';
import s from './tracker.module.css';
let openSheets = 0;
let previousOverflow = '';

export function Sheet({
  title,
  children,
  close,
  busy = false,
}: {
  title: string;
  children: ReactNode;
  close: () => void;
  busy?: boolean;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const id = useId();
  useEffect(() => {
    const el = ref.current;
    if (openSheets++ === 0) {
      previousOverflow = document.body.style.overflow;
      document.body.style.overflow = 'hidden';
    }
    el?.showModal();
    return () => {
      el?.close();
      if (--openSheets === 0) document.body.style.overflow = previousOverflow;
    };
  }, []);
  return (
    <dialog
      ref={ref}
      className={s.sheet}
      aria-labelledby={id}
      onCancel={(e) => {
        e.preventDefault();
        if (!busy) close();
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget && !busy) close();
      }}
    >
      <div className={s.sheetHead}>
        <h2 id={id}>{title}</h2>
        <button className={s.icon} onClick={close} disabled={busy} aria-label="Close">
          <X size={20} />
        </button>
      </div>
      <div className={s.sheetBody}>{children}</div>
    </dialog>
  );
}
export function ErrorText({ error }: { error: unknown }) {
  return error ? (
    <p className={s.error} role="alert">
      {error instanceof Error ? error.message : String(error)}
    </p>
  ) : null;
}
export function Loading() {
  return (
    <div role="status" aria-label="Loading" aria-busy="true">
      <div className={s.skeleton} />
      <div className={s.skeleton} />
      <div className={s.skeleton} />
    </div>
  );
}
export function duration(seconds: number) {
  const m = Math.round(seconds / 60);
  return m >= 60 ? `${Math.floor(m / 60)}h${m % 60 ? ` ${m % 60}m` : ''}` : `${m}m`;
}
