"use client";

import dynamic from "next/dynamic";
import "leaflet/dist/leaflet.css";

export type FoodMapPoint = {
  id: string;
  title: string;
  lat: number;
  lng: number;
  detail?: string;
};

const FoodMapInner = dynamic(() => import("./food-map-inner"), {
  ssr: false,
  loading: () => (
    <div
      role="status"
      style={{
        height: 360,
        display: "grid",
        placeItems: "center",
        borderRadius: 12,
        background: "#eef3ed",
        color: "var(--muted)",
      }}
    >
      Loading map…
    </div>
  ),
});

export function FoodMap({
  points,
  center,
  route = false,
}: {
  points: FoodMapPoint[];
  center: [number, number];
  route?: boolean;
}) {
  return <FoodMapInner points={points} center={center} route={route} />;
}
