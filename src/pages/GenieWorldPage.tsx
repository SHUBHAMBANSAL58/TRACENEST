import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { Box } from 'lucide-react';
import { AppShell } from '../components/AppShell';
import { GenieWorldStudio } from '../components/ai/GenieWorldStudio';
import { useAuth } from '../context/AuthContext';
import { fetchNotifications } from '../lib/dataService';

export function GenieWorldPage() {
  const { user, apiFetch } = useAuth();
  const notificationsQuery = useQuery({
    queryKey: ['notifications', user?.uid],
    queryFn: () => fetchNotifications(user!, apiFetch),
    enabled: Boolean(user),
  });
  const unreadCount = (notificationsQuery.data || []).filter((n) => !n.isRead).length;

  return (
    <AppShell
      title="Playable World Twin Studio"
      breadcrumb="TRACENEST / Genie 4 Worlds"
      unreadCount={unreadCount}
      primaryAction={
        <Link
          to="/horizon"
          className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-white bg-blue-600 hover:bg-blue-500 rounded-lg whitespace-nowrap"
        >
          <Box className="w-3.5 h-3.5" aria-hidden="true" />
          3D Assembly Lab
        </Link>
      }
    >
      <GenieWorldStudio />
    </AppShell>
  );
}
