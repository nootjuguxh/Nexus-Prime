import type { ReactNode } from "react";
import type { TaskStatus } from "../types";

const labels: Record<string, string> = {
  not_started: "Not started",
  in_progress: "In progress",
  blocked: "Blocked",
  testing: "Testing",
  completed: "Completed",
  not_run: "Not run",
  success: "Success",
  passed: "Passed",
  failed: "Failed",
  queued: "Queued",
  starting: "Starting",
  running: "Running",
  stopping: "Stopping",
  interrupted: "Interrupted",
  stopped: "Stopped",
  analyzing: "Analyzing",
  error: "Error",
  pending: "Pending",
  awaiting_integration: "Awaiting Integration",
  planned: "Planned",
  implemented: "Implemented",
  in_development: "In Development",
};

const tones: Record<string, string> = {
  not_started: "border-line bg-white/5 text-muted",
  in_progress: "border-info/25 bg-info/10 text-info",
  blocked: "border-danger/25 bg-danger/10 text-danger",
  testing: "border-info/25 bg-info/10 text-info",
  completed: "border-accent/25 bg-accent/10 text-accent",
  not_run: "border-line bg-white/5 text-muted",
  success: "border-accent/25 bg-accent/10 text-accent",
  passed: "border-accent/25 bg-accent/10 text-accent",
  failed: "border-danger/25 bg-danger/10 text-danger",
  queued: "border-line bg-white/5 text-muted",
  starting: "border-info/25 bg-info/10 text-info",
  running: "border-accent/25 bg-accent/10 text-accent",
  stopping: "border-warn/25 bg-warn/10 text-warn",
  interrupted: "border-warn/25 bg-warn/10 text-warn",
  stopped: "border-line bg-white/5 text-muted",
  analyzing: "border-cyan/25 bg-cyan/10 text-cyan",
  error: "border-danger/25 bg-danger/10 text-danger",
  pending: "border-line bg-white/5 text-muted",
  awaiting_integration: "border-warn/25 bg-warn/10 text-warn",
  planned: "border-line bg-white/5 text-muted",
  implemented: "border-accent/25 bg-accent/10 text-accent",
  in_development: "border-info/25 bg-info/10 text-info",
};

export function Pill({ status }: { status: string }) {
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-semibold ${
        tones[status] ?? tones.not_started
      }`}
    >
      <span className="h-1 w-1 rounded-full bg-current opacity-80" />
      {labels[status] ?? status}
    </span>
  );
}

export function Panel({
  title,
  eyebrow,
  action,
  children,
  className = "",
  bodyClassName = "",
  glow = false,
  flush = false,
}: {
  title?: ReactNode;
  eyebrow?: ReactNode;
  action?: ReactNode;
  children: ReactNode;
  className?: string;
  bodyClassName?: string;
  glow?: boolean;
  flush?: boolean;
}) {
  return (
    <section className={`panel ${glow ? "panel-glow" : ""} ${className}`}>
      {title || eyebrow || action ? (
        <div className="flex items-start justify-between gap-3 border-b border-line-soft px-4 py-3.5 sm:px-5">
          <div className="min-w-0">
            {eyebrow ? <p className="eyebrow mb-1">{eyebrow}</p> : null}
            {title ? <h2 className="text-sm font-semibold tracking-tight text-white">{title}</h2> : null}
          </div>
          {action ? <div className="shrink-0">{action}</div> : null}
        </div>
      ) : null}
      <div className={flush ? bodyClassName : `px-4 py-4 sm:px-5 ${bodyClassName}`}>{children}</div>
    </section>
  );
}

export function Card({
  title,
  children,
  action,
}: {
  title?: string;
  children: ReactNode;
  action?: ReactNode;
}) {
  return (
    <Panel title={title} action={action} bodyClassName="pt-3.5">
      {children}
    </Panel>
  );
}

export function Metric({
  label,
  value,
  detail,
  tone = "neutral",
}: {
  label: string;
  value: string;
  detail?: string;
  tone?: "neutral" | "accent" | "warn" | "danger" | "info";
}) {
  const valueTone =
    tone === "accent"
      ? "text-accent"
      : tone === "warn"
        ? "text-warn"
        : tone === "danger"
          ? "text-danger"
          : tone === "info"
            ? "text-info"
            : "text-text";
  return (
    <div>
      <p className="eyebrow">{label}</p>
      <p className={`stat-value mt-1.5 text-2xl font-semibold ${valueTone}`}>{value}</p>
      {detail ? <p className="mt-1 text-xs leading-5 text-muted">{detail}</p> : null}
    </div>
  );
}

export function Stat({
  label,
  value,
  detail,
  tone = "neutral",
  icon,
}: {
  label: string;
  value: ReactNode;
  detail?: ReactNode;
  tone?: "neutral" | "accent" | "warn" | "danger" | "info" | "cyan";
  icon?: ReactNode;
}) {
  const valueTone =
    tone === "accent"
      ? "text-accent"
      : tone === "warn"
        ? "text-warn"
        : tone === "danger"
          ? "text-danger"
          : tone === "info"
            ? "text-info"
            : tone === "cyan"
              ? "text-cyan"
              : "text-white";
  return (
    <div className="panel-inset px-3.5 py-3">
      <div className="flex items-center justify-between gap-2">
        <p className="eyebrow">{label}</p>
        {icon ? <span className="text-faint">{icon}</span> : null}
      </div>
      <p className={`stat-value mt-2 text-xl font-semibold leading-none ${valueTone}`}>{value}</p>
      {detail ? <p className="mt-2 text-[11px] leading-4 text-muted">{detail}</p> : null}
    </div>
  );
}

export function Notice({
  tone,
  children,
}: {
  tone: "info" | "warn" | "danger" | "accent";
  children: ReactNode;
}) {
  const toneClass = {
    info: "border-info/25 bg-info/[0.07] text-info",
    warn: "border-warn/25 bg-warn/[0.07] text-warn",
    danger: "border-danger/25 bg-danger/[0.07] text-danger",
    accent: "border-accent/20 bg-accent/[0.05] text-accent",
  }[tone];
  return (
    <div className={`rounded-xl border px-3.5 py-2.5 text-[13px] leading-6 ${toneClass}`}>
      {children}
    </div>
  );
}

export function Loading({ label }: { label: string }) {
  return (
    <div className="flex items-center gap-2.5 py-6 text-sm text-muted">
      <span className="h-3 w-3 animate-spin rounded-full border border-line border-t-accent" />
      {label}
    </div>
  );
}

export function EmptyState({ title, detail }: { title: string; detail?: string }) {
  return (
    <div className="panel-inset px-4 py-8 text-center">
      <p className="text-sm font-medium text-slate-300">{title}</p>
      {detail ? <p className="mx-auto mt-1 max-w-md text-xs leading-5 text-faint">{detail}</p> : null}
    </div>
  );
}

export function ProgressBar({
  value,
  tone = "accent",
  className = "",
}: {
  value: number;
  tone?: "accent" | "warn" | "danger" | "cyan";
  className?: string;
}) {
  const width = Math.max(0, Math.min(100, Number.isFinite(value) ? value : 0));
  const fill = {
    accent: "bg-accent",
    warn: "bg-warn",
    danger: "bg-danger",
    cyan: "bg-cyan",
  }[tone];
  return (
    <div className={`h-1.5 overflow-hidden rounded-full bg-white/[0.07] ${className}`}>
      <div
        className={`h-full rounded-full ${fill} transition-[width] duration-500`}
        style={{ width: `${width}%` }}
      />
    </div>
  );
}

export function SectionHeading({
  eyebrow,
  title,
  description,
  action,
}: {
  eyebrow?: string;
  title: string;
  description?: ReactNode;
  action?: ReactNode;
}) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-4">
      <div className="min-w-0">
        {eyebrow ? <p className="eyebrow mb-1.5">{eyebrow}</p> : null}
        <h2 className="text-xl font-semibold tracking-tight text-white sm:text-2xl">{title}</h2>
        {description ? <p className="mt-1.5 max-w-3xl text-[13px] leading-6 text-muted">{description}</p> : null}
      </div>
      {action ? <div className="flex flex-wrap items-center gap-2">{action}</div> : null}
    </div>
  );
}

export function StatusDot({ tone = "accent" }: { tone?: "accent" | "warn" | "danger" | "muted" }) {
  const color = {
    accent: "bg-accent",
    warn: "bg-warn",
    danger: "bg-danger",
    muted: "bg-slate-600",
  }[tone];
  return <span className={`inline-block h-1.5 w-1.5 rounded-full ${color}`} />;
}

export function statusLabel(status: TaskStatus | string): string {
  return labels[status] ?? status;
}
