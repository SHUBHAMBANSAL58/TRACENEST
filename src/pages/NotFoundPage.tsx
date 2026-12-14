import { Link } from 'react-router-dom';
import { Compass, Home, LayoutDashboard, Radar, ScanSearch, ShieldAlert } from 'lucide-react';
import { AmbientUniverseBackground } from '../components/AmbientUniverseBackground';
import { useAuth } from '../context/AuthContext';

export function NotFoundPage() {
  const { user } = useAuth();

  return (
    <div className="min-h-screen bg-[var(--tn-bg)] text-[var(--tn-text-primary)] flex flex-col relative">
      <AmbientUniverseBackground />

      <main
        id="main-content"
        tabIndex={-1}
        className="flex-1 relative z-10 flex items-center justify-center p-6"
      >
        <section
          aria-labelledby="not-found-heading"
          className="max-w-xl w-full tn-panel rounded-2xl p-8 sm:p-10 space-y-6 text-center"
        >
          <div className="mx-auto w-12 h-12 rounded-xl bg-sky-500/15 border border-cyan-400/35 flex items-center justify-center">
            <Compass className="w-6 h-6 text-[var(--tn-cyan)]" aria-hidden="true" />
          </div>

          <div className="space-y-2">
            <p className="font-mono text-xs uppercase tracking-widest text-[var(--tn-cyan)]">
              Error 404 · Route Not Found
            </p>
            <h1
              id="not-found-heading"
              className="font-display text-2xl sm:text-3xl font-bold text-[var(--tn-text-primary)]"
            >
              This TRACENEST location does not exist.
            </h1>
            <p className="text-sm text-[var(--tn-text-secondary)] leading-relaxed">
              The URL you entered may have been moved, mistyped, or belongs to an expired resource. Use one of the verified destinations below to continue safely.
            </p>
          </div>

          <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
            <Link
              to="/"
              className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium text-white bg-blue-600 hover:bg-blue-500 rounded-lg transition-colors"
            >
              <Home className="w-4 h-4 shrink-0" aria-hidden="true" />
              Return Home
            </Link>
            {user && (
              <Link
                to="/dashboard"
                className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium tn-panel-elevated text-[var(--tn-text-primary)] hover:border-cyan-400/50 rounded-lg transition-colors"
              >
                <LayoutDashboard className="w-4 h-4 text-[var(--tn-cyan)] shrink-0" aria-hidden="true" />
                Open Command Dashboard
              </Link>
            )}
            <Link
              to="/radar"
              className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium tn-panel-elevated text-[var(--tn-text-secondary)] hover:text-[var(--tn-text-primary)] rounded-lg transition-colors"
            >
              <Radar className="w-4 h-4 text-[var(--tn-cyan)] shrink-0" aria-hidden="true" />
              Recall Radar
            </Link>
            <Link
              to="/trustscan"
              className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium tn-panel-elevated text-[var(--tn-text-secondary)] hover:text-[var(--tn-text-primary)] rounded-lg transition-colors"
            >
              <ScanSearch className="w-4 h-4 text-[var(--tn-cyan)] shrink-0" aria-hidden="true" />
              TrustScan
            </Link>
          </div>

          <p className="pt-4 border-t border-[var(--tn-border)] text-xs text-[var(--tn-text-muted)] inline-flex items-center justify-center gap-1.5">
            <ShieldAlert className="w-3.5 h-3.5 text-[var(--tn-cyan)]" aria-hidden="true" />
            Your registered product records and safety alerts remain protected.
          </p>
        </section>
      </main>
    </div>
  );
}
