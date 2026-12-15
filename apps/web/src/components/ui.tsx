import type {
  ButtonHTMLAttributes,
  InputHTMLAttributes,
  ReactNode,
  SelectHTMLAttributes,
  TextareaHTMLAttributes,
} from "react";
import { cn } from "../lib/format.js";

export function Button({
  variant = "primary",
  size = "md",
  className,
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: "primary" | "secondary" | "ghost" | "danger";
  size?: "sm" | "md" | "lg";
}) {
  const variants = {
    primary:
      "bg-rs-accent text-rs-bg hover:brightness-110 disabled:opacity-50 shadow-[0_8px_24px_rgba(61,155,143,0.25)]",
    secondary:
      "bg-rs-surface-2 text-rs-ink border border-rs-line hover:border-rs-accent/50",
    ghost: "bg-transparent text-rs-muted hover:text-rs-ink hover:bg-white/5",
    danger: "bg-rs-danger/90 text-white hover:brightness-110",
  };
  const sizes = {
    sm: "px-3 py-1.5 text-sm",
    md: "px-4 py-2 text-sm",
    lg: "px-5 py-2.5 text-base",
  };
  return (
    <button
      className={cn(
        "inline-flex items-center justify-center gap-2 rounded-lg font-semibold transition disabled:cursor-not-allowed",
        variants[variant],
        sizes[size],
        className,
      )}
      {...props}
    />
  );
}

export function Input({
  className,
  ...props
}: InputHTMLAttributes<HTMLInputElement>) {
  return (
    <input
      className={cn(
        "w-full rounded-lg border border-rs-line bg-rs-bg/50 px-3 py-2 text-rs-ink placeholder:text-rs-muted/70 outline-none focus:border-rs-accent/70",
        className,
      )}
      {...props}
    />
  );
}

export function Textarea({
  className,
  ...props
}: TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return (
    <textarea
      className={cn(
        "w-full rounded-lg border border-rs-line bg-rs-bg/50 px-3 py-2 text-rs-ink placeholder:text-rs-muted/70 outline-none focus:border-rs-accent/70 min-h-24",
        className,
      )}
      {...props}
    />
  );
}

export function Select({
  className,
  children,
  ...props
}: SelectHTMLAttributes<HTMLSelectElement>) {
  return (
    <select
      className={cn(
        "w-full rounded-lg border border-rs-line bg-rs-bg/50 px-3 py-2 text-rs-ink outline-none focus:border-rs-accent/70",
        className,
      )}
      {...props}
    >
      {children}
    </select>
  );
}

export function Label({
  children,
  htmlFor,
  hint,
}: {
  children: ReactNode;
  htmlFor?: string;
  hint?: string;
}) {
  return (
    <label htmlFor={htmlFor} className="mb-1.5 block text-sm text-rs-muted">
      <span className="font-medium text-rs-ink">{children}</span>
      {hint ? <span className="ml-2 text-rs-muted/80">{hint}</span> : null}
    </label>
  );
}

export function Field({
  label,
  hint,
  children,
}: {
  label: string;
  hint?: string;
  children: ReactNode;
}) {
  return (
    <div>
      <Label hint={hint}>{label}</Label>
      {children}
    </div>
  );
}

export function Badge({
  children,
  tone = "neutral",
}: {
  children: ReactNode;
  tone?: "neutral" | "accent" | "ok" | "warn" | "danger";
}) {
  const tones = {
    neutral: "bg-white/8 text-rs-muted",
    accent: "bg-rs-accent-soft text-rs-accent",
    ok: "bg-rs-ok/15 text-rs-ok",
    warn: "bg-rs-warn/15 text-rs-warn",
    danger: "bg-rs-danger/15 text-rs-danger",
  };
  return (
    <span
      className={cn(
        "inline-flex items-center rounded-md px-2 py-0.5 text-xs font-semibold tracking-wide",
        tones[tone],
      )}
    >
      {children}
    </span>
  );
}

export function Panel({
  children,
  className,
}: {
  children: ReactNode;
  className?: string;
}) {
  return <div className={cn("panel p-5 md:p-6", className)}>{children}</div>;
}

export function SectionTitle({
  eyebrow,
  title,
  description,
}: {
  eyebrow?: string;
  title: string;
  description?: string;
}) {
  return (
    <div className="mb-5">
      {eyebrow ? (
        <p className="mb-1 text-xs font-semibold uppercase tracking-[0.16em] text-rs-accent">
          {eyebrow}
        </p>
      ) : null}
      <h2 className="font-display text-2xl font-semibold text-rs-ink md:text-[1.7rem]">
        {title}
      </h2>
      {description ? (
        <p className="mt-2 max-w-2xl text-sm leading-relaxed text-rs-muted md:text-base">
          {description}
        </p>
      ) : null}
    </div>
  );
}

export function Tabs({
  items,
  value,
  onChange,
}: {
  items: Array<{ id: string; label: string }>;
  value: string;
  onChange: (id: string) => void;
}) {
  return (
    <div
      role="tablist"
      className="flex gap-1 overflow-x-auto rounded-xl border border-rs-line bg-rs-bg/40 p-1"
    >
      {items.map((item) => {
        const active = item.id === value;
        return (
          <button
            key={item.id}
            type="button"
            role="tab"
            aria-selected={active}
            onClick={() => onChange(item.id)}
            className={cn(
              "whitespace-nowrap rounded-lg px-3 py-2 text-sm font-semibold transition",
              active
                ? "bg-rs-accent text-rs-bg"
                : "text-rs-muted hover:bg-white/5 hover:text-rs-ink",
            )}
          >
            {item.label}
          </button>
        );
      })}
    </div>
  );
}

export function Modal({
  open,
  title,
  children,
  onClose,
  footer,
}: {
  open: boolean;
  title: string;
  children: ReactNode;
  onClose: () => void;
  footer?: ReactNode;
}) {
  if (!open) return null;
  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/55 p-4 sm:items-center"
      role="dialog"
      aria-modal="true"
      aria-labelledby="modal-title"
      onClick={onClose}
    >
      <div
        className="panel w-full max-w-md p-5 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-3 flex items-start justify-between gap-3">
          <h3 id="modal-title" className="font-display text-xl font-semibold">
            {title}
          </h3>
          <button
            type="button"
            className="text-rs-muted hover:text-rs-ink"
            onClick={onClose}
            aria-label="Close"
          >
            ✕
          </button>
        </div>
        <div className="text-sm text-rs-muted">{children}</div>
        {footer ? <div className="mt-5 flex justify-end gap-2">{footer}</div> : null}
      </div>
    </div>
  );
}

export function EmptyState({
  title,
  body,
  action,
}: {
  title: string;
  body: string;
  action?: ReactNode;
}) {
  return (
    <div className="rounded-xl border border-dashed border-rs-line px-5 py-10 text-center">
      <h3 className="font-display text-lg text-rs-ink">{title}</h3>
      <p className="mx-auto mt-2 max-w-md text-sm text-rs-muted">{body}</p>
      {action ? <div className="mt-4 flex justify-center">{action}</div> : null}
    </div>
  );
}

export function Alert({
  tone = "info",
  children,
}: {
  tone?: "info" | "error" | "success" | "warn";
  children: ReactNode;
}) {
  const tones = {
    info: "border-rs-accent/40 bg-rs-accent-soft text-rs-ink",
    error: "border-rs-danger/40 bg-rs-danger/10 text-rs-ink",
    success: "border-rs-ok/40 bg-rs-ok/10 text-rs-ink",
    warn: "border-rs-warn/40 bg-rs-warn/10 text-rs-ink",
  };
  return (
    <div className={cn("rounded-lg border px-3 py-2 text-sm", tones[tone])}>
      {children}
    </div>
  );
}

export function Spinner({ label = "Loading" }: { label?: string }) {
  return (
    <div className="flex items-center gap-2 text-sm text-rs-muted" role="status">
      <span className="h-4 w-4 animate-spin rounded-full border-2 border-rs-accent/30 border-t-rs-accent" />
      {label}
    </div>
  );
}
