import { useEffect, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Link, useParams } from 'react-router-dom';
import { ShieldAlert } from 'lucide-react';
import { AmbientUniverseBackground } from '../components/AmbientUniverseBackground';
import { HolographicPassportStage } from '../components/HolographicPassportStage';
import { GeometricLoader } from '../components/StatePrimitives';
import { fetchPublicPassport } from '../lib/dataService';
import { computeSha256Hex } from '../lib/v10Analytics';

export function PublicPassportPage() {
  const { shareId } = useParams();

  const passportQuery = useQuery({
    queryKey: ['public-passport', shareId],
    queryFn: () => fetchPublicPassport(shareId!),
    enabled: Boolean(shareId),
  });

  const passport = passportQuery.data;
  const [snapshotDigest, setSnapshotDigest] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    if (!passport) {
      setSnapshotDigest(null);
      return;
    }
    computeSha256Hex(JSON.stringify(passport))
      .then((hex) => {
        if (active) setSnapshotDigest(hex);
      })
      .catch(() => {
        if (active) setSnapshotDigest(null);
      });
    return () => {
      active = false;
    };
  }, [passport]);

  return (
    <div className="min-h-screen bg-[var(--tn-bg)] text-[var(--tn-text-primary)] flex flex-col relative">
      <AmbientUniverseBackground spatialEnvId="cyber" />

      <header
        className="h-16 border-b border-[var(--tn-border)] px-4 sm:px-8 flex items-center justify-between relative z-20 backdrop-blur-md"
        style={{ backgroundColor: 'var(--tn-surface-glass)' }}
      >
        <Link to="/" className="font-display text-lg font-bold tracking-tight text-[var(--tn-text-primary)]">
          TRACENEST
        </Link>
        <div className="flex items-center gap-4 text-xs font-medium">
          <Link to="/radar" className="text-[var(--tn-text-secondary)] hover:text-[var(--tn-text-primary)]">
            Recall Radar
          </Link>
          <Link to="/trustscan" className="text-sky-600 dark:text-cyan-400 hover:underline">
            TrustScan Check
          </Link>
        </div>
      </header>

      <main className="flex-1 max-w-3xl w-full mx-auto px-4 sm:px-6 py-8 sm:py-12 relative z-10">
        {passportQuery.isLoading ? (
          <div className="tn-panel rounded-xl p-8">
            <GeometricLoader label="Loading verified public passport..." />
          </div>
        ) : !passport ? (
          <div className="tn-panel rounded-xl p-10 text-center space-y-3">
            <ShieldAlert className="w-8 h-8 text-[var(--tn-text-muted)] mx-auto" aria-hidden="true" />
            <h1 className="font-display text-xl font-bold text-[var(--tn-text-primary)]">
              Shared Product Passport Unavailable
            </h1>
            <p className="text-sm text-[var(--tn-text-secondary)] max-w-md mx-auto">
              This Digital Product Passport link has been revoked by its owner or does not exist.
            </p>
            <div className="pt-2">
              <Link
                to="/radar"
                className="inline-flex px-4 py-2 text-xs font-medium text-white bg-blue-600 rounded-lg hover:bg-blue-500"
              >
                Browse Public Recall Radar
              </Link>
            </div>
          </div>
        ) : (
          <HolographicPassportStage passport={passport} snapshotDigest={snapshotDigest} />
        )}
      </main>
    </div>
  );
}
