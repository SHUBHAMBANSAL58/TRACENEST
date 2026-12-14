import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { Globe2, Network } from 'lucide-react';
import { AppShell } from '../components/AppShell';
import { SupplyChainGeoMap } from '../components/maps/SupplyChainGeoMap';
import { useAuth } from '../context/AuthContext';
import { fetchNotifications } from '../lib/dataService';

export function GeoMapsPage() {
  const { user, apiFetch } = useAuth();
  const notificationsQuery = useQuery({
    queryKey: ['notifications', user?.uid],
    queryFn: () => fetchNotifications(user!, apiFetch),
    enabled: Boolean(user),
  });
  const unreadCount = (notificationsQuery.data || []).filter((n) => !n.isRead).length;

  return (
    <AppShell
      title="Geo Supply Maps"
      breadcrumb="TRACENEST / Geo Supply Maps"
      unreadCount={unreadCount}
      primaryAction={
        <Link
          to="/supply-chain"
          className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-white bg-blue-600 hover:bg-blue-500 rounded-lg whitespace-nowrap"
        >
          <Network className="w-3.5 h-3.5" aria-hidden="true" />
          Supplier Network
        </Link>
      }
    >
      <div className="tn-hero-chamber tn-rim-iridescent rounded-xl p-5 mb-6 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex items-start gap-3">
          <div className="w-10 h-10 rounded-xl bg-cyan-500/15 border border-cyan-400/35 flex items-center justify-center text-cyan-400 shrink-0">
            <Globe2 className="w-5 h-5" aria-hidden="true" />
          </div>
          <div>
            <h2 className="font-display text-base font-semibold text-[var(--tn-text-primary)]">
              Live Geospatial Facility Atlas &amp; Corridor Routing
            </h2>
            <p className="text-xs text-[var(--tn-text-secondary)] mt-1 max-w-2xl">
              Locate Tier-1 manufacturing plants, regional BIS/EU testing depots, and warranty service centers on Google Maps. Discover hubs with Places search, compute overland corridors, and save pins to Firestore.
            </p>
          </div>
        </div>
      </div>

      <SupplyChainGeoMap />
    </AppShell>
  );
}
