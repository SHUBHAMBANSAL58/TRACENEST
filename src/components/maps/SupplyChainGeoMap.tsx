import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AdvancedMarker,
  APIProvider,
  InfoWindow,
  Map as GoogleMap,
  Pin,
  useMap,
  useMapsLibrary,
} from '@vis.gl/react-google-maps';
import { BookmarkPlus, Compass, MapPin, Navigation, Route as RouteIcon, Search, Trash2 } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import {
  deleteAiWorkspaceRecord,
  listAiWorkspaceRecords,
  saveAiWorkspaceRecord,
  type AiWorkspaceRecord,
} from '../../lib/firestoreSync';

export interface SupplyHubNode {
  id: string;
  name: string;
  role: 'factory' | 'port' | 'warehouse' | 'service_center' | 'custom';
  address: string;
  lat: number;
  lng: number;
  riskNote: string;
  placeId?: string;
}

const DEFAULT_SUPPLY_HUBS: SupplyHubNode[] = [
  {
    id: 'hub_shenzhen',
    name: 'Shenzhen Battery & Cell Hub',
    role: 'factory',
    address: 'Nanshan District, Shenzhen, China',
    lat: 22.5431,
    lng: 114.0579,
    riskNote: 'Tier-1 LiFePO4 & power electronics assembly cluster',
  },
  {
    id: 'hub_singapore',
    name: 'Port of Singapore Transshipment',
    role: 'port',
    address: 'Pasir Panjang Terminal, Singapore',
    lat: 1.2764,
    lng: 103.7915,
    riskNote: 'Primary Asia-Europe-India maritime consolidation gateway',
  },
  {
    id: 'hub_chennai',
    name: 'Chennai Hardware Assembly & BIS Lab',
    role: 'service_center',
    address: 'Sriperumbudur Industrial Corridor, Chennai, India',
    lat: 12.9675,
    lng: 79.9419,
    riskNote: 'Regional compliance testing & warranty replacement depot',
  },
  {
    id: 'hub_bengaluru',
    name: 'Bengaluru Firmware & EMC Lab',
    role: 'service_center',
    address: 'Electronic City Phase 1, Bengaluru, India',
    lat: 12.8452,
    lng: 77.6602,
    riskNote: 'Connected overland safety testing & spares hub',
  },
  {
    id: 'hub_rotterdam',
    name: 'Rotterdam EU DPP Distribution Port',
    role: 'warehouse',
    address: 'Maasvlakte II, Rotterdam, Netherlands',
    lat: 51.9554,
    lng: 4.0419,
    riskNote: 'EU GPSR & CRA customs verification gateway',
  },
  {
    id: 'hub_san_jose',
    name: 'Silicon Valley R&D & Telemetry HQ',
    role: 'service_center',
    address: 'North First Street, San Jose, CA, USA',
    lat: 37.3861,
    lng: -121.9289,
    riskNote: 'Firmware SBOM signing & North American warranty desk',
  },
];

function getHubPinStyle(role: SupplyHubNode['role']) {
  if (role === 'factory') return { background: '#ef4444', borderColor: '#fecaca', glyphColor: '#ffffff' };
  if (role === 'port') return { background: '#0ea5e9', borderColor: '#bae6fd', glyphColor: '#082f49' };
  if (role === 'warehouse') return { background: '#10b981', borderColor: '#a7f3d0', glyphColor: '#022c22' };
  if (role === 'custom') return { background: '#a855f7', borderColor: '#e9d5ff', glyphColor: '#ffffff' };
  return { background: '#f59e0b', borderColor: '#fde68a', glyphColor: '#451a03' };
}

interface InnerMapControllerProps {
  hubs: SupplyHubNode[];
  selectedHubId: string | null;
  onSelectHub: (id: string | null) => void;
  onAddHub: (hub: SupplyHubNode) => void;
  originHubId: string;
  destHubId: string;
  routeTriggerSeq: number;
  onRouteResult: (res: { distanceText: string; durationText: string } | null, error?: string) => void;
  searchQuery: string;
  searchTriggerSeq: number;
  onSearchResults: (results: SupplyHubNode[], error?: string) => void;
}

function InnerSupplyMapController({
  hubs,
  selectedHubId,
  onSelectHub,
  onAddHub,
  originHubId,
  destHubId,
  routeTriggerSeq,
  onRouteResult,
  searchQuery,
  searchTriggerSeq,
  onSearchResults,
}: InnerMapControllerProps) {
  const map = useMap();
  const placesLib = useMapsLibrary('places') as any;
  const routesLib = useMapsLibrary('routes') as any;
  const autocompleteHostRef = useRef<HTMLDivElement | null>(null);
  const polylinesRef = useRef<Array<{ setMap: (m: unknown) => void }>>([]);
  const lastRouteKeyRef = useRef<string>('');
  const lastSearchKeyRef = useRef<string>('');
  const onAddHubRef = useRef(onAddHub);
  onAddHubRef.current = onAddHub;
  const onRouteResultRef = useRef(onRouteResult);
  onRouteResultRef.current = onRouteResult;
  const onSearchResultsRef = useRef(onSearchResults);
  onSearchResultsRef.current = onSearchResults;

  // Imperative PlaceAutocompleteElement mounting (CF8 compliance)
  useEffect(() => {
    const host = autocompleteHostRef.current;
    if (!placesLib || !host) return;

    host.innerHTML = '';
    const pac = new placesLib.PlaceAutocompleteElement({
      internalUsageAttributionIds: ['gmp_mcp_codeassist_v1_aistudio'],
    });
    pac.className = 'w-full block rounded-lg border border-slate-700 bg-slate-900 text-slate-100';

    const handleSelect = async (event: any) => {
      try {
        const place = event?.placePrediction?.toPlace?.();
        if (!place) return;
        await place.fetchFields({
          fields: ['displayName', 'formattedAddress', 'location', 'id'],
        });
        const loc = place.location;
        if (!loc) return;
        const lat = typeof loc.lat === 'function' ? loc.lat() : Number(loc.lat);
        const lng = typeof loc.lng === 'function' ? loc.lng() : Number(loc.lng);
        const newHub: SupplyHubNode = {
          id: `custom_${place.id || Date.now()}`,
          name: place.displayName || 'Verified Supply Hub',
          role: 'custom',
          address: place.formattedAddress || `${lat.toFixed(4)}, ${lng.toFixed(4)}`,
          lat,
          lng,
          riskNote: 'Added via Google Places Autocomplete verification',
          placeId: place.id,
        };
        onAddHubRef.current(newHub);
        map?.panTo({ lat, lng });
        map?.setZoom(11);
      } catch (err) {
        console.error('PlaceAutocomplete fetchFields failed:', err);
      }
    };

    pac.addEventListener('gmp-select', handleSelect);
    host.appendChild(pac);

    return () => {
      pac.removeEventListener('gmp-select', handleSelect);
      if (host.contains(pac)) {
        host.removeChild(pac);
      }
    };
  }, [map, placesLib]);

  // Text search via Place.searchByText (halting on 429/403/400 without retry)
  useEffect(() => {
    if (!placesLib || searchTriggerSeq === 0) return;
    const trimmed = searchQuery.trim();
    if (!trimmed) return;
    const reqKey = `${searchTriggerSeq}:${trimmed}`;
    if (lastSearchKeyRef.current === reqKey) return;
    lastSearchKeyRef.current = reqKey;

    let cancelled = false;
    placesLib.Place.searchByText({
      textQuery: trimmed,
      fields: ['displayName', 'formattedAddress', 'location', 'id'],
      maxResultCount: 5,
    })
      .then(({ places }: { places?: any[] }) => {
        if (cancelled) return;
        const mapped: SupplyHubNode[] = (places || [])
          .filter((p: any) => Boolean(p.location))
          .map((p: any, idx: number) => {
            const loc = p.location;
            const lat = typeof loc.lat === 'function' ? loc.lat() : Number(loc.lat);
            const lng = typeof loc.lng === 'function' ? loc.lng() : Number(loc.lng);
            return {
              id: `search_${p.id || idx}_${Date.now()}`,
              name: p.displayName || trimmed,
              role: 'service_center',
              address: p.formattedAddress || `${lat.toFixed(4)}, ${lng.toFixed(4)}`,
              lat,
              lng,
              riskNote: 'Discovered via Places Text Search',
              placeId: p.id,
            };
          });
        if (mapped[0] && map) {
          map.panTo({ lat: mapped[0].lat, lng: mapped[0].lng });
          map.setZoom(9);
        }
        onSearchResultsRef.current(mapped);
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        const msg = err instanceof Error ? err.message : String(err);
        onSearchResultsRef.current([], msg);
      });

    return () => {
      cancelled = true;
    };
  }, [map, placesLib, searchQuery, searchTriggerSeq]);

  // Compute Routes via modern Route.computeRoutes() (Zero-Legacy + ref-managed Polylines)
  useEffect(() => {
    if (!routesLib || !map || routeTriggerSeq === 0) return;
    const origin = hubs.find((h) => h.id === originHubId);
    const dest = hubs.find((h) => h.id === destHubId);
    if (!origin || !dest || origin.id === dest.id) return;

    const reqKey = `${routeTriggerSeq}:${origin.id}->${dest.id}`;
    if (lastRouteKeyRef.current === reqKey) return;
    lastRouteKeyRef.current = reqKey;

    // Clear previous polylines
    for (const p of polylinesRef.current) {
      p.setMap(null);
    }
    polylinesRef.current = [];

    let cancelled = false;
    const gMaps = (window as unknown as { google?: { maps?: any } }).google?.maps;
    routesLib.Route.computeRoutes({
      origin: { lat: origin.lat, lng: origin.lng },
      destination: { lat: dest.lat, lng: dest.lng },
      travelMode: gMaps?.TravelMode?.DRIVING ?? 'DRIVING',
      fields: ['durationMillis', 'distanceMeters', 'path', 'localizedValues'],
    })
      .then(({ routes }: { routes?: any[] }) => {
        if (cancelled) return;
        const primary = routes?.[0];
        if (!primary) {
          onRouteResultRef.current(null, 'No overland driving corridor found between those hubs (try hubs on the same landmass).');
          return;
        }
        const created = primary.createPolylines({
          polylineOptions: {
            strokeColor: '#35DFFF',
            strokeOpacity: 0.92,
            strokeWeight: 5,
          },
        });
        for (const poly of created) {
          poly.setMap(map);
        }
        polylinesRef.current = created;

        if (gMaps?.LatLngBounds) {
          const bounds = new gMaps.LatLngBounds();
          bounds.extend({ lat: origin.lat, lng: origin.lng });
          bounds.extend({ lat: dest.lat, lng: dest.lng });
          map.fitBounds(bounds, 72);
        }

        const distKm = primary.distanceMeters ? `${(primary.distanceMeters / 1000).toFixed(1)} km` : primary.localizedValues?.distance || 'Calculated';
        const durMins = primary.durationMillis ? `${Math.round(primary.durationMillis / 60000)} mins` : primary.localizedValues?.duration || 'Calculated';
        onRouteResultRef.current({ distanceText: distKm, durationText: durMins });
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        const msg = err instanceof Error ? err.message : String(err);
        onRouteResultRef.current(null, msg);
      });

    return () => {
      cancelled = true;
    };
  }, [destHubId, hubs, map, originHubId, routeTriggerSeq, routesLib]);

  // Clean up polylines on unmount
  useEffect(() => {
    return () => {
      for (const p of polylinesRef.current) {
        p.setMap(null);
      }
      polylinesRef.current = [];
    };
  }, []);

  const selectedHub = useMemo(
    () => hubs.find((h) => h.id === selectedHubId) || null,
    [hubs, selectedHubId],
  );

  return (
    <div className="space-y-3">
      <div className="flex flex-col sm:flex-row gap-2 items-stretch sm:items-center">
        <div className="flex-1 min-w-0">
          <p className="text-[11px] font-mono text-[var(--tn-text-muted)] mb-1">
            Add Supply Facility via Places Autocomplete
          </p>
          <div ref={autocompleteHostRef} className="min-h-[40px]" />
        </div>
      </div>

      <div className="h-[520px] w-full rounded-xl overflow-hidden border border-[var(--tn-border)] relative">
        <GoogleMap
          mapId="DEMO_MAP_ID"
          internalUsageAttributionIds={['gmp_mcp_codeassist_v1_aistudio']}
          defaultCenter={{ lat: 21.5, lng: 76.5 }}
          defaultZoom={3}
          gestureHandling="greedy"
          style={{ width: '100%', height: '100%' }}
        >
          {hubs.map((hub) => {
            const style = getHubPinStyle(hub.role);
            return (
              <AdvancedMarker
                key={hub.id}
                position={{ lat: hub.lat, lng: hub.lng }}
                title={hub.name}
                onClick={() => {
                  onSelectHub(hub.id);
                  map?.panTo({ lat: hub.lat, lng: hub.lng });
                }}
              >
                <Pin
                  background={style.background}
                  borderColor={style.borderColor}
                  glyphColor={style.glyphColor}
                />
              </AdvancedMarker>
            );
          })}

          {selectedHub && (
            <InfoWindow
              position={{ lat: selectedHub.lat, lng: selectedHub.lng }}
              onCloseClick={() => onSelectHub(null)}
            >
              <div className="text-slate-900 max-w-xs p-1 space-y-1">
                <p className="font-semibold text-sm">{selectedHub.name}</p>
                <p className="text-xs text-slate-600">{selectedHub.address}</p>
                <p className="text-xs text-slate-700">{selectedHub.riskNote}</p>
                <p className="font-mono text-[10px] text-slate-500">
                  {selectedHub.lat.toFixed(4)}, {selectedHub.lng.toFixed(4)}
                </p>
              </div>
            </InfoWindow>
          )}
        </GoogleMap>
      </div>
    </div>
  );
}

export function SupplyChainGeoMap() {
  const { user } = useAuth();
  const apiKey = import.meta.env.VITE_GOOGLE_MAPS_API_KEY || '';

  const [hubs, setHubs] = useState<SupplyHubNode[]>(DEFAULT_SUPPLY_HUBS);
  const [selectedHubId, setSelectedHubId] = useState<string | null>(DEFAULT_SUPPLY_HUBS[2].id);
  const [originHubId, setOriginHubId] = useState<string>(DEFAULT_SUPPLY_HUBS[2].id);
  const [destHubId, setDestHubId] = useState<string>(DEFAULT_SUPPLY_HUBS[3].id);
  const [routeTriggerSeq, setRouteTriggerSeq] = useState(0);
  const [routeSummary, setRouteSummary] = useState<{ distanceText: string; durationText: string } | null>(null);
  const [mapError, setMapError] = useState<string | null>(null);

  const [searchQuery, setSearchQuery] = useState('authorized electronics service center Chennai');
  const [searchTriggerSeq, setSearchTriggerSeq] = useState(0);

  const [savedHubRecords, setSavedHubRecords] = useState<AiWorkspaceRecord[]>([]);
  const [savingHub, setSavingHub] = useState(false);

  const refreshSavedHubs = useCallback(async () => {
    try {
      const list = await listAiWorkspaceRecords(user, 'map_hub');
      setSavedHubRecords(list);
    } catch {
      // ignore initial offline read failure
    }
  }, [user]);

  useEffect(() => {
    void refreshSavedHubs();
  }, [refreshSavedHubs]);

  const selectedHub = useMemo(
    () => hubs.find((h) => h.id === selectedHubId) || null,
    [hubs, selectedHubId],
  );

  const handleAddHub = useCallback((hub: SupplyHubNode) => {
    setHubs((prev) => {
      if (prev.some((p) => p.id === hub.id)) return prev;
      return [hub, ...prev];
    });
    setSelectedHubId(hub.id);
    setMapError(null);
  }, []);

  const handleSaveSelectedHub = async () => {
    if (!selectedHub) return;
    setSavingHub(true);
    try {
      await saveAiWorkspaceRecord(user, {
        id: `hub_${selectedHub.id}`,
        recordType: 'map_hub',
        title: selectedHub.name,
        summary: `${selectedHub.role.toUpperCase()} · ${selectedHub.address}`,
        payload: {
          lat: selectedHub.lat,
          lng: selectedHub.lng,
          placeId: selectedHub.placeId || '',
          riskNote: selectedHub.riskNote,
          role: selectedHub.role,
          address: selectedHub.address,
        },
      });
      await refreshSavedHubs();
    } catch (err) {
      setMapError(err instanceof Error ? err.message : 'Unable to save hub to Firestore.');
    } finally {
      setSavingHub(false);
    }
  };

  const handleLoadSavedHub = (rec: AiWorkspaceRecord) => {
    try {
      const parsed = JSON.parse(rec.payloadJson) as Partial<SupplyHubNode>;
      if (typeof parsed.lat === 'number' && typeof parsed.lng === 'number') {
        handleAddHub({
          id: rec.id,
          name: rec.title,
          role: parsed.role || 'custom',
          address: parsed.address || rec.summary,
          lat: parsed.lat,
          lng: parsed.lng,
          riskNote: parsed.riskNote || rec.summary,
          placeId: parsed.placeId,
        });
      }
    } catch {
      // ignore malformed payload
    }
  };

  if (!apiKey) {
    return (
      <div className="tn-panel rounded-xl p-6 space-y-2 border border-amber-500/40 bg-amber-500/10">
        <p className="font-semibold text-sm text-[var(--tn-text-primary)]">
          Google Maps API key is not configured
        </p>
        <p className="text-xs text-[var(--tn-text-secondary)]">
          Add <code className="font-mono">VITE_GOOGLE_MAPS_API_KEY</code> in Settings &gt; Secrets to enable the interactive Supply Chain &amp; Compliance Map.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {/* Controls & Route Planner */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <div className="lg:col-span-6 tn-panel rounded-xl p-4 space-y-3">
          <div className="flex items-center gap-2">
            <Search className="w-4 h-4 text-[var(--tn-cyan)]" aria-hidden="true" />
            <h3 className="font-display text-sm font-semibold text-[var(--tn-text-primary)]">
              Discover Repair Depots &amp; Logistics Hubs (Places API)
            </h3>
          </div>
          <div className="flex gap-2">
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="e.g., authorized electronics repair center Bengaluru"
              className="tn-input flex-1 px-3 py-2 text-xs"
            />
            <button
              type="button"
              onClick={() => {
                setMapError(null);
                setSearchTriggerSeq((s) => s + 1);
              }}
              className="px-4 py-2 text-xs font-medium text-white bg-blue-600 hover:bg-blue-500 rounded-lg whitespace-nowrap"
            >
              Search Places
            </button>
          </div>
        </div>

        <div className="lg:col-span-6 tn-panel rounded-xl p-4 space-y-3">
          <div className="flex items-center gap-2">
            <RouteIcon className="w-4 h-4 text-[var(--tn-cyan)]" aria-hidden="true" />
            <h3 className="font-display text-sm font-semibold text-[var(--tn-text-primary)]">
              Overland Corridor Routing (Routes API)
            </h3>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            <select
              aria-label="Route origin hub"
              value={originHubId}
              onChange={(e) => setOriginHubId(e.target.value)}
              className="tn-input px-2.5 py-2 text-xs"
            >
              {hubs.map((h) => (
                <option key={h.id} value={h.id}>
                  From: {h.name}
                </option>
              ))}
            </select>
            <select
              aria-label="Route destination hub"
              value={destHubId}
              onChange={(e) => setDestHubId(e.target.value)}
              className="tn-input px-2.5 py-2 text-xs"
            >
              {hubs.map((h) => (
                <option key={h.id} value={h.id}>
                  To: {h.name}
                </option>
              ))}
            </select>
            <button
              type="button"
              disabled={originHubId === destHubId}
              onClick={() => {
                setMapError(null);
                setRouteTriggerSeq((s) => s + 1);
              }}
              className="inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium text-white bg-emerald-600 hover:bg-emerald-500 rounded-lg disabled:opacity-50"
            >
              <Navigation className="w-3.5 h-3.5" aria-hidden="true" />
              Compute Route
            </button>
          </div>
          {routeSummary && (
            <p className="text-xs font-mono text-emerald-500 dark:text-emerald-300">
              Active Route: {routeSummary.distanceText} · Est. {routeSummary.durationText}
            </p>
          )}
        </div>
      </div>

      {mapError && (
        <div
          role="alert"
          className="p-3 rounded-lg bg-amber-500/10 border border-amber-500/35 text-xs text-amber-800 dark:text-amber-200"
        >
          {mapError}
        </div>
      )}

      {/* Map Viewport + Side Ledger */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-8 tn-panel rounded-xl p-4">
          <APIProvider apiKey={apiKey} libraries={['places', 'routes', 'marker']}>
            <InnerSupplyMapController
              hubs={hubs}
              selectedHubId={selectedHubId}
              onSelectHub={setSelectedHubId}
              onAddHub={handleAddHub}
              originHubId={originHubId}
              destHubId={destHubId}
              routeTriggerSeq={routeTriggerSeq}
              onRouteResult={(res, error) => {
                setRouteSummary(res);
                if (error) setMapError(error);
              }}
              searchQuery={searchQuery}
              searchTriggerSeq={searchTriggerSeq}
              onSearchResults={(results, error) => {
                if (error) {
                  setMapError(error);
                  return;
                }
                if (results.length > 0) {
                  setHubs((prev) => {
                    const seen: Record<string, boolean> = {};
                    prev.forEach((p) => {
                      seen[p.id] = true;
                    });
                    const additions = results.filter((r) => !seen[r.id]);
                    return [...additions, ...prev];
                  });
                  setSelectedHubId(results[0].id);
                } else {
                  setMapError('No Places results returned for that query.');
                }
              }}
            />
          </APIProvider>
        </div>

        <div className="lg:col-span-4 space-y-4">
          <div className="tn-panel rounded-xl p-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Compass className="w-4 h-4 text-[var(--tn-cyan)]" aria-hidden="true" />
                <h3 className="font-display text-sm font-semibold text-[var(--tn-text-primary)]">
                  Active Facility Inspector
                </h3>
              </div>
              {selectedHub && (
                <button
                  type="button"
                  disabled={savingHub}
                  onClick={handleSaveSelectedHub}
                  className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-white bg-blue-600 hover:bg-blue-500 rounded-lg disabled:opacity-50"
                >
                  <BookmarkPlus className="w-3.5 h-3.5" aria-hidden="true" />
                  {savingHub ? 'Saving...' : 'Save Hub'}
                </button>
              )}
            </div>

            {selectedHub ? (
              <div className="tn-panel-elevated rounded-lg p-3 space-y-1.5 text-xs">
                <p className="font-semibold text-[var(--tn-text-primary)]">{selectedHub.name}</p>
                <p className="text-[var(--tn-text-muted)]">{selectedHub.address}</p>
                <p className="text-[var(--tn-text-secondary)]">{selectedHub.riskNote}</p>
                <p className="font-mono text-[11px] text-[var(--tn-cyan)]">
                  {selectedHub.lat.toFixed(4)}, {selectedHub.lng.toFixed(4)}
                </p>
              </div>
            ) : (
              <p className="text-xs text-[var(--tn-text-muted)]">Select any marker on the map to inspect details.</p>
            )}

            <div className="space-y-1.5 max-h-[210px] overflow-y-auto">
              {hubs.map((hub) => (
                <button
                  key={hub.id}
                  type="button"
                  onClick={() => setSelectedHubId(hub.id)}
                  className={`w-full text-left p-2 rounded-lg text-xs border transition-colors ${
                    selectedHubId === hub.id
                      ? 'bg-sky-500/15 border-cyan-400/50 text-[var(--tn-text-primary)]'
                      : 'tn-panel-elevated border-transparent hover:border-[var(--tn-border)] text-[var(--tn-text-secondary)]'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-medium truncate">{hub.name}</span>
                    <span className="font-mono text-[10px] uppercase text-[var(--tn-text-muted)] shrink-0">
                      {hub.role}
                    </span>
                  </div>
                </button>
              ))}
            </div>
          </div>

          <div className="tn-panel rounded-xl p-4 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <MapPin className="w-4 h-4 text-emerald-400" aria-hidden="true" />
                <h3 className="font-display text-sm font-semibold text-[var(--tn-text-primary)]">
                  Saved Cloud Vault Hubs
                </h3>
              </div>
              <span className="font-mono text-[11px] text-[var(--tn-text-muted)]">
                {user?.authMode === 'firebase' ? 'Firestore Sync' : 'Local Session'}
              </span>
            </div>
            {savedHubRecords.length === 0 ? (
              <p className="text-xs text-[var(--tn-text-muted)]">
                Save any facility pin to persist it across sessions.
              </p>
            ) : (
              <div className="space-y-1.5 max-h-[160px] overflow-y-auto">
                {savedHubRecords.map((rec) => (
                  <div
                    key={rec.id}
                    className="tn-panel-elevated rounded-lg px-2.5 py-2 flex items-center justify-between gap-2 text-xs"
                  >
                    <button
                      type="button"
                      onClick={() => handleLoadSavedHub(rec)}
                      className="text-left min-w-0 flex-1 hover:text-[var(--tn-cyan)]"
                    >
                      <p className="font-medium truncate text-[var(--tn-text-primary)]">{rec.title}</p>
                      <p className="text-[11px] text-[var(--tn-text-muted)] truncate">{rec.summary}</p>
                    </button>
                    <button
                      type="button"
                      aria-label={`Remove saved hub ${rec.title}`}
                      onClick={async () => {
                        await deleteAiWorkspaceRecord(user, rec.id);
                        await refreshSavedHubs();
                      }}
                      className="p-1 text-slate-400 hover:text-red-400 shrink-0"
                    >
                      <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
