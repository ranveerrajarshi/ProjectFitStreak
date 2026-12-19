import React, { useEffect, useRef, useState } from 'react';
import {
  APIProvider,
  AdvancedMarker,
  InfoWindow,
  Map as GoogleMap,
  Pin,
  useMap,
  useMapsLibrary,
} from '@vis.gl/react-google-maps';
import {
  AlertCircle,
  Loader2,
  MapPin,
  Navigation,
  Route as RouteIcon,
  Search,
  Star,
} from 'lucide-react';
import { ActivityCategory } from '../types';

interface ExploreMapViewProps {
  accentColor: string;
  onLogRoute: (prefill: {
    activity: string;
    category: ActivityCategory;
    minutes: number;
    notes: string;
    source: 'route';
  }) => void;
}

interface DiscoveredPlace {
  id: string;
  name: string;
  address: string;
  lat: number;
  lng: number;
  rating?: number;
  googleMapsURI?: string;
}

interface RouteSummary {
  distanceMeters: number;
  durationMillis: number;
}

const DEFAULT_CENTER = { lat: 28.6139, lng: 77.209 }; // New Delhi fallback center when no geolocation yet

const QUICK_SEARCHES = [
  'Parks & walking trails',
  'Running tracks',
  'Cycling paths',
  'Outdoor basketball & badminton courts',
];

function isQuotaError(err: unknown): boolean {
  const msg = String(err ?? '');
  return (
    msg.includes('RESOURCE_EXHAUSTED') ||
    msg.includes('OVER_QUERY_LIMIT') ||
    msg.includes('429') ||
    msg.includes('QuotaExceeded')
  );
}

interface MapWorkspaceProps {
  accentColor: string;
  searchQuery: string;
  searchTrigger: number;
  originCoords: { lat: number; lng: number } | null;
  travelMode: 'WALKING' | 'BICYCLING';
  onPlacesLoaded: (places: DiscoveredPlace[]) => void;
  onSearchError: (msg: string | null) => void;
  onSearchingChange: (busy: boolean) => void;
  selectedPlace: DiscoveredPlace | null;
  onSelectPlace: (place: DiscoveredPlace | null) => void;
  onRouteSummary: (summary: RouteSummary | null) => void;
}

interface PolylineLike {
  setMap: (map: unknown | null) => void;
  setOptions: (opts: { strokeColor?: string; strokeWeight?: number; strokeOpacity?: number }) => void;
}

interface PlaceItemLike {
  id?: string;
  displayName?: string | null;
  formattedAddress?: string | null;
  location?: { lat: () => number; lng: () => number } | null;
  rating?: number | null;
  googleMapsURI?: string | null;
}

interface PlacesLibLike {
  Place: {
    searchByText: (req: Record<string, unknown>) => Promise<{ places?: PlaceItemLike[] }>;
  };
}

interface RouteItemLike {
  createPolylines: () => PolylineLike[];
  viewport?: unknown;
  distanceMeters?: number;
  durationMillis?: number;
}

interface RoutesLibLike {
  Route: {
    computeRoutes: (req: Record<string, unknown>) => Promise<{ routes?: RouteItemLike[] }>;
  };
}

interface LatLngBoundsLike {
  extend: (pt: { lat: number; lng: number }) => void;
}

const MapWorkspace: React.FC<MapWorkspaceProps> = ({
  accentColor,
  searchQuery,
  searchTrigger,
  originCoords,
  travelMode,
  onPlacesLoaded,
  onSearchError,
  onSearchingChange,
  selectedPlace,
  onSelectPlace,
  onRouteSummary,
}) => {
  const map = useMap();
  const placesLib = useMapsLibrary('places') as unknown as PlacesLibLike | null;
  const routesLib = useMapsLibrary('routes') as unknown as RoutesLibLike | null;

  const [places, setPlaces] = useState<DiscoveredPlace[]>([]);
  const polylinesRef = useRef<PolylineLike[]>([]);
  const lastSearchKeyRef = useRef<string | null>(null);
  const lastRouteKeyRef = useRef<string | null>(null);
  const callbacksRef = useRef({
    onPlacesLoaded,
    onSearchError,
    onSearchingChange,
    onRouteSummary,
  });

  useEffect(() => {
    callbacksRef.current = {
      onPlacesLoaded,
      onSearchError,
      onSearchingChange,
      onRouteSummary,
    };
  });

  // Update active route polyline color if user switches accent color
  useEffect(() => {
    polylinesRef.current.forEach((polyline) => {
      polyline.setOptions({ strokeColor: accentColor });
    });
  }, [accentColor]);

  const originKey = originCoords ? `${originCoords.lat.toFixed(5)},${originCoords.lng.toFixed(5)}` : '';
  const selectedKey = selectedPlace
    ? `${selectedPlace.lat.toFixed(5)},${selectedPlace.lng.toFixed(5)}`
    : '';

  // Places API (New) text / nearby search — primitive deps only
  useEffect(() => {
    if (!placesLib || !map || searchTrigger === 0) return;

    const cleanQuery = searchQuery.trim() || 'parks running tracks cycling trails';
    const requestKey = `${searchTrigger}:${cleanQuery}:${originKey}`;
    if (lastSearchKeyRef.current === requestKey) return;

    let cancelled = false;
    lastSearchKeyRef.current = requestKey;
    callbacksRef.current.onSearchingChange(true);
    callbacksRef.current.onSearchError(null);

    const request: Record<string, unknown> = {
      textQuery: cleanQuery,
      fields: ['id', 'displayName', 'formattedAddress', 'location', 'rating', 'googleMapsURI'],
      maxResultCount: 10,
      ...(originCoords
        ? {
            locationBias: {
              center: originCoords,
              radius: 5000,
            },
          }
        : {}),
    };

    placesLib.Place.searchByText(request)
      .then(({ places: found }) => {
        if (cancelled) return;
        const mapped: DiscoveredPlace[] = (found ?? [])
          .filter((p) => Boolean(p.location))
          .map((p, idx) => ({
            id: p.id || `place_${idx}`,
            name: p.displayName || 'Outdoor Spot',
            address: p.formattedAddress || 'Nearby outdoor location',
            lat: p.location!.lat(),
            lng: p.location!.lng(),
            rating: p.rating ?? undefined,
            googleMapsURI: p.googleMapsURI ?? undefined,
          }));
        setPlaces(mapped);
        callbacksRef.current.onPlacesLoaded(mapped);
        callbacksRef.current.onSearchingChange(false);

        if (mapped.length > 0) {
          const mapsGlobal = (window as unknown as {
            google?: { maps?: { LatLngBounds?: new () => LatLngBoundsLike } };
          }).google?.maps;
          if (mapsGlobal?.LatLngBounds) {
            const bounds = new mapsGlobal.LatLngBounds();
            if (originCoords) bounds.extend(originCoords);
            mapped.forEach((m) => bounds.extend({ lat: m.lat, lng: m.lng }));
            map.fitBounds(bounds as unknown as Parameters<typeof map.fitBounds>[0], 56);
          }
        } else {
          callbacksRef.current.onSearchError(
            'No matching outdoor places found. Try a broader query like "parks near [city]".',
          );
        }
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        callbacksRef.current.onSearchingChange(false);
        if (isQuotaError(err)) {
          window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
        }
        callbacksRef.current.onSearchError(
          'Unable to search places right now. Please check your connection or API quota.',
        );
      });

    return () => {
      cancelled = true;
    };
  }, [placesLib, map, searchQuery, searchTrigger, originKey, originCoords]);

  // Modern Route.computeRoutes() when user has an origin & selects a destination place
  useEffect(() => {
    polylinesRef.current.forEach((p) => p.setMap(null));
    polylinesRef.current = [];

    if (!routesLib || !map || !originCoords || !selectedPlace) {
      callbacksRef.current.onRouteSummary(null);
      return;
    }

    const routeKey = `${originKey}->${selectedKey}:${travelMode}`;
    if (lastRouteKeyRef.current === routeKey) return;

    let cancelled = false;
    lastRouteKeyRef.current = routeKey;

    const req: Record<string, unknown> = {
      origin: originCoords,
      destination: { lat: selectedPlace.lat, lng: selectedPlace.lng },
      travelMode,
      fields: ['path', 'distanceMeters', 'durationMillis', 'viewport'],
    };

    routesLib.Route.computeRoutes(req)
      .then(({ routes }) => {
        if (cancelled) return;
        if (!routes || routes.length === 0) {
          callbacksRef.current.onRouteSummary(null);
          return;
        }
        const primary = routes[0];
        const lines = primary.createPolylines();
        lines.forEach((polyline) => {
          polyline.setOptions({
            strokeColor: accentColor,
            strokeWeight: 5,
            strokeOpacity: 0.92,
          });
          polyline.setMap(map);
        });
        polylinesRef.current = lines;

        if (primary.viewport) {
          map.fitBounds(primary.viewport as unknown as Parameters<typeof map.fitBounds>[0], 64);
        }

        callbacksRef.current.onRouteSummary({
          distanceMeters: primary.distanceMeters ?? 0,
          durationMillis: primary.durationMillis ?? 0,
        });
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        if (isQuotaError(err)) {
          window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
        }
        callbacksRef.current.onRouteSummary(null);
      });

    return () => {
      cancelled = true;
    };
  }, [routesLib, map, originKey, selectedKey, travelMode, originCoords, selectedPlace, accentColor]);

  return (
    <>
      {originCoords && (
        <AdvancedMarker position={originCoords} title="Your starting location">
          <Pin background="#0F172A" glyphColor="#FFFFFF" borderColor="#FFFFFF" />
        </AdvancedMarker>
      )}

      {places.map((place) => {
        const isSelected = selectedPlace?.id === place.id;
        return (
          <AdvancedMarker
            key={place.id}
            position={{ lat: place.lat, lng: place.lng }}
            title={place.name}
            onClick={() => onSelectPlace(place)}
          >
            <Pin
              background={accentColor}
              glyphColor="#FFFFFF"
              borderColor="#FFFFFF"
              scale={isSelected ? 1.2 : 1}
            />
          </AdvancedMarker>
        );
      })}

      {selectedPlace && (
        <InfoWindow
          position={{ lat: selectedPlace.lat, lng: selectedPlace.lng }}
          onCloseClick={() => onSelectPlace(null)}
        >
          <div className="p-1 max-w-[220px] text-slate-900">
            <p className="text-sm font-semibold leading-snug">{selectedPlace.name}</p>
            <p className="text-xs text-slate-600 mt-1 leading-snug">{selectedPlace.address}</p>
            {selectedPlace.rating !== undefined && (
              <p className="text-xs font-medium text-slate-900 mt-1.5 inline-flex items-center gap-1">
                <Star className="w-3.5 h-3.5 text-amber-600 fill-amber-500" />
                {selectedPlace.rating.toFixed(1)}
              </p>
            )}
            {selectedPlace.googleMapsURI && (
              <a
                href={selectedPlace.googleMapsURI}
                target="_blank"
                rel="noopener noreferrer"
                className="block text-xs font-semibold hover:underline mt-2"
                style={{ color: accentColor }}
              >
                Open in Google Maps →
              </a>
            )}
          </div>
        </InfoWindow>
      )}
    </>
  );
};

export const ExploreMapView: React.FC<ExploreMapViewProps> = ({ accentColor, onLogRoute }) => {
  const apiKey = import.meta.env.VITE_GOOGLE_MAPS_API_KEY as string | undefined;

  const [queryInput, setQueryInput] = useState('parks and walking trails');
  const [activeQuery, setActiveQuery] = useState('');
  const [searchTrigger, setSearchTrigger] = useState(0);
  const [originCoords, setOriginCoords] = useState<{ lat: number; lng: number } | null>(null);
  const [locationStatus, setLocationStatus] = useState<string | null>(null);
  const [travelMode, setTravelMode] = useState<'WALKING' | 'BICYCLING'>('WALKING');
  const [places, setPlaces] = useState<DiscoveredPlace[]>([]);
  const [selectedPlace, setSelectedPlace] = useState<DiscoveredPlace | null>(null);
  const [routeSummary, setRouteSummary] = useState<RouteSummary | null>(null);
  const [isSearching, setIsSearching] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);
  const [heroImageFailed, setHeroImageFailed] = useState(false);

  const handleUseMyLocation = () => {
    if (!navigator.geolocation) {
      setLocationStatus('Geolocation is unavailable in this browser. Search by city name instead.');
      return;
    }
    setLocationStatus('Requesting location permission...');
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const coords = { lat: pos.coords.latitude, lng: pos.coords.longitude };
        setOriginCoords(coords);
        setLocationStatus('Using your current location for nearby results and routes.');
        setActiveQuery(queryInput.trim() || 'parks and running tracks');
        setSearchTrigger((n) => n + 1);
      },
      () => {
        setLocationStatus('Location access declined. Enter a neighborhood or city to search.');
      },
      { timeout: 8000 },
    );
  };

  const runSearch = (query: string) => {
    const cleaned = query.trim();
    if (!cleaned) return;
    setQueryInput(cleaned);
    setSelectedPlace(null);
    setRouteSummary(null);
    setActiveQuery(cleaned);
    setSearchTrigger((n) => n + 1);
  };

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    runSearch(queryInput);
  };

  const estimatedMinutes =
    routeSummary && routeSummary.durationMillis > 0
      ? Math.max(1, Math.round(routeSummary.durationMillis / 60000))
      : 20;
  const distanceKm =
    routeSummary && routeSummary.distanceMeters > 0
      ? (routeSummary.distanceMeters / 1000).toFixed(2)
      : null;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <p className="text-xs font-medium text-[var(--fs-muted)] mb-1">
            Interactive outdoor route finder · Google Maps Platform
          </p>
          <h1 className="font-display text-2xl sm:text-3xl font-extrabold text-[var(--fs-ink)] tracking-tight">
            Explore Nearby Spots
          </h1>
        </div>

        <div className="inline-flex items-center p-1 rounded-lg bg-[var(--fs-surface-alt)] border border-[var(--fs-border)] self-start sm:self-auto">
          <button
            type="button"
            onClick={() => setTravelMode('WALKING')}
            className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-all cursor-pointer ${
              travelMode === 'WALKING'
                ? 'bg-[var(--fs-surface)] text-[var(--fs-ink)] shadow-sm'
                : 'text-[var(--fs-muted)] hover:text-[var(--fs-ink)]'
            }`}
          >
            Walking
          </button>
          <button
            type="button"
            onClick={() => setTravelMode('BICYCLING')}
            className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-all cursor-pointer ${
              travelMode === 'BICYCLING'
                ? 'bg-[var(--fs-surface)] text-[var(--fs-ink)] shadow-sm'
                : 'text-[var(--fs-muted)] hover:text-[var(--fs-ink)]'
            }`}
          >
            Cycling
          </button>
        </div>
      </div>

      {/* Search & Location Toolbar */}
      <form onSubmit={handleSearchSubmit} className="fs-card rounded-2xl p-4 space-y-3">
        <div className="flex flex-col md:flex-row items-stretch md:items-center gap-3">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-[var(--fs-faint)] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              aria-label="Search parks, trails, or courts"
              placeholder="e.g. running tracks in Bengaluru, parks near me"
              value={queryInput}
              onChange={(e) => setQueryInput(e.target.value)}
              className="fs-input w-full h-11 pl-10 pr-3 rounded-lg text-sm"
            />
          </div>
          <button
            type="submit"
            disabled={isSearching || !apiKey}
            className="h-11 px-5 rounded-lg bg-[var(--fs-ink)] text-[var(--fs-surface)] hover:opacity-90 disabled:opacity-40 text-sm font-semibold inline-flex items-center justify-center gap-2 transition-all cursor-pointer whitespace-nowrap"
          >
            {isSearching ? <Loader2 className="w-4 h-4 animate-spin" /> : <Search className="w-4 h-4" />}
            Search
          </button>
          <button
            type="button"
            onClick={handleUseMyLocation}
            disabled={isSearching || !apiKey}
            className="h-11 px-4 rounded-lg border border-[var(--fs-border)] bg-[var(--fs-surface-alt)] hover:border-[var(--fs-accent-border)] text-sm font-semibold text-[var(--fs-ink)] inline-flex items-center justify-center gap-2 transition-colors cursor-pointer whitespace-nowrap"
          >
            <Navigation className="w-4 h-4 text-[var(--fs-accent)]" />
            Use My Location
          </button>
        </div>

        {/* Quick Search Filters */}
        <div className="flex flex-wrap items-center gap-2">
          {QUICK_SEARCHES.map((label) => (
            <button
              key={label}
              type="button"
              disabled={isSearching || !apiKey}
              onClick={() => runSearch(label)}
              className="h-8 px-3 rounded-lg border border-[var(--fs-border)] bg-[var(--fs-surface-alt)] hover:border-[var(--fs-accent-border)] hover:text-[var(--fs-accent-text)] text-xs font-medium text-[var(--fs-muted)] transition-colors cursor-pointer disabled:opacity-50 whitespace-nowrap"
            >
              {label}
            </button>
          ))}
        </div>
      </form>

      {locationStatus && (
        <p className="text-xs text-[var(--fs-muted)] -mt-3 px-1">{locationStatus}</p>
      )}

      {!apiKey ? (
        <section className="fs-card rounded-2xl overflow-hidden grid grid-cols-1 md:grid-cols-12 items-stretch">
          <div className="md:col-span-6 p-7 flex flex-col justify-center">
            <h2 className="text-lg font-semibold text-[var(--fs-ink)] mb-2">
              Google Maps key not configured
            </h2>
            <p className="text-sm text-[var(--fs-muted)] leading-relaxed">
              Add <code className="font-mono text-xs bg-[var(--fs-surface-alt)] border border-[var(--fs-border)] px-1.5 py-0.5 rounded">VITE_GOOGLE_MAPS_API_KEY</code> in your environment to enable interactive park discovery, live markers, and route calculations.
            </p>
          </div>
          <div className="md:col-span-6 min-h-[220px] bg-gradient-to-br from-emerald-500/10 to-[var(--fs-surface-alt)]">
            {!heroImageFailed && (
              <img
                src="/src/assets/images/explore_park_trail_1797663743115.jpg"
                alt="Sunlit urban park walking and cycling trail"
                referrerPolicy="no-referrer"
                onError={() => setHeroImageFailed(true)}
                className="w-full h-full object-cover"
              />
            )}
          </div>
        </section>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Interactive Map Canvas */}
          <section className="lg:col-span-8 fs-card rounded-2xl overflow-hidden relative">
            <div className="h-[420px] md:h-[520px] w-full">
              <APIProvider apiKey={apiKey} language="en">
                <GoogleMap
                  defaultCenter={originCoords ?? DEFAULT_CENTER}
                  defaultZoom={12}
                  mapId="DEMO_MAP_ID"
                  gestureHandling="greedy"
                  internalUsageAttributionIds={['gmp_mcp_codeassist_v1_aistudio']}
                  style={{ width: '100%', height: '100%' }}
                >
                  <MapWorkspace
                    accentColor={accentColor}
                    searchQuery={activeQuery}
                    searchTrigger={searchTrigger}
                    originCoords={originCoords}
                    travelMode={travelMode}
                    onPlacesLoaded={setPlaces}
                    onSearchError={setSearchError}
                    onSearchingChange={setIsSearching}
                    selectedPlace={selectedPlace}
                    onSelectPlace={setSelectedPlace}
                    onRouteSummary={setRouteSummary}
                  />
                </GoogleMap>
              </APIProvider>
            </div>
          </section>

          {/* Discovered Places & Selected Route Summary */}
          <aside className="lg:col-span-4 space-y-4">
            {selectedPlace && (
              <div className="fs-card rounded-2xl p-5 space-y-3 border-[var(--fs-accent-border)] animate-view-enter">
                <div className="flex items-start gap-2.5">
                  <RouteIcon className="w-4.5 h-4.5 text-[var(--fs-accent)] mt-0.5 shrink-0" />
                  <div className="min-w-0">
                    <h2 className="text-sm font-semibold text-[var(--fs-ink)] leading-snug">
                      {selectedPlace.name}
                    </h2>
                    <p className="text-xs text-[var(--fs-muted)] mt-0.5">{selectedPlace.address}</p>
                  </div>
                </div>

                {routeSummary && distanceKm ? (
                  <div className="flex items-center gap-4 pt-2 border-t border-[var(--fs-border-subtle)] font-mono text-xs tabular-nums text-[var(--fs-ink)]">
                    <span>{distanceKm} km</span>
                    <span aria-hidden="true">·</span>
                    <span>~{estimatedMinutes} min ({travelMode === 'WALKING' ? 'walk' : 'cycle'})</span>
                  </div>
                ) : (
                  <p className="text-xs text-[var(--fs-muted)]">
                    {originCoords
                      ? 'Calculating route distance and active minutes...'
                      : 'Click "Use My Location" to compute a live route from your current spot.'}
                  </p>
                )}

                <button
                  type="button"
                  onClick={() =>
                    onLogRoute({
                      activity: `${travelMode === 'WALKING' ? 'Walk to' : 'Cycle to'} ${selectedPlace.name}`.slice(0, 60),
                      category: travelMode === 'WALKING' ? 'Walking' : 'Cycling',
                      minutes: estimatedMinutes,
                      notes: distanceKm
                        ? `Route: ${distanceKm} km (${selectedPlace.address})`
                        : `Destination: ${selectedPlace.address}`,
                      source: 'route',
                    })
                  }
                  className="fs-btn-accent w-full h-10 rounded-lg text-sm font-semibold cursor-pointer"
                >
                  Log Route ({estimatedMinutes} min)
                </button>
              </div>
            )}

            <div className="fs-card rounded-2xl overflow-hidden">
              <div className="px-4 py-3 border-b border-[var(--fs-border-subtle)] flex items-center justify-between">
                <h2 className="text-sm font-semibold text-[var(--fs-ink)]">
                  Nearby outdoor spots
                </h2>
                <span className="font-mono text-xs tabular-nums text-[var(--fs-muted)]">
                  {places.length}
                </span>
              </div>

              {searchError && (
                <div className="p-4 flex items-start gap-2 text-xs text-rose-700 dark:text-rose-300 bg-rose-50 dark:bg-rose-950/40">
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{searchError}</span>
                </div>
              )}

              {places.length === 0 && !searchError ? (
                <div className="p-4 space-y-3">
                  <div className="aspect-[16/9] rounded-xl overflow-hidden bg-gradient-to-br from-emerald-500/10 to-[var(--fs-surface-alt)]">
                    {!heroImageFailed && (
                      <img
                        src="/src/assets/images/explore_park_trail_1797663743115.jpg"
                        alt="Park trail for jogging and cycling"
                        referrerPolicy="no-referrer"
                        onError={() => setHeroImageFailed(true)}
                        className="w-full h-full object-cover"
                      />
                    )}
                  </div>
                  <p className="text-xs text-[var(--fs-muted)] leading-relaxed">
                    Search a neighborhood, park, or sports complex above—or share your location—to pin real outdoor spots from Google Maps.
                  </p>
                </div>
              ) : (
                <ul className="divide-y divide-[var(--fs-border-subtle)] max-h-[380px] overflow-y-auto">
                  {places.map((place) => {
                    const active = selectedPlace?.id === place.id;
                    return (
                      <li key={place.id}>
                        <button
                          type="button"
                          onClick={() => setSelectedPlace(place)}
                          className={`w-full text-left p-3.5 transition-colors cursor-pointer flex items-start gap-2.5 ${
                            active
                              ? 'bg-[var(--fs-accent-soft)]'
                              : 'hover:bg-[var(--fs-surface-alt)]'
                          }`}
                        >
                          <MapPin
                            className={`w-4 h-4 mt-0.5 shrink-0 ${
                              active ? 'text-[var(--fs-accent)]' : 'text-[var(--fs-faint)]'
                            }`}
                          />
                          <div className="min-w-0 flex-1">
                            <p className="text-sm font-medium text-[var(--fs-ink)] truncate">
                              {place.name}
                            </p>
                            <p className="text-xs text-[var(--fs-muted)] truncate mt-0.5">
                              {place.address}
                            </p>
                          </div>
                          {place.rating !== undefined && (
                            <span className="font-mono text-xs tabular-nums text-[var(--fs-muted)] shrink-0">
                              {place.rating.toFixed(1)}★
                            </span>
                          )}
                        </button>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
          </aside>
        </div>
      )}
    </div>
  );
};
