import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowRight, CheckCircle2, ExternalLink, Moon, ShieldCheck, Sun } from 'lucide-react';
import { motion } from 'motion/react';
import { AmbientUniverseBackground } from '../components/AmbientUniverseBackground';
import { ProductImageFrame } from '../components/ProductImageFrame';
import { MatchStatusSignal, NoticeVerificationSignal } from '../components/StatusSignals';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';
import { parseJsonResponse } from '../lib/authErrors';
import { SEED_RECALL_NOTICES, createDemoProducts } from '../lib/seedData';
import { safeExternalHref } from '../lib/security';
import type { RecallNotice } from '../types/tracenest';

export function LandingPage() {
  const { user, enterDemoWorkspace } = useAuth();
  const { isDark, toggleTheme } = useTheme();
  const navigate = useNavigate();
  const [notices, setNotices] = useState<RecallNotice[]>(
    SEED_RECALL_NOTICES.filter((n) => n.status === 'published'),
  );
  const [legalDialog, setLegalDialog] = useState<'privacy' | 'terms' | null>(null);
  const previewProducts = createDemoProducts('preview').slice(0, 3);

  useEffect(() => {
    let active = true;
    fetch('/api/notices')
      .then(async (res) => {
        if (!res.ok) return null;
        const { data } = await parseJsonResponse<{ notices?: RecallNotice[] }>(res);
        return data;
      })
      .then((data) => {
        if (active && data?.notices?.length) {
          setNotices(data.notices.slice(0, 3));
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!legalDialog) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        setLegalDialog(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [legalDialog]);

  const handleLaunchDemo = async () => {
    await enterDemoWorkspace('consumer');
    navigate('/dashboard');
  };

  return (
    <div className="min-h-screen bg-[var(--tn-bg)] text-[var(--tn-text-primary)] flex flex-col relative">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-[100] focus:px-4 focus:py-2 focus:rounded-lg focus:bg-blue-600 focus:text-white focus:text-xs focus:font-semibold focus:shadow-lg"
      >
        Skip to main content
      </a>
      <AmbientUniverseBackground />

      {/* Strict 3-Zone Top Bar Contract */}
      <header
        className="sticky top-0 z-30 border-b border-[var(--tn-border)] backdrop-blur-md"
        style={{ backgroundColor: 'var(--tn-surface-glass)' }}
      >
        <div className="max-w-[1200px] mx-auto px-6 h-16 flex items-center justify-between gap-8">
          <Link
            to="/"
            className="font-display text-lg font-bold tracking-tight text-[var(--tn-text-primary)] whitespace-nowrap shrink-0 flex items-center gap-2"
          >
            <ShieldCheck className="w-4 h-4 text-[var(--tn-cyan)] shrink-0" aria-hidden="true" />
            TRACENEST
          </Link>

          <nav aria-label="Primary navigation" className="hidden md:flex items-center gap-7 text-sm font-medium text-[var(--tn-text-secondary)]">
            <a href="#how-it-works" className="hover:text-[var(--tn-text-primary)] hover:underline underline-offset-4 whitespace-nowrap shrink-0">
              How It Works
            </a>
            <Link to="/radar" className="hover:text-[var(--tn-text-primary)] hover:underline underline-offset-4 whitespace-nowrap shrink-0">
              Recall Radar
            </Link>
            <a href="#transparency" className="hover:text-[var(--tn-text-primary)] hover:underline underline-offset-4 whitespace-nowrap shrink-0">
              Transparency
            </a>
            <Link to="/intelligence" className="hover:text-[var(--tn-text-primary)] hover:underline underline-offset-4 whitespace-nowrap shrink-0">
              Intelligence
            </Link>
          </nav>

          <div className="flex items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={toggleTheme}
              aria-label={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
              title={isDark ? 'Switch to Daylight mode' : 'Switch to Command Midnight mode'}
              className="p-2 rounded-lg border border-[var(--tn-border-strong)] bg-[var(--tn-surface-elevated)] text-[var(--tn-text-secondary)] hover:text-[var(--tn-text-primary)] transition-colors"
            >
              {isDark ? <Sun className="w-4 h-4 text-amber-400" aria-hidden="true" /> : <Moon className="w-4 h-4 text-slate-700" aria-hidden="true" />}
            </button>
            <Link
              to={user ? '/dashboard' : '/login'}
              className="px-4 py-2 text-xs sm:text-sm font-medium text-white bg-blue-600 hover:bg-blue-500 rounded-lg transition-colors whitespace-nowrap shrink-0 shadow-sm shadow-blue-600/25"
            >
              {user ? 'Open Vault' : 'Sign In'}
            </Link>
          </div>
        </div>
      </header>

      <main id="main-content" tabIndex={-1} className="flex-1 relative z-10 focus:outline-none">
        {/* Hero Section */}
        <section className="border-b border-[var(--tn-border)] relative overflow-hidden">
          <div className="max-w-[1200px] mx-auto px-6 py-14 lg:py-20 grid grid-cols-1 lg:grid-cols-12 gap-10 items-stretch">
            <motion.div
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.25 }}
              className="lg:col-span-6 flex flex-col justify-center"
            >
              <p className="text-xs font-mono uppercase tracking-wider text-sky-600 dark:text-cyan-400 font-semibold mb-3">
                TRACENEST · Product Intelligence Operating System
              </p>
              <h1
                className="font-display font-bold tracking-tight text-[var(--tn-text-primary)] leading-[1.08] mb-5"
                style={{ fontSize: 'clamp(2.25rem, 4vw, 3.5rem)', textWrap: 'balance' }}
              >
                Know What You Own. Know What Could Put It at Risk.
              </h1>
              <p className="text-base text-[var(--tn-text-secondary)] leading-relaxed max-w-xl mb-8">
                Maintain an organized vault of the appliances, electronics, and household goods you rely on every day. TRACENEST compares your exact model, serial, and batch identifiers against verified safety notices and links directly to the original issuing authority.
              </p>
              <div className="flex flex-wrap items-center gap-4">
                <Link
                  to={user ? '/dashboard' : '/register'}
                  className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-medium text-white bg-blue-600 hover:bg-blue-500 rounded-lg transition-colors whitespace-nowrap shadow-sm shadow-blue-600/25"
                >
                  Create Your Product Vault
                  <ArrowRight className="w-4 h-4 shrink-0" aria-hidden="true" />
                </Link>
                <button
                  type="button"
                  onClick={handleLaunchDemo}
                  className="inline-flex items-center px-5 py-2.5 text-sm font-medium text-[var(--tn-text-primary)] tn-panel-elevated hover:border-cyan-400/50 rounded-lg transition-colors whitespace-nowrap"
                >
                  Explore Demo Workspace
                </button>
              </div>
            </motion.div>

            <div className="lg:col-span-6">
              <div className="h-full min-h-[280px] rounded-2xl overflow-hidden tn-hero-chamber relative group">
                <img
                  src="/src/assets/images/hero_safety_inspection_1796459296976.jpg"
                  alt="Consumer product safety inspection desk with electric appliance, technical checklist, and inspection loupe"
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-[1.02]"
                />
                <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-slate-950/65 via-slate-950/10 to-transparent" />
                <div className="pointer-events-none absolute bottom-3 left-3 right-3 bg-[#080E1D]/90 border border-slate-700/75 rounded-lg px-3.5 py-2 flex items-center justify-between gap-2 text-xs text-slate-200">
                  <span className="font-mono text-[11px] truncate">
                    Deterministic Model, Serial &amp; Batch Verification
                  </span>
                  <span className="font-mono text-[11px] text-cyan-300 shrink-0">
                    Evidence-Linked
                  </span>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Problem Explanation & 4-Step Mechanism */}
        <section id="how-it-works" className="max-w-[1200px] mx-auto px-6 py-16">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 mb-12">
            <div className="lg:col-span-5">
              <h2 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-[var(--tn-text-primary)] mb-3">
                Safety notices fail when owners never hear about them.
              </h2>
              <p className="text-sm sm:text-base text-[var(--tn-text-secondary)] leading-relaxed">
                Product recalls are scattered across regulatory bulletins and manufacturer advisories, while receipts, batch stickers, and model plates are easily lost months after purchase. TRACENEST bridges that gap with deterministic identifier matching.
              </p>
            </div>
            <div className="lg:col-span-7 grid grid-cols-1 sm:grid-cols-2 gap-6">
              <div className="tn-panel rounded-xl p-6">
                <p className="font-mono text-xs text-sky-600 dark:text-cyan-400 font-medium mb-2 tabular-nums">01.</p>
                <h3 className="font-display text-base font-semibold text-[var(--tn-text-primary)] mb-1.5">
                  Register Product Identifiers
                </h3>
                <p className="text-sm text-[var(--tn-text-secondary)] leading-relaxed">
                  Store brand, model number, serial range, batch or lot code, and warranty expiration—manually or with AI-assisted label extraction that awaits your confirmation.
                </p>
              </div>
              <div className="tn-panel rounded-xl p-6">
                <p className="font-mono text-xs text-sky-600 dark:text-cyan-400 font-medium mb-2 tabular-nums">02.</p>
                <h3 className="font-display text-base font-semibold text-[var(--tn-text-primary)] mb-1.5">
                  Human-Verified Notice Registry
                </h3>
                <p className="text-sm text-[var(--tn-text-secondary)] leading-relaxed">
                  Every safety notice passes through reviewer verification against an official source URL before publication. Unverified drafts never trigger consumer alerts.
                </p>
              </div>
              <div className="tn-panel rounded-xl p-6">
                <p className="font-mono text-xs text-sky-600 dark:text-cyan-400 font-medium mb-2 tabular-nums">03.</p>
                <h3 className="font-display text-base font-semibold text-[var(--tn-text-primary)] mb-1.5">
                  Deterministic Identifier Matching
                </h3>
                <p className="text-sm text-[var(--tn-text-secondary)] leading-relaxed">
                  Rule-based priority checks compare batch, model, and serial ranges—clearly separating Confirmed Identifier Matches from Potential Matches needing visual review.
                </p>
              </div>
              <div className="tn-panel rounded-xl p-6">
                <p className="font-mono text-xs text-sky-600 dark:text-cyan-400 font-medium mb-2 tabular-nums">04.</p>
                <h3 className="font-display text-base font-semibold text-[var(--tn-text-primary)] mb-1.5">
                  Evidence-Backed Alerts &amp; AI Clarity
                </h3>
                <p className="text-sm text-[var(--tn-text-secondary)] leading-relaxed">
                  Deduplicated notifications show the exact rule matched, source evidence, recommended action, and plain-language AI explanations grounded strictly in the notice.
                </p>
              </div>
            </div>
          </div>
        </section>

        {/* Product Vault Preview & Recall Radar Preview */}
        <section className="border-y border-[var(--tn-border)] py-16">
          <div className="max-w-[1200px] mx-auto px-6 space-y-16">
            {/* Vault Preview */}
            <div>
              <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-8">
                <div>
                  <h2 className="font-display text-2xl font-bold tracking-tight text-[var(--tn-text-primary)] mb-1">
                    My Vault Preview
                  </h2>
                  <p className="text-sm text-[var(--tn-text-secondary)]">
                    Organize registered products with model numbers, batch codes, warranty timelines, and live match status.
                  </p>
                </div>
                <Link
                  to={user ? '/vault' : '/login'}
                  className="text-sm font-medium text-sky-600 dark:text-cyan-400 hover:underline underline-offset-4 whitespace-nowrap"
                >
                  Open Personal Vault
                </Link>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                {previewProducts.map((product) => (
                  <article
                    key={product.id}
                    className="tn-panel-interactive rounded-xl p-5 flex flex-col justify-between"
                  >
                    <div>
                      <ProductImageFrame
                        src={product.imageUrl}
                        alt={product.name}
                        category={product.category}
                        className="w-full h-44 mb-4"
                      />
                      <p className="text-xs text-[var(--tn-text-muted)] mb-1">
                        {product.brand} · {product.category}
                      </p>
                      <h3 className="font-display text-base font-semibold text-[var(--tn-text-primary)] mb-2">
                        {product.name}
                      </h3>
                      <p className="font-mono text-xs text-[var(--tn-text-secondary)] tabular-nums mb-4">
                        Model {product.modelNumber || 'N/A'} · Batch {product.batchNumber || 'Unrecorded'}
                      </p>
                    </div>
                    <div className="pt-3 border-t border-[var(--tn-border)]">
                      <MatchStatusSignal status={product.highestMatchStatus} />
                    </div>
                  </article>
                ))}
              </div>
            </div>

            {/* Recall Radar Preview */}
            <div>
              <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-8">
                <div>
                  <h2 className="font-display text-2xl font-bold tracking-tight text-[var(--tn-text-primary)] mb-1">
                    Recall Radar Preview
                  </h2>
                  <p className="text-sm text-[var(--tn-text-secondary)]">
                    Inspect published notices with verified identifiers, consumer instructions, and original authority links.
                  </p>
                </div>
                <Link
                  to="/radar"
                  className="text-sm font-medium text-sky-600 dark:text-cyan-400 hover:underline underline-offset-4 whitespace-nowrap"
                >
                  Browse All Notices
                </Link>
              </div>

              <div className="divide-y divide-[var(--tn-border)] tn-panel rounded-xl overflow-hidden">
                {notices.map((notice) => (
                  <div
                    key={notice.id}
                    className="p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-4"
                  >
                    <div className="space-y-1.5 min-w-0">
                      <NoticeVerificationSignal
                        status={notice.status}
                        verificationStatus={notice.verificationStatus}
                        isSeedData={notice.isSeedData}
                      />
                      <h3 className="font-display text-base font-semibold text-[var(--tn-text-primary)]">
                        <Link to={`/radar/${notice.id}`} className="hover:text-sky-600 dark:hover:text-cyan-400">
                          {notice.title}
                        </Link>
                      </h3>
                      <p className="text-xs text-[var(--tn-text-secondary)] font-mono tabular-nums">
                        {notice.noticeCode} · {notice.brand} · Models: {notice.affectedModels.join(', ') || 'None'} · Published {notice.publicationDate}
                      </p>
                    </div>
                    <div className="flex items-center gap-4 shrink-0">
                      {safeExternalHref(notice.sourceUrl) && (
                        <a
                          href={safeExternalHref(notice.sourceUrl)}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 text-xs font-medium text-[var(--tn-text-secondary)] hover:text-[var(--tn-text-primary)] whitespace-nowrap"
                        >
                          Official Source
                          <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
                        </a>
                      )}
                      <Link
                        to={`/radar/${notice.id}`}
                        className="px-3.5 py-2 text-xs font-medium text-[var(--tn-text-primary)] tn-panel-elevated hover:border-cyan-400/40 rounded-lg transition-colors whitespace-nowrap"
                      >
                        Inspect Notice
                      </Link>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </section>

        {/* Trust and Transparency */}
        <section id="transparency" className="max-w-[1200px] mx-auto px-6 py-16">
          <div className="bg-slate-900 dark:bg-slate-900/90 border border-slate-800 tn-rim-iridescent text-slate-100 rounded-2xl p-8 sm:p-10 grid grid-cols-1 lg:grid-cols-12 gap-8 items-start shadow-xl">
            <div className="lg:col-span-5">
              <div className="inline-flex items-center gap-2 text-cyan-300 text-xs font-medium mb-3">
                <ShieldCheck className="w-4 h-4" aria-hidden="true" />
                Data Transparency &amp; Responsible AI
              </div>
              <h2 className="font-display text-2xl font-bold text-white mb-3">
                Evidence before automation. Never false certainty.
              </h2>
              <p className="text-sm text-slate-300 leading-relaxed">
                TRACENEST is an independent consumer safety ledger—not a government certification body. Sample notices included in this preview are explicitly labeled as development seed records.
              </p>
            </div>
            <div className="lg:col-span-7 grid grid-cols-1 sm:grid-cols-2 gap-5 text-sm text-slate-200">
              <div className="flex items-start gap-2.5">
                <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" aria-hidden="true" />
                <span>Deterministic rule-based matching never uses AI guesswork to declare a recall match.</span>
              </div>
              <div className="flex items-start gap-2.5">
                <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" aria-hidden="true" />
                <span>Every published notice links directly to its original regulatory source URL.</span>
              </div>
              <div className="flex items-start gap-2.5">
                <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" aria-hidden="true" />
                <span>Missing batch or model data triggers a Potential Match rather than a silent pass.</span>
              </div>
              <div className="flex items-start gap-2.5">
                <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" aria-hidden="true" />
                <span>“No Matching Notice Found” explicitly discloses monitored data coverage limits.</span>
              </div>
            </div>
          </div>
        </section>
      </main>

      <footer className="border-t border-[var(--tn-border)] bg-[var(--tn-surface)] relative z-10">
        <div className="max-w-[1200px] mx-auto px-6 py-8 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 text-xs text-[var(--tn-text-muted)]">
          <div>
            <p className="font-display font-semibold text-[var(--tn-text-primary)] text-sm mb-1">TRACENEST</p>
            <p>Know What You Own. Know What Could Put It at Risk.</p>
          </div>
          <div className="flex flex-wrap items-center gap-6">
            <Link to="/radar" className="hover:text-[var(--tn-text-primary)]">
              Recall Radar
            </Link>
            <button
              type="button"
              onClick={() => setLegalDialog('privacy')}
              className="hover:text-[var(--tn-text-primary)]"
            >
              Privacy Policy
            </button>
            <button
              type="button"
              onClick={() => setLegalDialog('terms')}
              className="hover:text-[var(--tn-text-primary)]"
            >
              Terms &amp; Coverage Notice
            </button>
          </div>
        </div>
      </footer>

      {legalDialog && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="legal-dialog-title"
          onClick={() => setLegalDialog(null)}
          className="fixed inset-0 z-50 bg-slate-950/65 backdrop-blur-xs flex items-center justify-center p-4"
        >
          <div className="tn-panel rounded-xl max-w-lg w-full p-6" onClick={(e) => e.stopPropagation()}>
            <h2 id="legal-dialog-title" className="font-display text-lg font-semibold text-[var(--tn-text-primary)] mb-3">
              {legalDialog === 'privacy' ? 'Privacy Policy' : 'Terms & Coverage Disclosure'}
            </h2>
            <p className="text-sm text-[var(--tn-text-secondary)] leading-relaxed mb-6">
              {legalDialog === 'privacy'
                ? 'Your registered product inventory, warranty metadata, and notification preferences are isolated per user account. TRACENEST never sells personal product records and only shares authorized context with server-side AI tools when explicitly requested by you.'
                : 'TRACENEST aggregates and structures publicly available or administrator-verified safety notices. Absence of a match in monitored records does not certify a product as free from defects or unreported recalls. Always verify identifiers against the official source notice.'}
            </p>
            <div className="flex justify-end">
              <button
                type="button"
                onClick={() => setLegalDialog(null)}
                className="px-4 py-2 text-sm font-medium text-white bg-blue-600 rounded-lg hover:bg-blue-500"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
