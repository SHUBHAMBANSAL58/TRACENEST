import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { CalendarClock, CalendarPlus, CheckCircle2, ClockAlert, Wrench } from 'lucide-react';
import { AppShell } from '../components/AppShell';
import { AnimatedCounter } from '../components/StatePrimitives';
import { useAuth } from '../context/AuthContext';
import {
  addLifecycleEventRecord,
  fetchLifecycleEvents,
  fetchNotifications,
  fetchProducts,
} from '../lib/dataService';
import { evaluateWarrantyStatus } from '../lib/lifecycle';
import { evaluateMaintenanceSchedules } from '../lib/v10Analytics';
import type { LifecycleStage } from '../types/tracenest';

export function WarrantyOsPage() {
  const { user, apiFetch } = useAuth();
  const queryClient = useQueryClient();

  const [selectedProductId, setSelectedProductId] = useState('');
  const [stage, setStage] = useState<LifecycleStage>('MAINTENANCE');
  const [title, setTitle] = useState('');
  const [eventDate, setEventDate] = useState(new Date().toISOString().slice(0, 10));
  const [providerName, setProviderName] = useState('');
  const [cost, setCost] = useState('');
  const [description, setDescription] = useState('');
  const [formError, setFormError] = useState<string | null>(null);

  const productsQuery = useQuery({
    queryKey: ['products', user?.uid],
    queryFn: () => fetchProducts(user!, apiFetch),
    enabled: Boolean(user),
  });

  const eventsQuery = useQuery({
    queryKey: ['lifecycle-events', user?.uid],
    queryFn: () => fetchLifecycleEvents(user!, apiFetch),
    enabled: Boolean(user),
  });

  const notificationsQuery = useQuery({
    queryKey: ['notifications', user?.uid],
    queryFn: () => fetchNotifications(user!, apiFetch),
    enabled: Boolean(user),
  });

  const products = productsQuery.data || [];
  const events = eventsQuery.data || [];
  const unreadCount = (notificationsQuery.data || []).filter((n) => !n.isRead).length;
  const reminderWindow = user?.warrantyReminderDays ?? 30;

  const targetProductId = selectedProductId || products[0]?.id || '';

  const addMutation = useMutation({
    mutationFn: () =>
      addLifecycleEventRecord(
        user!,
        targetProductId,
        {
          stage,
          title: title.trim(),
          description: description.trim(),
          eventDate,
          providerName: providerName.trim() || undefined,
          cost: cost.trim() || undefined,
        },
        apiFetch,
      ),
    onSuccess: () => {
      setTitle('');
      setDescription('');
      setProviderName('');
      setCost('');
      setFormError(null);
      queryClient.invalidateQueries({ queryKey: ['lifecycle-events', user?.uid] });
      queryClient.invalidateQueries({ queryKey: ['lifecycle-events', user?.uid, targetProductId] });
    },
    onError: (err) => {
      setFormError(err instanceof Error ? err.message : 'Unable to log service event.');
    },
  });

  const evaluatedProducts = products
    .map((p) => ({
      product: p,
      warranty: evaluateWarrantyStatus(p.warrantyExpiryDate, reminderWindow),
    }))
    .sort((a, b) => {
      const rank = { expiring_soon: 0, expired: 1, active: 2, unrecorded: 3 };
      return rank[a.warranty.status] - rank[b.warranty.status];
    });

  const activeCount = evaluatedProducts.filter((e) => e.warranty.status === 'active').length;
  const expiringCount = evaluatedProducts.filter((e) => e.warranty.status === 'expiring_soon').length;
  const expiredCount = evaluatedProducts.filter((e) => e.warranty.status === 'expired').length;
  const maintenanceSchedules = evaluateMaintenanceSchedules(products, events).sort((a, b) => {
    const rank = { overdue: 0, due_soon: 1, unscheduled: 2, up_to_date: 3 };
    return rank[a.state] - rank[b.state];
  });

  return (
    <AppShell
      title="Warranty & Lifecycle OS"
      breadcrumb="TRACENEST / Warranty OS"
      unreadCount={unreadCount}
    >
      {/* KPI Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 mb-8">
        <div className="tn-panel rounded-xl p-5">
          <p className="text-xs text-[var(--tn-text-muted)] mb-1">Active Warranties</p>
          <p className="font-display text-2xl font-bold text-emerald-600 dark:text-emerald-400 tabular-nums">
            <AnimatedCounter value={activeCount} />
          </p>
        </div>
        <div className="tn-panel rounded-xl p-5">
          <p className="text-xs text-[var(--tn-text-muted)] mb-1">Expiring Within {reminderWindow}d</p>
          <p className="font-display text-2xl font-bold text-amber-600 dark:text-amber-400 tabular-nums">
            <AnimatedCounter value={expiringCount} />
          </p>
        </div>
        <div className="tn-panel rounded-xl p-5">
          <p className="text-xs text-[var(--tn-text-muted)] mb-1">Expired Coverage</p>
          <p className="font-display text-2xl font-bold text-red-600 dark:text-red-400 tabular-nums">
            <AnimatedCounter value={expiredCount} />
          </p>
        </div>
        <div className="tn-panel rounded-xl p-5">
          <p className="text-xs text-[var(--tn-text-muted)] mb-1">Lifecycle Events Logged</p>
          <p className="font-display text-2xl font-bold text-[var(--tn-text-primary)] tabular-nums">
            <AnimatedCounter value={events.length} />
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
        {/* Left: Product Warranty Roster */}
        <section className="lg:col-span-7 tn-panel rounded-xl p-6 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="font-display text-base font-semibold text-[var(--tn-text-primary)]">
                Warranty Coverage Roster
              </h2>
              <p className="text-xs text-[var(--tn-text-muted)]">
                Computed strictly from recorded warranty expiry dates and your {reminderWindow}-day reminder setting.
              </p>
            </div>
            <Link to="/settings" className="text-xs font-medium text-sky-600 dark:text-cyan-400 hover:underline whitespace-nowrap">
              Adjust Window
            </Link>
          </div>

          {evaluatedProducts.length === 0 ? (
            <p className="text-sm text-[var(--tn-text-muted)] py-6">No registered products yet.</p>
          ) : (
            <div className="divide-y divide-[var(--tn-border)]">
              {evaluatedProducts.map(({ product, warranty }) => (
                <div key={product.id} className="py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <Link
                      to={`/vault/${product.id}`}
                      className="font-display text-sm font-semibold text-[var(--tn-text-primary)] hover:text-sky-600 dark:hover:text-cyan-400"
                    >
                      {product.name}
                    </Link>
                    <p className="text-xs text-[var(--tn-text-muted)] mt-0.5">
                      {product.brand} · {product.warrantyProvider || 'Provider not recorded'}
                      {product.seller ? ` · Seller: ${product.seller}` : ''}
                    </p>
                  </div>

                  <div className="text-left sm:text-right shrink-0">
                    <div className="inline-flex items-center gap-1.5 text-xs font-medium">
                      {warranty.status === 'active' && (
                        <>
                          <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
                          <span className="text-emerald-700 dark:text-emerald-400">{warranty.label}</span>
                        </>
                      )}
                      {warranty.status === 'expiring_soon' && (
                        <>
                          <ClockAlert className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" aria-hidden="true" />
                          <span className="text-amber-700 dark:text-amber-400">{warranty.label}</span>
                        </>
                      )}
                      {warranty.status === 'expired' && (
                        <>
                          <ClockAlert className="w-3.5 h-3.5 text-red-600 dark:text-red-400" aria-hidden="true" />
                          <span className="text-red-700 dark:text-red-400">{warranty.label}</span>
                        </>
                      )}
                      {warranty.status === 'unrecorded' && (
                        <span className="text-[var(--tn-text-muted)]">{warranty.label}</span>
                      )}
                    </div>
                    <p className="font-mono text-xs text-[var(--tn-text-muted)] tabular-nums mt-0.5">
                      {product.warrantyExpiryDate ? `Expires ${product.warrantyExpiryDate}` : 'No expiry date'}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* V10.0 Maintenance Schedule & Inspection Cadence Audit */}
          {maintenanceSchedules.length > 0 && (
            <div className="pt-5 border-t border-[var(--tn-border)] space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Wrench className="w-4 h-4 text-sky-600 dark:text-cyan-400 shrink-0" aria-hidden="true" />
                  <h3 className="font-display text-sm font-semibold text-[var(--tn-text-primary)]">
                    Recommended Maintenance Cadence &amp; Inspection Queue
                  </h3>
                </div>
                <span className="font-mono text-[11px] text-[var(--tn-text-muted)] tabular-nums">
                  {maintenanceSchedules.filter((m) => m.state === 'overdue').length} overdue
                </span>
              </div>
              <div className="space-y-2">
                {maintenanceSchedules.map((item) => (
                  <div
                    key={item.productId}
                    className={`p-3 rounded-lg border text-xs flex flex-col sm:flex-row sm:items-center justify-between gap-2 ${
                      item.state === 'overdue'
                        ? 'bg-red-500/5 border-red-500/35'
                        : item.state === 'due_soon'
                          ? 'bg-amber-500/5 border-amber-500/35'
                          : 'tn-panel-elevated'
                    }`}
                  >
                    <div className="min-w-0">
                      <p className="font-semibold text-[var(--tn-text-primary)]">
                        {item.productName}{' '}
                        <span className="font-mono text-[11px] text-[var(--tn-text-muted)]">
                          · {item.recommendedIntervalDays}d cadence
                        </span>
                      </p>
                      <p className="text-[var(--tn-text-secondary)] mt-0.5">{item.recommendation}</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedProductId(item.productId);
                        setStage('MAINTENANCE');
                        setTitle(`Scheduled ${item.category} maintenance check`);
                      }}
                      className="px-2.5 py-1.5 text-[11px] font-medium text-sky-700 dark:text-cyan-300 tn-panel hover:border-cyan-400/50 rounded-md whitespace-nowrap shrink-0"
                    >
                      Pre-fill Maintenance Log
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}
        </section>

        {/* Right: Quick Service Logger + Chronological Lifecycle Feed */}
        <div className="lg:col-span-5 space-y-6">
          <section className="tn-panel rounded-xl p-6 space-y-4">
            <div className="flex items-center gap-2">
              <CalendarPlus className="w-4 h-4 text-sky-600 dark:text-cyan-400" aria-hidden="true" />
              <h2 className="font-display text-base font-semibold text-[var(--tn-text-primary)]">
                Log Maintenance or Warranty Service
              </h2>
            </div>

            {products.length === 0 ? (
              <p className="text-xs text-[var(--tn-text-muted)]">Add a product to your Vault first to record service events.</p>
            ) : (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  if (!title.trim() || !description.trim()) {
                    setFormError('Enter both a title and description.');
                    return;
                  }
                  addMutation.mutate();
                }}
                className="space-y-3 text-xs"
              >
                {formError && (
                  <div role="alert" className="p-2.5 rounded-lg bg-red-500/10 border border-red-500/30 text-red-700 dark:text-red-300">
                    {formError}
                  </div>
                )}

                <div>
                  <label htmlFor="wos-prod" className="block font-medium text-[var(--tn-text-secondary)] mb-1">
                    Product
                  </label>
                  <select
                    id="wos-prod"
                    value={targetProductId}
                    onChange={(e) => setSelectedProductId(e.target.value)}
                    className="w-full px-3 py-2 tn-input rounded-lg text-sm"
                  >
                    {products.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.brand} — {p.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label htmlFor="wos-stage" className="block font-medium text-[var(--tn-text-secondary)] mb-1">
                      Event Stage
                    </label>
                    <select
                      id="wos-stage"
                      value={stage}
                      onChange={(e) => setStage(e.target.value as LifecycleStage)}
                      className="w-full px-3 py-2 tn-input rounded-lg"
                    >
                      <option value="MAINTENANCE">Maintenance</option>
                      <option value="REPAIR">Repair</option>
                      <option value="WARRANTY">Warranty Claim</option>
                      <option value="RESOLUTION">Resolution</option>
                      <option value="DISPOSAL">Disposal / Recycling</option>
                    </select>
                  </div>
                  <div>
                    <label htmlFor="wos-date" className="block font-medium text-[var(--tn-text-secondary)] mb-1">
                      Date
                    </label>
                    <input
                      id="wos-date"
                      type="date"
                      value={eventDate}
                      onChange={(e) => setEventDate(e.target.value)}
                      className="w-full px-3 py-2 tn-input rounded-lg"
                    />
                  </div>
                </div>

                <div>
                  <label htmlFor="wos-title" className="block font-medium text-[var(--tn-text-secondary)] mb-1">
                    Service Title *
                  </label>
                  <input
                    id="wos-title"
                    type="text"
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    placeholder="e.g., Annual filter clean & seal inspection"
                    className="w-full px-3 py-2 text-sm tn-input rounded-lg"
                  />
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label htmlFor="wos-provider" className="block font-medium text-[var(--tn-text-secondary)] mb-1">
                      Service Provider
                    </label>
                    <input
                      id="wos-provider"
                      type="text"
                      value={providerName}
                      onChange={(e) => setProviderName(e.target.value)}
                      placeholder="Optional"
                      className="w-full px-3 py-2 tn-input rounded-lg"
                    />
                  </div>
                  <div>
                    <label htmlFor="wos-cost" className="block font-medium text-[var(--tn-text-secondary)] mb-1">
                      Cost
                    </label>
                    <input
                      id="wos-cost"
                      type="text"
                      value={cost}
                      onChange={(e) => setCost(e.target.value)}
                      placeholder="e.g., 450"
                      className="w-full px-3 py-2 font-mono tn-input rounded-lg"
                    />
                  </div>
                </div>

                <div>
                  <label htmlFor="wos-desc" className="block font-medium text-[var(--tn-text-secondary)] mb-1">
                    Notes / Work Completed *
                  </label>
                  <textarea
                    id="wos-desc"
                    rows={2}
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    placeholder="Summary of maintenance, repair invoice, or warranty response..."
                    className="w-full px-3 py-2 tn-input rounded-lg"
                  />
                </div>

                <button
                  type="submit"
                  disabled={addMutation.isPending}
                  className="w-full py-2 px-4 text-xs font-medium text-white bg-blue-600 hover:bg-blue-500 rounded-lg disabled:opacity-60"
                >
                  {addMutation.isPending ? 'Recording...' : 'Record Lifecycle Event'}
                </button>
              </form>
            )}
          </section>

          <section className="tn-panel rounded-xl p-6 space-y-4">
            <div className="flex items-center gap-2">
              <CalendarClock className="w-4 h-4 text-[var(--tn-text-secondary)]" aria-hidden="true" />
              <h2 className="font-display text-base font-semibold text-[var(--tn-text-primary)]">
                Recent Household Lifecycle Feed
              </h2>
            </div>

            {events.length === 0 ? (
              <p className="text-xs text-[var(--tn-text-muted)]">No lifecycle events logged yet.</p>
            ) : (
              <div className="space-y-3">
                {events.slice(0, 8).map((evt) => {
                  const prod = products.find((p) => p.id === evt.productId);
                  return (
                    <div key={evt.id} className="p-3 rounded-lg tn-panel-elevated text-xs">
                      <div className="flex justify-between gap-2 mb-0.5">
                        <span className="font-semibold text-[var(--tn-text-primary)]">{evt.title}</span>
                        <span className="font-mono text-[var(--tn-text-muted)] tabular-nums shrink-0">{evt.eventDate}</span>
                      </div>
                      <p className="text-[var(--tn-text-muted)] mb-1">
                        {evt.stage.replace('_', ' ')}
                        {prod ? ` · ${prod.name}` : ''}
                      </p>
                      <p className="text-[var(--tn-text-secondary)]">{evt.description}</p>
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        </div>
      </div>
    </AppShell>
  );
}
