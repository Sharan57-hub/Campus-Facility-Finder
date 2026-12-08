import { useCallback, useEffect, useMemo, useState } from "react";
import * as L from "leaflet";
import { LocateFixed, Minus, Plus, Route } from "lucide-react";
import { CircleMarker, ImageOverlay, MapContainer, Marker, Polyline, Popup, useMap, useMapEvents } from "react-leaflet";
import type { LatLngBoundsExpression } from "leaflet";
import type { MapMarker } from "@/types/database";

export type MapMarkerView = Pick<MapMarker, "id" | "x" | "y" | "label" | "marker_type"> & {
  building_id?: string | null;
};
export type MapRoutePoint = { id: string; x: number; y: number; label: string | null; node_type: string };
export type NetworkEdgeView = {
  id: string;
  from: { x: number; y: number };
  to: { x: number; y: number };
};

const MAP_BASE_WIDTH = 1000;

const markerIcon = L.divIcon({
  className: "campus-marker-icon",
  html: "<span></span>",
  iconAnchor: [9, 9],
  iconSize: [18, 18],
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
      onMapClick({
        x: Math.max(0, Math.min(1, event.latlng.lng / mapWidth)),
        y: Math.max(0, Math.min(1, -event.latlng.lat / mapHeight)),
      });
    },
  });
  return null;
}

function MapViewportController({
  imageBounds,
  imageUrl,
  routeKey,
  routePositions,
  onMapReady,
}: {
  imageBounds: LatLngBoundsExpression;
  imageUrl: string;
  routeKey: string;
  routePositions: [number, number][];
  onMapReady: (map: L.Map) => void;
}) {
  const map = useMap();

  useEffect(() => {
    onMapReady(map);
  }, [map, onMapReady]);

  useEffect(() => {
    map.invalidateSize();
    if (routePositions.length > 1) {
      map.fitBounds(L.latLngBounds(routePositions), { maxZoom: 1.5, padding: [54, 54], animate: true });
    } else {
      map.fitBounds(imageBounds, { padding: [14, 14], animate: false });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [imageBounds, imageUrl, map, routeKey]);

  return null;
}

export function MapCanvas({
  imageUrl,
  imageWidth,
  imageHeight,
  markers,
  route = [],
  networkEdges = [],
  highlightedNodeId,
  tall = false,
  onMapClick,
  onMarkerMove,
  onSelectDestination,
}: {
  imageUrl: string;
  imageWidth?: number | null;
  imageHeight?: number | null;
  markers: MapMarkerView[];
  route?: MapRoutePoint[];
  networkEdges?: NetworkEdgeView[];
  highlightedNodeId?: string;
  tall?: boolean;
  onMapClick?: (point: { x: number; y: number }) => void;
  onMarkerMove?: (markerId: string, point: { x: number; y: number }) => void;
  onSelectDestination?: (marker: MapMarkerView) => void;
}) {
  const [naturalSize, setNaturalSize] = useState<{ width: number; height: number } | null>(null);
  const [leafletMap, setLeafletMap] = useState<L.Map | null>(null);
  const [walkwaysOverride, setWalkwaysOverride] = useState<boolean | null>(null);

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
    () => [[-mapHeight - 140, -140], [140, mapWidth + 140]],
    [mapHeight, mapWidth],
  );

  const toLatLng = useCallback(
    (x: number, y: number): [number, number] => [-y * mapHeight, x * mapWidth],
    [mapHeight, mapWidth],
  );

  const routePositions = useMemo<[number, number][]>(
    () => route.map((point) => toLatLng(point.x, point.y)),
    [route, toLatLng],
  );
  const routeKey = route.map((p) => `${p.id}:${p.x.toFixed(4)}:${p.y.toFixed(4)}`).join("|");

  const walkwaysVisible = walkwaysOverride ?? (Boolean(onMapClick) || routePositions.length <= 1);
  const handleMapReady = useCallback((instance: L.Map) => {
    setLeafletMap(instance);
  }, []);

  return (
    <div className={tall ? "map-frame map-frame-tall" : "map-frame"}>
      <div className="map-controls-overlay" role="toolbar" aria-label="Map controls">
        <button
          aria-label="Zoom in"
          className="map-control-btn"
          onClick={() => leafletMap?.zoomIn(0.5)}
          title="Zoom in"
          type="button"
        >
          <Plus size={16} aria-hidden="true" />
        </button>
        <button
          aria-label="Zoom out"
          className="map-control-btn"
          onClick={() => leafletMap?.zoomOut(0.5)}
          title="Zoom out"
          type="button"
        >
          <Minus size={16} aria-hidden="true" />
        </button>
        <button
          aria-label="Fit entire map"
          className="map-control-btn"
          onClick={() => leafletMap?.fitBounds(imageBounds, { padding: [14, 14], animate: true })}
          title="Fit campus map"
          type="button"
        >
          <LocateFixed size={16} aria-hidden="true" />
        </button>
        {networkEdges.length > 0 && (
          <button
            aria-pressed={walkwaysVisible}
            className={walkwaysVisible ? "map-control-btn active" : "map-control-btn"}
            onClick={() => setWalkwaysOverride(!walkwaysVisible)}
            title={walkwaysVisible ? "Hide detected walkways" : "Show detected walkways"}
            type="button"
          >
            <Route size={15} aria-hidden="true" />
            <span>Paths</span>
          </button>
        )}
      </div>

      <MapContainer
        bounds={imageBounds}
        className="campus-map"
        crs={L.CRS.Simple}
        maxBounds={maxPanBounds}
        maxBoundsViscosity={0.75}
        maxZoom={3}
        minZoom={-2}
        scrollWheelZoom
        zoomControl={false}
        zoomDelta={0.5}
        zoomSnap={0.25}
      >
        <MapViewportController
          imageBounds={imageBounds}
          imageUrl={imageUrl}
          onMapReady={handleMapReady}
          routeKey={routeKey}
          routePositions={routePositions}
        />
        <ImageOverlay bounds={imageBounds} url={imageUrl} />

        {walkwaysVisible && networkEdges.map((edge) => (
          <Polyline
            key={edge.id}
            pathOptions={{ color: "#6B7280", dashArray: "6 6", opacity: 0.6, weight: 2.5 }}
            positions={[toLatLng(edge.from.x, edge.from.y), toLatLng(edge.to.x, edge.to.y)]}
          />
        ))}

        {markers.map((marker) => {
          const position = toLatLng(marker.x, marker.y);
          const isHighlighted = highlightedNodeId === marker.id || marker.marker_type === "selected";
          const pathOptions = {
            color: "#FFFFFF",
            fillColor: isHighlighted ? "#E87922" : marker.marker_type === "route" ? "#6B7280" : "#242529",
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
              icon={isHighlighted ? selectedMarkerIcon : markerIcon}
              key={marker.id}
              position={position}
            >
              <Popup>{marker.label}</Popup>
            </Marker>
          ) : (
            <CircleMarker center={position} key={marker.id} pathOptions={pathOptions} radius={isHighlighted ? 9 : 7.5}>
              <Popup>
                <div className="map-popup-content">
                  <strong>{marker.label}</strong>
                  {onSelectDestination && (marker.building_id || marker.marker_type !== "route") && (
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
