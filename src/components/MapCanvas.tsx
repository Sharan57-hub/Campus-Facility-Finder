import { useCallback, useEffect, useMemo, useState } from "react";
import * as L from "leaflet";
import { LocateFixed, Maximize2, Minimize2, Minus, Plus } from "lucide-react";
import { CircleMarker, ImageOverlay, MapContainer, Marker, Polyline, Popup, useMap, useMapEvents } from "react-leaflet";
import type { LatLngBoundsExpression } from "leaflet";
import type { MapMarker } from "@/types/database";

export type MapMarkerView = Pick<MapMarker, "id" | "x" | "y" | "label" | "marker_type"> & {
  building_id?: string | null;
  is_building?: boolean;
};
export type MapRoutePoint = { id: string; x: number; y: number; label: string | null; node_type: string };

const MAP_BASE_WIDTH = 1000;

const markerIcon = L.divIcon({
  className: "campus-marker-icon",
  html: "<span></span>",
  iconAnchor: [9, 9],
  iconSize: [18, 18],
});

const buildingMarkerIcon = L.divIcon({
  className: "campus-marker-icon building",
  html: "<span></span>",
  iconAnchor: [10, 10],
  iconSize: [20, 20],
});

const selectedMarkerIcon = L.divIcon({
  className: "campus-marker-icon selected",
  html: "<span></span>",
  iconAnchor: [9, 9],
  iconSize: [18, 18],
});

const pinAIcon = L.divIcon({
  className: "route-pin route-pin-a",
  html: "<span>A</span>",
  iconAnchor: [14, 14],
  iconSize: [28, 28],
});

const pinBIcon = L.divIcon({
  className: "route-pin route-pin-b",
  html: "<span>B</span>",
  iconAnchor: [14, 14],
  iconSize: [28, 28],
});

function MapClickHandler({
  mapHeight,
  mapWidth,
  onMapClick,
}: {
  mapHeight: number;
  mapWidth: number;
  onMapClick?: (point: { x: number; y: number }) => void;
}) {
  useMapEvents({
    click(event) {
      if (!onMapClick) return;
      const target = event.originalEvent?.target as HTMLElement | null;
      if (target?.closest(".leaflet-popup, .leaflet-marker-icon, .map-controls-overlay")) return;
      onMapClick({
        x: Math.max(0, Math.min(1, event.latlng.lng / mapWidth)),
        y: Math.max(0, Math.min(1, -event.latlng.lat / mapHeight)),
      });
    },
  });
  return null;
}

function EditableMarkerPopup({
  marker,
  onRename,
  onDelete,
  onToggleBuilding,
}: {
  marker: MapMarkerView;
  onRename?: (markerId: string, nextLabel: string) => void;
  onDelete?: (markerId: string) => void;
  onToggleBuilding?: (markerId: string, isBuilding: boolean) => void;
}) {
  const [draftLabel, setDraftLabel] = useState(marker.label);
  const isBuilding = Boolean(marker.is_building || marker.building_id);

  useEffect(() => {
    setDraftLabel(marker.label);
  }, [marker.label]);

  return (
    <form
      className="map-popup-content"
      onClick={(event) => event.stopPropagation()}
      onSubmit={(event) => {
        event.preventDefault();
        const trimmed = draftLabel.trim();
        if (trimmed && onRename) {
          onRename(marker.id, trimmed);
        }
      }}
    >
      {onRename ? (
        <>
          <label className="map-popup-label">
            <span>Node name</span>
            <input
              className="map-popup-input"
              onChange={(event) => setDraftLabel(event.target.value)}
              value={draftLabel}
            />
          </label>
          <div className="map-popup-actions">
            <button className="map-popup-action" type="submit">
              Save
            </button>
            {onDelete && (
              <button
                className="map-popup-action map-popup-danger"
                onClick={() => onDelete(marker.id)}
                type="button"
              >
                Delete
              </button>
            )}
          </div>
          {onToggleBuilding && marker.id.startsWith("route:") && (
            <div className="map-popup-building-toggle">
              <span className="map-popup-toggle-label">Declare as building</span>
              <div className="map-popup-toggle-row" role="group" aria-label="Declare node as building">
                <button
                  aria-pressed={isBuilding}
                  className={`map-popup-toggle-btn ${isBuilding ? "active" : ""}`}
                  onClick={() => onToggleBuilding(marker.id, true)}
                  type="button"
                >
                  Building
                </button>
                <button
                  aria-pressed={!isBuilding}
                  className={`map-popup-toggle-btn ${!isBuilding ? "active" : ""}`}
                  onClick={() => onToggleBuilding(marker.id, false)}
                  type="button"
                >
                  Not a building
                </button>
              </div>
            </div>
          )}
        </>
      ) : (
        <>
          <strong>{marker.label}</strong>
          {onDelete && (
            <button
              className="map-popup-action map-popup-danger"
              onClick={() => onDelete(marker.id)}
              type="button"
            >
              Delete node
            </button>
          )}
        </>
      )}
    </form>
  );
}

function MapViewportController({
  imageBounds,
  imageUrl,
  isExpanded,
  focusLatLng,
  routeKey,
  routePositions,
  onMapReady,
}: {
  imageBounds: LatLngBoundsExpression;
  imageUrl: string;
  isExpanded: boolean;
  focusLatLng: [number, number] | null;
  routeKey: string;
  routePositions: [number, number][];
  onMapReady: (map: L.Map) => void;
}) {
  const map = useMap();

  useEffect(() => {
    onMapReady(map);
  }, [map, onMapReady]);

  const syncViewport = useCallback(() => {
    map.invalidateSize({ pan: false });
    if (routePositions.length > 1) {
      map.fitBounds(L.latLngBounds(routePositions), { maxZoom: 2, padding: [48, 48], animate: true });
    } else if (focusLatLng) {
      map.setView(focusLatLng, Math.max(map.getZoom(), 0.35), { animate: true });
    } else {
      map.fitBounds(imageBounds, { padding: [4, 4], animate: false });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [focusLatLng?.[0], focusLatLng?.[1], imageBounds, imageUrl, isExpanded, map, routeKey]);

  useEffect(() => {
    syncViewport();
    const timer = window.setTimeout(syncViewport, 120);
    const container = map.getContainer();
    let observer: ResizeObserver | null = null;
    if (typeof ResizeObserver !== "undefined") {
      observer = new ResizeObserver(() => syncViewport());
      observer.observe(container);
    }
    return () => {
      window.clearTimeout(timer);
      observer?.disconnect();
    };
  }, [map, syncViewport]);

  return null;
}

export function MapCanvas({
  imageUrl,
  imageWidth,
  imageHeight,
  markers,
  route = [],
  highlightedNodeId,
  focusPoint = null,
  tall = false,
  onMapClick,
  onMarkerMove,
  onMarkerRename,
  onMarkerDelete,
  onToggleBuilding,
  onSelectDestination,
}: {
  imageUrl: string;
  imageWidth?: number | null;
  imageHeight?: number | null;
  markers: MapMarkerView[];
  route?: MapRoutePoint[];
  highlightedNodeId?: string;
  focusPoint?: { x: number; y: number } | null;
  tall?: boolean;
  onMapClick?: (point: { x: number; y: number }) => void;
  onMarkerMove?: (markerId: string, point: { x: number; y: number }) => void;
  onMarkerRename?: (markerId: string, nextLabel: string) => void;
  onMarkerDelete?: (markerId: string) => void;
  onToggleBuilding?: (markerId: string, isBuilding: boolean) => void;
  onSelectDestination?: (marker: MapMarkerView) => void;
}) {
  const [naturalSize, setNaturalSize] = useState<{ width: number; height: number } | null>(null);
  const [leafletMap, setLeafletMap] = useState<L.Map | null>(null);
  const [isExpanded, setIsExpanded] = useState(false);

  useEffect(() => {
    if (imageWidth && imageHeight) {
      setNaturalSize(null);
      return;
    }
    let cancelled = false;
    const probe = new Image();
    probe.onload = () => {
      if (!cancelled && probe.naturalWidth > 0 && probe.naturalHeight > 0) {
        setNaturalSize({ width: probe.naturalWidth, height: probe.naturalHeight });
      }
    };
    probe.src = imageUrl;
    return () => {
      cancelled = true;
    };
  }, [imageHeight, imageUrl, imageWidth]);

  useEffect(() => {
    if (!isExpanded) return;
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") setIsExpanded(false);
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [isExpanded]);

  const effectiveWidth = imageWidth && imageWidth > 0 ? imageWidth : naturalSize?.width ?? MAP_BASE_WIDTH;
  const effectiveHeight = imageHeight && imageHeight > 0 ? imageHeight : naturalSize?.height ?? 700;
  const mapWidth = MAP_BASE_WIDTH;
  const mapHeight = useMemo(
    () => Math.max(300, Math.round(MAP_BASE_WIDTH * (effectiveHeight / Math.max(1, effectiveWidth)))),
    [effectiveHeight, effectiveWidth],
  );

  const imageBounds = useMemo<LatLngBoundsExpression>(
    () => [[-mapHeight, 0], [0, mapWidth]],
    [mapHeight, mapWidth],
  );
  const maxPanBounds = useMemo<LatLngBoundsExpression>(
    () => [[-mapHeight - 160, -160], [160, mapWidth + 160]],
    [mapHeight, mapWidth],
  );

  const toLatLng = useCallback(
    (x: number, y: number): [number, number] => [-y * mapHeight, x * mapWidth],
    [mapHeight, mapWidth],
  );

  const focusLatLng = useMemo<[number, number] | null>(
    () => (focusPoint ? toLatLng(focusPoint.x, focusPoint.y) : null),
    [focusPoint, toLatLng],
  );

  const routePositions = useMemo<[number, number][]>(
    () => route.map((point) => toLatLng(point.x, point.y)),
    [route, toLatLng],
  );
  const routeKey = route.map((p) => `${p.id}:${p.x.toFixed(4)}:${p.y.toFixed(4)}`).join("|");

  const handleMapReady = useCallback((instance: L.Map) => {
    setLeafletMap(instance);
  }, []);

  const frameClass = isExpanded
    ? "map-frame map-frame-expanded"
    : tall
      ? "map-frame map-frame-tall"
      : "map-frame";

  return (
    <div className={frameClass}>
      <div className="map-controls-overlay" role="toolbar" aria-label="Map controls">
        <button
          aria-label="Zoom in"
          className="map-control-btn"
          onClick={() => leafletMap?.zoomIn(0.4)}
          title="Zoom in"
          type="button"
        >
          <Plus size={16} aria-hidden="true" />
        </button>
        <button
          aria-label="Zoom out"
          className="map-control-btn"
          onClick={() => leafletMap?.zoomOut(0.4)}
          title="Zoom out"
          type="button"
        >
          <Minus size={16} aria-hidden="true" />
        </button>
        <button
          aria-label="Fit entire map"
          className="map-control-btn"
          onClick={() => leafletMap?.fitBounds(imageBounds, { padding: [4, 4], animate: true })}
          title="Fit campus map"
          type="button"
        >
          <LocateFixed size={16} aria-hidden="true" />
        </button>
        <button
          aria-label={isExpanded ? "Exit full map view" : "Expand full map view"}
          aria-pressed={isExpanded}
          className={isExpanded ? "map-control-btn active" : "map-control-btn"}
          onClick={() => setIsExpanded((prev) => !prev)}
          title={isExpanded ? "Exit full view" : "Expand map"}
          type="button"
        >
          {isExpanded ? <Minimize2 size={15} aria-hidden="true" /> : <Maximize2 size={15} aria-hidden="true" />}
          <span>{isExpanded ? "Close" : "Full view"}</span>
        </button>
      </div>

      <MapContainer
        bounds={imageBounds}
        className="campus-map"
        crs={L.CRS.Simple}
        maxBounds={maxPanBounds}
        maxBoundsViscosity={0.75}
        maxZoom={4}
        minZoom={-3}
        scrollWheelZoom
        zoomControl={false}
        zoomDelta={0.35}
        zoomSnap={0}
      >
        <MapViewportController
          focusLatLng={focusLatLng}
          imageBounds={imageBounds}
          imageUrl={imageUrl}
          isExpanded={isExpanded}
          onMapReady={handleMapReady}
          routeKey={routeKey}
          routePositions={routePositions}
        />
        <ImageOverlay bounds={imageBounds} url={imageUrl} />

        {markers.map((marker) => {
          const position = toLatLng(marker.x, marker.y);
          const isHighlighted = highlightedNodeId === marker.id || marker.marker_type === "selected";
          const isBuilding = Boolean(marker.is_building || marker.building_id);
          const pathOptions = {
            color: "#FFFFFF",
            fillColor: isHighlighted ? "#E87922" : isBuilding ? "#D96B16" : marker.marker_type === "route" ? "#0B2D52" : "#242529",
            fillOpacity: 1,
            weight: 2.5,
          };

          return onMarkerMove ? (
            <Marker
              draggable
              eventHandlers={{
                dragend(event) {
                  const point = event.target.getLatLng();
                  onMarkerMove(marker.id, {
                    x: Math.max(0, Math.min(1, point.lng / mapWidth)),
                    y: Math.max(0, Math.min(1, -point.lat / mapHeight)),
                  });
                },
              }}
              icon={isHighlighted ? selectedMarkerIcon : isBuilding ? buildingMarkerIcon : markerIcon}
              key={marker.id}
              position={position}
            >
              <Popup>
                <EditableMarkerPopup
                  marker={marker}
                  onDelete={onMarkerDelete}
                  onRename={onMarkerRename}
                  onToggleBuilding={onToggleBuilding}
                />
              </Popup>
            </Marker>
          ) : (
            <CircleMarker center={position} key={marker.id} pathOptions={pathOptions} radius={isHighlighted ? 9 : 7.5}>
              <Popup>
                <div className="map-popup-content">
                  <strong>{marker.label}</strong>
                  {isBuilding && <span className="map-popup-building-pill">Building</span>}
                  {onSelectDestination && (
                    <button
                      className="map-popup-action"
                      onClick={() => onSelectDestination(marker)}
                      type="button"
                    >
                      Get directions here
                    </button>
                  )}
                </div>
              </Popup>
            </CircleMarker>
          );
        })}

        {routePositions.length > 1 && (
          <>
            <Polyline
              pathOptions={{ color: "#242529", lineCap: "round", lineJoin: "round", opacity: 0.9, weight: 9 }}
              positions={routePositions}
            />
            <Polyline
              pathOptions={{ color: "#E87922", lineCap: "round", lineJoin: "round", opacity: 1, weight: 5 }}
              positions={routePositions}
            />
          </>
        )}

        {routePositions.length > 0 && (
          <>
            <Marker icon={pinAIcon} position={routePositions[0]}>
              <Popup>Start: {route[0]?.label ?? route[0]?.node_type}</Popup>
            </Marker>
            {routePositions.length > 1 && (
              <Marker icon={pinBIcon} position={routePositions[routePositions.length - 1]}>
                <Popup>Destination: {route[route.length - 1]?.label ?? route[route.length - 1]?.node_type}</Popup>
              </Marker>
            )}
          </>
        )}

        <MapClickHandler mapHeight={mapHeight} mapWidth={mapWidth} onMapClick={onMapClick} />
      </MapContainer>
    </div>
  );
}
