"use client";

import { divIcon, latLngBounds } from "leaflet";
import { MapContainer, Marker, Polyline, Popup, TileLayer, useMap } from "react-leaflet";
import { useEffect } from "react";
import type { FoodMapPoint } from "./food-map";

const markerIcon = divIcon({
  className: "",
  html: '<span style="display:block;width:18px;height:18px;border:3px solid white;border-radius:50%;background:#15803d;box-shadow:0 1px 5px #475569"></span>',
  iconSize: [18, 18],
  iconAnchor: [9, 9],
});

function FitMap({ points, center }: { points: FoodMapPoint[]; center: [number, number] }) {
  const map = useMap();

  useEffect(() => {
    if (points.length > 1) {
      map.fitBounds(latLngBounds(points.map((point) => [point.lat, point.lng])), { padding: [30, 30] });
    } else if (points.length === 1) {
      map.setView([points[0].lat, points[0].lng], 13);
    } else {
      map.setView(center, 11);
    }
  }, [center, map, points]);

  return null;
}

export default function FoodMapInner({
  points,
  center,
  route,
}: {
  points: FoodMapPoint[];
  center: [number, number];
  route: boolean;
}) {
  const routePositions = points.map((point) => [point.lat, point.lng] as [number, number]);

  return (
    <MapContainer
      center={center}
      zoom={11}
      scrollWheelZoom={false}
      style={{ height: 360, width: "100%", borderRadius: 12, zIndex: 0 }}
    >
      <TileLayer
        attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
        url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
      />
      <FitMap points={points} center={center} />
      {route && routePositions.length > 1 && (
        <Polyline positions={routePositions} pathOptions={{ color: "#15803d", weight: 4 }} />
      )}
      {points.map((point) => (
        <Marker key={point.id} position={[point.lat, point.lng]} icon={markerIcon}>
          <Popup>
            <strong>{point.title}</strong>
            {point.detail && <div>{point.detail}</div>}
          </Popup>
        </Marker>
      ))}
    </MapContainer>
  );
}
