import React, { useEffect, useRef, useState } from 'react';
import { useTheme } from '../context/ThemeContext';

export function AnimatedCounter({
  value,
  suffix = '',
  prefix = '',
}: {
  value: number;
  suffix?: string;
  prefix?: string;
}) {
  const { reducedMotion, isSoftwareGl } = useTheme();
  const [display, setDisplay] = useState(value);
  const prevValueRef = useRef(value);

  useEffect(() => {
    const fromVal = prevValueRef.current;
    prevValueRef.current = value;

    if (reducedMotion || isSoftwareGl || fromVal === value) {
      setDisplay(value);
      return;
    }

    const duration = 380;
    const startTime = performance.now();
    let frameId = 0;
    let settled = false;

    const step = (now: number) => {
      const elapsed = Math.max(0, now - startTime);
      const t = Math.max(0, Math.min(1, elapsed / duration));
      const eased = 1 - Math.pow(1 - t, 3);
      setDisplay(Math.round(fromVal + (value - fromVal) * eased));
      if (t < 1) {
        frameId = requestAnimationFrame(step);
      } else {
        settled = true;
      }
    };

    frameId = requestAnimationFrame(step);
    const safetyTimer = window.setTimeout(() => {
      if (!settled) {
        setDisplay(value);
      }
    }, duration + 60);

    return () => {
      cancelAnimationFrame(frameId);
      window.clearTimeout(safetyTimer);
    };
  }, [value, reducedMotion, isSoftwareGl]);

  return (
    <span className="tabular-nums">
      {prefix}
      {display}
      {suffix}
    </span>
  );
}

export function GeometricLoader({
  variant = 'product',
  label = 'Loading intelligence workspace...',
  sublabel,
}: {
  variant?: 'product' | 'ai' | 'scene' | 'skeleton' | 'default';
  label?: string;
  sublabel?: string;
}) {
  if (variant === 'skeleton') {
    return (
      <div className="space-y-3" aria-label={label}>
        <div className="h-16 rounded-xl bg-slate-200/70 dark:bg-slate-800/70 animate-pulse" />
        <div className="h-16 rounded-xl bg-slate-200/70 dark:bg-slate-800/70 animate-pulse" />
        <div className="h-16 rounded-xl bg-slate-200/70 dark:bg-slate-800/70 animate-pulse" />
      </div>
    );
  }

  return (
    <div
      className="flex flex-col items-center justify-center py-10 px-4 text-center gap-3"
      role="status"
      aria-live="polite"
    >
      <div className="relative w-12 h-12 flex items-center justify-center">
        <svg viewBox="0 0 48 48" className="w-12 h-12 tn-loader-spin" aria-hidden="true">
          <circle
            cx="24"
            cy="24"
            r="20"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.5"
            strokeDasharray={variant === 'ai' ? '14 8 4 8' : '42 22'}
            className="text-sky-600 dark:text-cyan-400"
          />
          <circle
            cx="24"
            cy="24"
            r="13"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.2"
            strokeDasharray="18 12"
            className="text-indigo-500/70 dark:text-violet-400/70"
          />
        </svg>
        <div className="absolute w-3.5 h-3.5 rotate-45 border border-sky-600 dark:border-cyan-300 bg-sky-500/20 dark:bg-cyan-400/20" />
      </div>
      <div className="space-y-1">
        <p className="text-xs font-mono text-[var(--tn-text-muted)]">{label}</p>
        {sublabel && (
          <p className="text-[11px] text-[var(--tn-text-muted)] opacity-85">{sublabel}</p>
        )}
      </div>
    </div>
  );
}

export function EmptyCommandState({
  icon,
  title,
  description,
  purpose,
  nextStep,
  action,
}: {
  icon?: React.ReactNode | React.ElementType;
  title: string;
  description: string;
  purpose?: string;
  nextStep?: string;
  action?: React.ReactNode;
}) {
  let renderedIcon: React.ReactNode = null;
  if (icon) {
    if (React.isValidElement(icon) || typeof icon === 'string' || typeof icon === 'number') {
      renderedIcon = icon;
    } else {
      const IconComp = icon as React.ElementType;
      renderedIcon = <IconComp className="w-5 h-5" aria-hidden="true" />;
    }
  }

  return (
    <div className="tn-panel rounded-xl p-8 text-center flex flex-col items-center justify-center max-w-lg mx-auto">
      {renderedIcon && (
        <div className="w-11 h-11 rounded-xl bg-sky-500/10 dark:bg-cyan-400/10 border border-sky-500/25 dark:border-cyan-400/25 flex items-center justify-center text-sky-600 dark:text-cyan-300 mb-3">
          {renderedIcon}
        </div>
      )}
      <h3 className="font-display text-base font-semibold text-[var(--tn-text-primary)]">{title}</h3>
      <p className="text-xs sm:text-sm text-[var(--tn-text-secondary)] mt-1.5 leading-relaxed">{description}</p>
      {(purpose || nextStep) && (
        <div className="mt-3 pt-3 border-t border-[var(--tn-border)] text-[11px] text-[var(--tn-text-muted)] space-y-1 max-w-md">
          {purpose && <p>{purpose}</p>}
          {nextStep && <p className="font-medium text-[var(--tn-text-secondary)]">Next step: {nextStep}</p>}
        </div>
      )}
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}

export function ApexPanel({
  children,
  className = '',
  elevated = false,
}: {
  children: React.ReactNode;
  className?: string;
  elevated?: boolean;
}) {
  return (
    <section
      className={`${elevated ? 'tn-panel-elevated' : 'tn-panel'} rounded-xl ${className}`}
    >
      {children}
    </section>
  );
}

export function MetricInstrumentCard({
  label,
  value,
  sublabel,
  icon: Icon,
  tone = 'neutral',
  compact = false,
  onClick,
}: {
  label: string;
  value: number;
  sublabel: string;
  icon: React.ElementType;
  tone?: 'neutral' | 'cyan' | 'danger' | 'warning' | 'emerald';
  compact?: boolean;
  onClick?: () => void;
}) {
  const toneClasses: Record<string, string> = {
    neutral: 'text-[var(--tn-text-primary)]',
    cyan: 'text-sky-700 dark:text-cyan-300',
    danger: 'text-red-700 dark:text-red-400',
    warning: 'text-amber-700 dark:text-amber-300',
    emerald: 'text-emerald-700 dark:text-emerald-300',
  };

  const iconTone: Record<string, string> = {
    neutral: 'text-[var(--tn-text-secondary)] bg-slate-500/10 border-slate-500/20',
    cyan: 'text-sky-600 dark:text-cyan-300 bg-sky-500/10 border-sky-500/25',
    danger: 'text-red-600 dark:text-red-400 bg-red-500/10 border-red-500/25',
    warning: 'text-amber-600 dark:text-amber-300 bg-amber-500/10 border-amber-500/25',
    emerald: 'text-emerald-600 dark:text-emerald-300 bg-emerald-500/10 border-emerald-500/25',
  };

  const inner = (
    <div className={`flex items-start justify-between gap-2.5 ${compact ? 'p-3' : 'p-4'}`}>
      <div className="min-w-0">
        <p className="text-[11px] font-medium text-[var(--tn-text-muted)] truncate">{label}</p>
        <p className={`font-display ${compact ? 'text-xl' : 'text-2xl'} font-semibold mt-1 ${toneClasses[tone]}`}>
          <AnimatedCounter value={value} />
        </p>
        <p className="text-[11px] text-[var(--tn-text-secondary)] mt-1 truncate">{sublabel}</p>
      </div>
      <div
        className={`w-8 h-8 rounded-lg border flex items-center justify-center shrink-0 ${iconTone[tone]}`}
      >
        <Icon className="w-4 h-4" aria-hidden="true" />
      </div>
    </div>
  );

  if (onClick) {
    return (
      <button
        type="button"
        onClick={onClick}
        className="tn-panel-interactive rounded-xl text-left w-full"
      >
        {inner}
      </button>
    );
  }

  return <div className="tn-panel rounded-xl">{inner}</div>;
}

export function SkeletonGrid({ count = 4 }: { count?: number }) {
  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3" aria-busy="true">
      {Array.from({ length: count }).map((_, i) => (
        <div
          key={i}
          className="tn-panel rounded-xl p-4 space-y-2.5 animate-pulse"
        >
          <div className="h-3 w-24 rounded bg-slate-200 dark:bg-slate-800" />
          <div className="h-7 w-14 rounded bg-slate-200 dark:bg-slate-800" />
          <div className="h-3 w-32 rounded bg-slate-200 dark:bg-slate-800" />
        </div>
      ))}
    </div>
  );
}
