import { useMemo } from "react";
import * as L from "leaflet";
import { CircleMarker, ImageOverlay, MapContainer, Marker, Popup, Polyline, useMapEvents } from "react-leaflet";
import type { LatLngBoundsExpression } from "leaflet";
import type { MapMarker } from "@/types/database";

type MapMarkerView = Pick<MapMarker, "id" | "x" | "y" | "label" | "marker_type"> & {
  building_id?: string | null;
};
type MapRoutePoint = { id: string; x: number; y: number; label: string | null; node_type: string };
type NetworkEdgeView = {
  id: string;
  from: { x: number; y: number };
  to: { x: number; y: number };
};

const imageBounds: LatLngBoundsExpression = [[-1, 0], [0, 1]];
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

function MapClickHandler({ onMapClick }: { onMapClick?: (point: { x: number; y: number }) => void }) {
  useMapEvents({
    click(event) {
      if (!onMapClick) return;
      onMapClick({
        x: event.latlng.lng,
        y: -event.latlng.lat,
      });
    },
  });
  return null;
}

export function MapCanvas({
  imageUrl,
  markers,
  route = [],
  networkEdges = [],
  onMapClick,
  onMarkerMove,
  onSelectDestination,
}: {
  imageUrl: string;
  markers: MapMarkerView[];
  route?: MapRoutePoint[];
  networkEdges?: NetworkEdgeView[];
  onMapClick?: (point: { x: number; y: number }) => void;
  onMarkerMove?: (markerId: string, point: { x: number; y: number }) => void;
  onSelectDestination?: (marker: MapMarkerView) => void;
}) {
  const routePositions = useMemo(
    () => route.map((node) => [-node.y, node.x] as [number, number]),
    [route],
  );
  return (
    <div className="map-frame">
      <MapContainer
        bounds={imageBounds}
        className="campus-map"
        crs={L.CRS.Simple}
        maxBounds={imageBounds}
        maxBoundsViscosity={0.75}
        maxZoom={3}
        minZoom={-2}
        scrollWheelZoom
      >
        <ImageOverlay bounds={imageBounds} url={imageUrl} />
        {networkEdges.map((edge) => (
          <Polyline
            key={edge.id}
            pathOptions={{ color: "#475569", dashArray: "6 6", opacity: 0.55, weight: 2.5 }}
            positions={[
              [-edge.from.y, edge.from.x],
              [-edge.to.y, edge.to.x],
            ]}
          />
        ))}
        {markers.map((marker) => {
          const position: [number, number] = [-marker.y, marker.x];
          const pathOptions = {
            color: "#FFFFFF",
            fillColor: marker.marker_type === "selected" ? "#E87922" : marker.marker_type === "route" ? "#6B7280" : "#242529",
            fillOpacity: 1,
            weight: 2,
          };
          return onMarkerMove ? (
            <Marker
              draggable
              eventHandlers={{
                dragend(event) {
                  const point = event.target.getLatLng();
                  onMarkerMove(marker.id, {
                    x: Math.max(0, Math.min(1, point.lng)),
                    y: Math.max(0, Math.min(1, -point.lat)),
                  });
                },
              }}
              icon={marker.marker_type === "selected" ? selectedMarkerIcon : markerIcon}
              key={marker.id}
              position={position}
            >
              <Popup>{marker.label}</Popup>
            </Marker>
          ) : (
            <CircleMarker center={position} key={marker.id} pathOptions={pathOptions} radius={8}>
              <Popup>
                <div className="map-popup-content">
                  <strong>{marker.label}</strong>
                  {onSelectDestination && marker.building_id && (
                    <button
                      className="map-popup-action"
                      onClick={() => onSelectDestination(marker)}
                      type="button"
                    >
                      Get directions to block
                    </button>
                  )}
                </div>
              </Popup>
            </CircleMarker>
          );
        })}
        {routePositions.length > 1 && (
          <Polyline positions={routePositions} pathOptions={{ color: "#E87922", weight: 5 }} />
        )}
        {routePositions.length > 0 && (
          <>
            <CircleMarker
              center={routePositions[0]}
              pathOptions={{ color: "#FFFFFF", fillColor: "#0B2D52", fillOpacity: 1, weight: 2.5 }}
              radius={7}
            >
              <Popup>Start: {route[0]?.label ?? route[0]?.node_type}</Popup>
            </CircleMarker>
            {routePositions.length > 1 && (
              <CircleMarker
                center={routePositions[routePositions.length - 1]}
                pathOptions={{ color: "#FFFFFF", fillColor: "#E87922", fillOpacity: 1, weight: 2.5 }}
                radius={8}
              >
                <Popup>Destination: {route[route.length - 1]?.label ?? route[route.length - 1]?.node_type}</Popup>
              </CircleMarker>
            )}
          </>
        )}
        <MapClickHandler onMapClick={onMapClick} />
      </MapContainer>
    </div>
  );
}
