import type { ReactNode } from "react";
import type { ToastType } from "../store";
import { IconAlert, IconCheck, IconClose } from "./Icons";

export type Toast = { id: string; msg: string; type: ToastType };

export function ToastContainer({ toasts, onClose }: { toasts: Toast[]; onClose: (id: string) => void }) {
  if (!toasts.length) return null;
  const styles: Record<ToastType, string> = {
    success: "bg-emerald-950 text-emerald-50 border-emerald-700/60",
    error: "bg-rose-950 text-rose-50 border-rose-700/60",
    warning: "bg-amber-950 text-amber-50 border-amber-700/60",
    info: "bg-navy-950 text-slate-50 border-navy-700/60",
  };
  return (
    <div className="fixed right-4 bottom-20 left-4 z-50 flex flex-col gap-2 sm:right-5 sm:bottom-5 sm:left-auto sm:w-96 print:hidden" role="status" aria-live="polite">
      {toasts.map(t => (
        <div key={t.id} className={`animate-fade-in flex items-center gap-3 rounded-xl border px-4 py-3 text-sm font-medium shadow-lg ${styles[t.type]}`}>
          {t.type === "success" ? <IconCheck size={17} className="shrink-0 text-emerald-400" /> : <IconAlert size={17} className="shrink-0 text-amber-400" />}
          <span className="flex-1">{t.msg}</span>
          <button onClick={() => onClose(t.id)} aria-label="Fermer" className="rounded p-0.5 opacity-70 hover:opacity-100">
            <IconClose size={15} />
          </button>
        </div>
      ))}
    </div>
  );
}

export function Modal({
  open,
  title,
  onClose,
  children,
  wide = false,
}: {
  open: boolean;
  title: string;
  onClose: () => void;
  children: ReactNode;
  wide?: boolean;
}) {
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-slate-950/50 p-0 backdrop-blur-[2px] sm:items-center sm:p-4 print:hidden" onClick={onClose}>
      <div
        className={`animate-fade-in max-h-[90vh] w-full overflow-y-auto rounded-t-3xl bg-white shadow-2xl sm:rounded-2xl ${wide ? "sm:max-w-2xl" : "sm:max-w-lg"}`}
        onClick={e => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-label={title}
      >
        <div className="sticky top-0 z-10 flex items-center justify-between border-b border-slate-100 bg-white/95 px-5 py-4 backdrop-blur">
          <h3 className="text-base font-bold text-slate-900">{title}</h3>
          <button onClick={onClose} className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-900" aria-label="Fermer">
            <IconClose size={18} />
          </button>
        </div>
        <div className="p-5">{children}</div>
      </div>
    </div>
  );
}

export function ConfirmModal({
  state,
  onClose,
}: {
  state: { titre: string; message: string; confirmLabel?: string; danger?: boolean; onConfirm: () => void } | null;
  onClose: () => void;
}) {
  if (!state) return null;
  return (
    <Modal open title={state.titre} onClose={onClose}>
      <p className="text-sm leading-relaxed text-slate-600">{state.message}</p>
      <div className="mt-5 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
        <button className="btn-secondary" onClick={onClose}>Annuler</button>
        <button
          className={state.danger ? "btn-danger" : "btn-primary"}
          onClick={() => {
            state.onConfirm();
            onClose();
          }}
        >
          {state.confirmLabel ?? "Confirmer"}
        </button>
      </div>
    </Modal>
  );
}

export function PageHeader({
  title,
  subtitle,
  actions,
}: {
  title: string;
  subtitle?: string;
  actions?: ReactNode;
}) {
  return (
    <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between print:hidden">
      <div>
        <h2 className="text-xl font-bold tracking-tight text-slate-900 sm:text-2xl">{title}</h2>
        {subtitle && <p className="mt-0.5 text-sm text-slate-500">{subtitle}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  );
}

export function StatCard({
  label,
  value,
  sub,
  icon,
  tone = "navy",
}: {
  label: string;
  value: string;
  sub?: ReactNode;
  icon: ReactNode;
  tone?: "navy" | "amber" | "emerald" | "rose" | "sky";
}) {
  const tones = {
    navy: "bg-navy-900/8 text-navy-900",
    amber: "bg-amber-100 text-amber-700",
    emerald: "bg-emerald-100 text-emerald-700",
    rose: "bg-rose-100 text-rose-700",
    sky: "bg-sky-100 text-sky-700",
  };
  return (
    <div className="carte flex items-start justify-between gap-3 transition-shadow hover:shadow-sm">
      <div className="min-w-0 flex-1">
        <p className="text-xs font-semibold tracking-wide text-slate-500 uppercase">{label}</p>
        <p className="tabular-nums mt-2 truncate text-xl font-extrabold text-slate-900 sm:text-2xl">{value}</p>
        {sub && <div className="mt-1.5 text-xs text-slate-500">{sub}</div>}
      </div>
      <div className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${tones[tone]}`}>
        {icon}
      </div>
    </div>
  );
}

export function EmptyState({
  icon,
  title,
  text,
  action,
}: {
  icon: ReactNode;
  title: string;
  text: string;
  action?: ReactNode;
}) {
  return (
    <div className="carte flex flex-col items-center justify-center py-10 text-center">
      <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-slate-100 text-slate-400">
        {icon}
      </div>
      <p className="text-sm font-bold text-slate-800">{title}</p>
      <p className="mt-1 max-w-sm text-xs leading-relaxed text-slate-500">{text}</p>
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}
