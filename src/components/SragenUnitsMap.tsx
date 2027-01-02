"use client";

import { useEffect, useRef } from "react";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import type { UnitInfo, UnitRecapRow } from "@/lib/types";
import { formatKg } from "@/lib/pricing";

const SRAGEN_CENTER: [number, number] = [-7.427, 111.022];

interface SragenUnitsMapProps {
  units: UnitInfo[];
  recapRows: UnitRecapRow[];
}

export function SragenUnitsMap({ units, recapRows }: SragenUnitsMapProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);

  const mappedUnits = units.filter(
    (u): u is UnitInfo & { lat: number; lng: number } =>
      typeof u.lat === "number" && typeof u.lng === "number",
  );

  useEffect(() => {
    if (!containerRef.current) return;
    if (mapRef.current) {
      mapRef.current.remove();
      mapRef.current = null;
    }

    const map = L.map(containerRef.current, {
      center: mappedUnits.length === 1 ? [mappedUnits[0].lat, mappedUnits[0].lng] : SRAGEN_CENTER,
      zoom: mappedUnits.length === 1 ? 14 : 11,
      scrollWheelZoom: false,
    });
    mapRef.current = map;

    L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
      attribution: "&copy; OpenStreetMap",
      maxZoom: 18,
    }).addTo(map);

    const bounds: [number, number][] = [];

    for (const u of mappedUnits) {
      const recap = recapRows.find((r) => r.unitId === u.id);
      const marker = L.circleMarker([u.lat, u.lng], {
        radius: u.isInduk ? 11 : 8,
        fillColor: u.status === "aktif" ? "#487126" : "#9ca3af",
        color: "#1f3318",
        weight: 2,
        opacity: 1,
        fillOpacity: 0.9,
      }).addTo(map);

      const gmapsUrl = `https://www.google.com/maps?q=${u.lat},${u.lng}`;
      marker.bindPopup(
        `<div style="font-family:var(--font-inter),system-ui,sans-serif;font-size:12px;line-height:1.45;min-width:170px">
          <div style="font-weight:700;color:#1f3318;font-size:13px">${u.nama}${u.isInduk ? " (Induk)" : ""}</div>
          <div style="color:#525e4c;margin-top:2px">Kode: <strong>17${u.unitCode}</strong> · Status: <strong>${u.status}</strong></div>
          <div style="color:#35402f;margin-top:4px">Nasabah aktif: <strong>${recap?.nasabahAktif ?? 0}</strong></div>
          <div style="color:#487126;font-weight:600">Total terkumpul: ${formatKg(recap?.totalBeratGram ?? 0)}</div>
          <a href="${gmapsUrl}" target="_blank" rel="noopener noreferrer" style="display:inline-block;margin-top:6px;color:#487126;font-weight:600;text-decoration:underline">Buka di Google Maps</a>
        </div>`,
      );
      bounds.push([u.lat, u.lng]);
    }

    if (bounds.length > 1) {
      map.fitBounds(bounds, { padding: [36, 36] });
    }

    return () => {
      map.remove();
      mapRef.current = null;
    };
  }, [mappedUnits, recapRows]);

  return (
    <section className="no-print bg-white border border-[#e1e7db] rounded-xl overflow-hidden">
      <div className="px-4 py-3 border-b border-[#e1e7db] flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-sm font-bold text-[#1f3318]">Peta Persebaran Unit Kabupaten Sragen</h2>
          <p className="text-xs text-[#525e4c]">Titik berasal dari GPS yang disimpan bendahara masing-masing unit melalui HP.</p>
        </div>
        <span className="text-xs font-semibold px-2.5 py-1 rounded-full bg-[#ecf3e5] text-[#3a5c1e] tab-nums">
          {mappedUnits.length} dari {units.length} unit bertitik
        </span>
      </div>
      <div ref={containerRef} className="w-full h-[340px] sm:h-[380px] z-0" aria-label="Peta persebaran bank sampah di Kabupaten Sragen" />
    </section>
  );
}
