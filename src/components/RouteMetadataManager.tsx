import { useEffect } from 'react';
import { useLocation } from 'react-router-dom';
import { resolveRouteMetadata } from '../lib/routeMetadata';

function upsertMetaTag(attr: 'name' | 'property', key: string, content: string) {
  let tag = document.head.querySelector(`meta[${attr}="${key}"]`) as HTMLMetaElement | null;
  if (!tag) {
    tag = document.createElement('meta');
    tag.setAttribute(attr, key);
    document.head.appendChild(tag);
  }
  tag.setAttribute('content', content);
}

function upsertCanonicalLink(href: string) {
  let link = document.head.querySelector('link[rel="canonical"]') as HTMLLinkElement | null;
  if (!link) {
    link = document.createElement('link');
    link.setAttribute('rel', 'canonical');
    document.head.appendChild(link);
  }
  link.setAttribute('href', href);
}

export function RouteMetadataManager() {
  const location = useLocation();

  useEffect(() => {
    const meta = resolveRouteMetadata(location.pathname);
    document.title = meta.title;
    upsertMetaTag('name', 'description', meta.description);
    upsertMetaTag('name', 'robots', meta.robots);
    upsertMetaTag('property', 'og:title', meta.title);
    upsertMetaTag('property', 'og:description', meta.description);

    const canonicalUrl = `${window.location.origin}${location.pathname}`;
    upsertMetaTag('property', 'og:url', canonicalUrl);
    upsertCanonicalLink(canonicalUrl);
  }, [location.pathname]);

  return null;
}
