"use client";

import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { GoogleMap, useJsApiLoader, Marker, Circle, InfoWindow } from "@react-google-maps/api";
import { Choice, ErrorNote, textLink } from "../_components/ui";
import { reportStatus, when, words } from "../_lib/format";
import { useAdminSession } from "../_lib/admin-session";

type IncidentPt = {
  id: string;
  latitude: number;
  longitude: number;
  crimeCategory: string;
  status: string;
  locationLabel: string | null;
  createdAt: string;
};

type Hotspot = {
  id: string;
  latitude: number;
  longitude: number;
  radiusMeters: number;
  riskScore: number;
  crimeCategory: string | null;
  incidentCount: number;
};

type ArchiveArea = {
  key: string;
  level: "STATE" | "LGA";
  name: string;
  state: string;
  latitude: number;
  longitude: number;
  count: number;
};

type AnalyticsPayload = {
  hotspots: Hotspot[];
};

type ApiOk<T> = { success: true; message: string; data: T };
type ApiErr = { success: false; message: string };

const mapContainerStyle = { width: "100%", height: "max(420px, calc(100vh - 260px))" };

const NIGERIA = { lat: 9.08, lng: 8.68 };

const VIEWS = [
  { value: "incidents", label: "Incidents" },
  { value: "hotspots", label: "Hotspots" },
  { value: "heatmap", label: "Heat" },
  { value: "archive", label: "Past incidents" },
] as const;
type View = (typeof VIEWS)[number]["value"];

/** The app draws its maps in the same logo blues. */
const MAP_STYLE: google.maps.MapTypeStyle[] = [
  { elementType: "geometry", stylers: [{ color: "#D5E5F0" }] },
  { elementType: "labels.icon", stylers: [{ visibility: "off" }] },
  { elementType: "labels.text.fill", stylers: [{ color: "#05346C" }] },
  { elementType: "labels.text.stroke", stylers: [{ color: "#D5E5F0" }] },
  { featureType: "poi", stylers: [{ visibility: "off" }] },
  { featureType: "transit", stylers: [{ visibility: "off" }] },
  { featureType: "road", elementType: "geometry", stylers: [{ color: "#E9F2F8" }] },
  { featureType: "road.arterial", elementType: "geometry", stylers: [{ color: "#FFFFFF" }] },
  { featureType: "road.highway", elementType: "geometry", stylers: [{ color: "#FFFFFF" }] },
  { featureType: "water", elementType: "geometry", stylers: [{ color: "#A5D3E6" }] },
];
/** Google removed its heatmap layer in May 2026, so heat is soft overlapping dots: more reports, darker patch. */
const HEAT_DOT = { scale: 26, fillColor: "#05346C", fillOpacity: 0.22, strokeWeight: 0 };

/** Higher risk is darker. */
function riskColour(score: number) {
  return score > 70 ? "#05346C" : score > 40 ? "#095497" : "#0A8DBB";
}

function Popup({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="min-w-52 p-1 font-sans text-sm text-ink">
      <h3 className="font-bold tracking-tight text-xl">{title}</h3>
      {children}
    </div>
  );
}

function MissingKey() {
  return (
    <div className="border-l-4 border-warn bg-warn-bg px-4 py-4 text-base text-warn">
      <p className="font-bold">The map needs a Google Maps key</p>
      <p className="mt-1">
        Set <code>NEXT_PUBLIC_GOOGLE_MAPS_API_KEY</code> for this site, with the Maps JavaScript API turned on, then build
        it again.
      </p>
    </div>
  );
}

function IncidentMapInner({ apiKey }: { apiKey: string }) {
  const { accessToken, authHeaders } = useAdminSession();
  const [viewMode, setViewMode] = useState<View>("incidents");
  const [points, setPoints] = useState<IncidentPt[]>([]);
  const [hotspots, setHotspots] = useState<Hotspot[]>([]);
  const [archive, setArchive] = useState<ArchiveArea[]>([]);
  const [selectedArea, setSelectedArea] = useState<ArchiveArea | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [selectedPoint, setSelectedPoint] = useState<IncidentPt | null>(null);
  const [selectedHotspot, setSelectedHotspot] = useState<Hotspot | null>(null);
  const mapRef = useRef<google.maps.Map | null>(null);

  const { isLoaded, loadError } = useJsApiLoader({
    id: "admin-incidents-map",
    googleMapsApiKey: apiKey,
  });

  const load = useCallback(async () => {
    if (!accessToken) return;
    setError(null);
    setLoading(true);
    try {
      const params = new URLSearchParams();
      params.set("page", "1");
      params.set("pageSize", "500");
      
      const auth = authHeaders();
      const [incRes, analyticsRes, archiveRes] = await Promise.all([
        fetch(`/api/admin/incidents?${params.toString()}`, { headers: auth }),
        fetch(`/api/admin/analytics`, { headers: auth }),
        fetch(`/api/archive/map`, { headers: auth }),
      ]);

      const incPayload = (await incRes.json()) as ApiOk<{ items: IncidentPt[] }> | ApiErr;
      const analyticsPayload = (await analyticsRes.json()) as ApiOk<AnalyticsPayload> | ApiErr;

      if (!incRes.ok || !incPayload.success) {
        throw new Error("message" in incPayload ? incPayload.message : "Failed to load markers");
      }
      setPoints(incPayload.data.items);

      if (analyticsRes.ok && analyticsPayload.success) {
        setHotspots(analyticsPayload.data.hotspots);
      }
      if (archiveRes.ok) {
        const payload = (await archiveRes.json()) as ApiOk<{ areas: ArchiveArea[] }>;
        setArchive(payload.data.areas);
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to load");
    } finally {
      setLoading(false);
    }
  }, [accessToken, authHeaders]);

  useEffect(() => {
    load();
  }, [load]);

  const onMapLoad = useCallback((map: google.maps.Map) => {
    mapRef.current = map;
  }, []);

  useEffect(() => {
    const map = mapRef.current;
    const items = viewMode === "archive" ? archive : viewMode === "hotspots" ? hotspots : points;
    if (!map || items.length === 0) return;
    const bounds = new google.maps.LatLngBounds();
    items.forEach((p) => bounds.extend({ lat: p.latitude, lng: p.longitude }));
    map.fitBounds(bounds);
  }, [points, hotspots, archive, isLoaded, viewMode]);

  if (loadError) return <ErrorNote>Google Maps did not load: {loadError.message}</ErrorNote>;

  const center = points.length > 0 ? { lat: points[0].latitude, lng: points[0].longitude } : NIGERIA;
  const shown =
    viewMode === "archive"
      ? archive.reduce((n, a) => n + a.count, 0)
      : viewMode === "hotspots"
        ? hotspots.length
        : points.length;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-x-6 gap-y-3">
        <Choice
          label="What to show"
          options={VIEWS}
          value={viewMode}
          onChange={(v) => {
            setViewMode(v);
            setSelectedArea(null);
            setSelectedPoint(null);
            setSelectedHotspot(null);
          }}
        />
        <button type="button" className={`min-h-11 text-base ${textLink}`} onClick={() => load()}>
          Refresh
        </button>
        <span className="text-base text-muted">
          {loading ? "Loading…" : `${shown.toLocaleString()} ${viewMode === "hotspots" ? "hotspots" : viewMode === "archive" ? "records" : "incidents"}`}
        </span>
      </div>
      <ErrorNote>{error}</ErrorNote>

      {!isLoaded ? (
        <div className="flex h-[420px] items-center justify-center bg-pale text-base text-muted">Loading the map…</div>
      ) : (
        <div className="-mx-4 lg:-mx-10">
          <GoogleMap
            mapContainerStyle={mapContainerStyle}
            center={center}
            zoom={points.length ? 12 : 6}
            onLoad={onMapLoad}
            options={{
              styles: MAP_STYLE,
              mapTypeControl: false,
              streetViewControl: false,
              fullscreenControl: true,
            }}
          >
            {viewMode === "incidents"
              ? points.map((p) => (
                  <Marker
                    key={p.id}
                    position={{ lat: p.latitude, lng: p.longitude }}
                    icon={{
                      path: google.maps.SymbolPath.CIRCLE,
                      scale: 9,
                      fillColor: "#05346C",
                      fillOpacity: 1,
                      strokeColor: "#ffffff",
                      strokeWeight: 2,
                    }}
                    onClick={() => setSelectedPoint(p)}
                  />
                ))
              : viewMode === "hotspots"
              ? hotspots.map((h) => (
                  <Circle
                    key={h.id}
                    center={{ lat: h.latitude, lng: h.longitude }}
                    radius={h.radiusMeters}
                    onClick={() => setSelectedHotspot(h)}
                    options={{
                      fillColor: riskColour(h.riskScore),
                      fillOpacity: Math.max(0.3, h.riskScore / 100),
                      strokeColor: "#ffffff",
                      strokeOpacity: 0.8,
                      strokeWeight: 1,
                    }}
                  />
                ))
              : viewMode === "heatmap"
              ? points.map((p) => (
                  <Marker
                    key={p.id}
                    position={{ lat: p.latitude, lng: p.longitude }}
                    icon={{ path: google.maps.SymbolPath.CIRCLE, ...HEAT_DOT }}
                    clickable={false}
                  />
                ))
              : archive.map((a) => (
                  <Marker
                    key={a.key}
                    position={{ lat: a.latitude, lng: a.longitude }}
                    label={{ text: String(a.count), color: "#ffffff", fontWeight: "700" }}
                    icon={{
                      path: google.maps.SymbolPath.CIRCLE,
                      scale: a.level === "STATE" ? 16 : 11,
                      fillColor: "#095497",
                      fillOpacity: 1,
                      strokeColor: "#ffffff",
                      strokeWeight: 2,
                    }}
                    onClick={() => setSelectedArea(a)}
                  />
                ))}

            {selectedArea && (
              <InfoWindow
                position={{ lat: selectedArea.latitude, lng: selectedArea.longitude }}
                onCloseClick={() => setSelectedArea(null)}
              >
                <Popup title={selectedArea.level === "LGA" ? `${selectedArea.name}, ${selectedArea.state}` : selectedArea.state}>
                  <p>
                    {selectedArea.count} past {selectedArea.count === 1 ? "record" : "records"}.
                    {selectedArea.level === "STATE" ? " Only the state is known." : ""}
                  </p>
                </Popup>
              </InfoWindow>
            )}

            {selectedPoint && (
              <InfoWindow
                position={{ lat: selectedPoint.latitude, lng: selectedPoint.longitude }}
                onCloseClick={() => setSelectedPoint(null)}
              >
                <Popup title={words(selectedPoint.crimeCategory)}>
                  <p className="font-bold">{reportStatus(selectedPoint.status)}</p>
                  <p>{selectedPoint.locationLabel ?? "No address given"}</p>
                  <p className="text-muted">{when(selectedPoint.createdAt)}</p>
                </Popup>
              </InfoWindow>
            )}

            {selectedHotspot && (
              <InfoWindow
                position={{ lat: selectedHotspot.latitude, lng: selectedHotspot.longitude }}
                onCloseClick={() => setSelectedHotspot(null)}
              >
                <Popup title={words(selectedHotspot.crimeCategory) || "Mixed crimes"}>
                  <p className="font-bold">Risk score {selectedHotspot.riskScore.toFixed(0)} out of 100</p>
                  <p>
                    {selectedHotspot.incidentCount} reports within {selectedHotspot.radiusMeters} m
                  </p>
                  <p className="text-muted">Based on how many reports there are and how serious they are.</p>
                </Popup>
              </InfoWindow>
            )}
          </GoogleMap>
        </div>
      )}
      <p className="text-sm text-muted">
        {viewMode === "archive"
          ? "Past incidents from published sources. Each marker is the middle of a state or local government area, not the place it happened. Area positions: GRID3."
          : viewMode === "hotspots" ? "Darker circles have a higher risk score." : "Positions come from the reports people sent."}
      </p>
    </div>
  );
}

export function IncidentMap() {
  const apiKey = process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY ?? "";
  if (!apiKey.trim()) {
    return <MissingKey />;
  }
  return <IncidentMapInner apiKey={apiKey.trim()} />;
}
