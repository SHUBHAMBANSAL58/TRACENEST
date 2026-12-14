export interface RouteSeoMetadata {
  title: string;
  description: string;
  robots: 'index, follow' | 'noindex, nofollow';
  isNotFound?: boolean;
}

const DEFAULT_PUBLIC_DESC =
  'Maintain verifiable records of your products, inspect deterministic safety recall matches, and monitor warranty timelines with TRACENEST.';

const PRIVATE_WORKSPACE_DESC =
  'TRACENEST private product safety workspace for inventory vault, recall matching, SBOM compliance, and lifecycle governance.';

interface StaticRouteMeta {
  path: string;
  title: string;
  description: string;
  robots: 'index, follow' | 'noindex, nofollow';
}

const STATIC_ROUTES: StaticRouteMeta[] = [
  {
    path: '/',
    title: 'TRACENEST — Know What You Own. Know What Could Put It at Risk.',
    description: DEFAULT_PUBLIC_DESC,
    robots: 'index, follow',
  },
  {
    path: '/radar',
    title: 'Recall Radar — Verified Safety Notices | TRACENEST',
    description:
      'Browse human-verified product recall notices with affected models, batches, and official issuing authority links.',
    robots: 'index, follow',
  },
  {
    path: '/trustscan',
    title: 'TrustScan — Instant Recall Identifier Check | TRACENEST',
    description:
      'Run deterministic brand, model, batch, and serial recall checks against verified safety bulletins.',
    robots: 'index, follow',
  },
  {
    path: '/intelligence',
    title: 'AI Product Intelligence & Grounded Research | TRACENEST',
    description:
      'Ask grounded safety questions, run document analysis, and assemble evidence-cited investigation dossiers.',
    robots: 'index, follow',
  },
  {
    path: '/maps',
    title: 'Geospatial Supply & Incident Maps | TRACENEST',
    description: 'Inspect supplier corridors, facility hubs, and verified recall notice origin coordinates.',
    robots: 'index, follow',
  },
  {
    path: '/worlds',
    title: 'Genie Interactive Safety Environments | TRACENEST',
    description: 'Explore interactive spatial product safety inspection simulations inside TRACENEST.',
    robots: 'index, follow',
  },
  {
    path: '/game',
    title: 'Sentinel Drift Simulator — Safety Training | TRACENEST',
    description: 'Interactive recall triage and safety inspection hazard simulator.',
    robots: 'index, follow',
  },
  {
    path: '/login',
    title: 'Sign In | TRACENEST',
    description: 'Sign in to access your private TRACENEST Product Safety Vault.',
    robots: 'noindex, nofollow',
  },
  {
    path: '/register',
    title: 'Create Account | TRACENEST',
    description: 'Create a TRACENEST account to register products and receive verified recall alerts.',
    robots: 'noindex, nofollow',
  },
  {
    path: '/forgot-password',
    title: 'Reset Password | TRACENEST',
    description: 'Recover access to your TRACENEST account.',
    robots: 'noindex, nofollow',
  },
  {
    path: '/dashboard',
    title: 'Nexus Command Centre | TRACENEST',
    description: PRIVATE_WORKSPACE_DESC,
    robots: 'noindex, nofollow',
  },
  {
    path: '/vault',
    title: 'My Product Vault | TRACENEST',
    description: PRIVATE_WORKSPACE_DESC,
    robots: 'noindex, nofollow',
  },
  {
    path: '/vault/new',
    title: 'Register Product | TRACENEST',
    description: PRIVATE_WORKSPACE_DESC,
    robots: 'noindex, nofollow',
  },
  {
    path: '/warranty',
    title: 'Warranty OS & Coverage Timeline | TRACENEST',
    description: PRIVATE_WORKSPACE_DESC,
    robots: 'noindex, nofollow',
  },
  {
    path: '/cyber',
    title: 'Cyber & Software Bill of Materials Passport | TRACENEST',
    description: PRIVATE_WORKSPACE_DESC,
    robots: 'noindex, nofollow',
  },
  {
    path: '/regulatory',
    title: 'Regulatory Command & Evidence | TRACENEST',
    description: PRIVATE_WORKSPACE_DESC,
    robots: 'noindex, nofollow',
  },
  {
    path: '/engineering',
    title: 'Engineering BOM & ECO Workbench | TRACENEST',
    description: PRIVATE_WORKSPACE_DESC,
    robots: 'noindex, nofollow',
  },
  {
    path: '/horizon',
    title: 'Horizon Observatory | TRACENEST',
    description: PRIVATE_WORKSPACE_DESC,
    robots: 'noindex, nofollow',
  },
  {
    path: '/supply-chain',
    title: 'Supply Chain Control Tower | TRACENEST',
    description: PRIVATE_WORKSPACE_DESC,
    robots: 'noindex, nofollow',
  },
  {
    path: '/omniverse',
    title: 'Omniverse Quality & CAPA OS | TRACENEST',
    description: PRIVATE_WORKSPACE_DESC,
    robots: 'noindex, nofollow',
  },
  {
    path: '/titan',
    title: 'Titan Materials & Spec Studio | TRACENEST',
    description: PRIVATE_WORKSPACE_DESC,
    robots: 'noindex, nofollow',
  },
  {
    path: '/insights',
    title: 'Safety Insights & Risk Analytics | TRACENEST',
    description: PRIVATE_WORKSPACE_DESC,
    robots: 'noindex, nofollow',
  },
  {
    path: '/notifications',
    title: 'Safety Notifications | TRACENEST',
    description: PRIVATE_WORKSPACE_DESC,
    robots: 'noindex, nofollow',
  },
  {
    path: '/chat',
    title: 'Google Chat Safety Bridge | TRACENEST',
    description: PRIVATE_WORKSPACE_DESC,
    robots: 'noindex, nofollow',
  },
  {
    path: '/settings',
    title: 'Workspace & Visual Settings | TRACENEST',
    description: PRIVATE_WORKSPACE_DESC,
    robots: 'noindex, nofollow',
  },
  {
    path: '/admin',
    title: 'Admin & Verification Command | TRACENEST',
    description: PRIVATE_WORKSPACE_DESC,
    robots: 'noindex, nofollow',
  },
];

function normalizePathname(pathname: string): string {
  if (!pathname) return '/';
  const cleaned = pathname.replace(/\/+$/, '');
  return cleaned === '' ? '/' : cleaned;
}

export function resolveRouteMetadata(pathname: string): RouteSeoMetadata {
  const path = normalizePathname(pathname);

  const exact = STATIC_ROUTES.find((route) => route.path === path);
  if (exact) {
    return {
      title: exact.title,
      description: exact.description,
      robots: exact.robots,
    };
  }

  if (/^\/radar\/[^/]+$/.test(path)) {
    return {
      title: 'Safety Notice Details — Recall Radar | TRACENEST',
      description:
        'Inspect affected models, batch numbers, hazard details, and official issuing authority links for this notice.',
      robots: 'index, follow',
    };
  }

  if (/^\/passport\/[^/]+$/.test(path)) {
    return {
      title: 'Digital Product Passport | TRACENEST',
      description:
        'Privacy-sanitized public digital product passport showing disclosed identifiers, warranty, and recall match state.',
      robots: 'noindex, nofollow',
    };
  }

  if (/^\/vault\/[^/]+(\/edit)?$/.test(path)) {
    return {
      title: path.endsWith('/edit') ? 'Edit Product Record | TRACENEST' : 'Product Inspection Details | TRACENEST',
      description: PRIVATE_WORKSPACE_DESC,
      robots: 'noindex, nofollow',
    };
  }

  if (/^\/admin\/(notices|verification|users|audit-logs)$/.test(path)) {
    return {
      title: 'Admin & Verification Command | TRACENEST',
      description: PRIVATE_WORKSPACE_DESC,
      robots: 'noindex, nofollow',
    };
  }

  return {
    title: 'Page Not Found (404) | TRACENEST',
    description: 'The requested TRACENEST page could not be found.',
    robots: 'noindex, nofollow',
    isNotFound: true,
  };
}
