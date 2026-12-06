// Every officer's branch on one map (OpenStreetMap; loads with the overview).
import { useEffect, useRef, useState } from "react";
import { MapPin } from "lucide-react";
import "./BranchMapPicker.css";

const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

export default function LenderNetworkMap({ officers }) {
  const el = useRef(null);
  const [failed, setFailed] = useState(false);
  const key = officers.map((o) => `${o.id}:${o.profile.latitude},${o.profile.longitude}`).join("|");

  useEffect(() => {
    if (!officers.length) return undefined;
    let map;
    let cancelled = false;
    Promise.all([import("leaflet"), import("leaflet/dist/leaflet.css")]).then(([mod]) => {
      if (cancelled || !el.current) return;
      const L = mod.default || mod;
      map = L.map(el.current, { scrollWheelZoom: false });
      L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", { maxZoom: 19, attribution: "&copy; OpenStreetMap contributors" }).addTo(map);
      const icon = L.divIcon({ className: "bmp-pin", html: "<span></span>", iconSize: [28, 36], iconAnchor: [14, 34], popupAnchor: [0, -30] });
      const points = officers.map((o) => {
        const p = o.profile;
        L.marker([p.latitude, p.longitude], { icon, title: p.contactName || o.name }).addTo(map).bindPopup(
          `<strong>${esc(p.contactName || o.name)}</strong><br>${esc(o.bank || "")}<br>${esc([p.branchName, p.city].filter(Boolean).join(", "))}`
          + (p.mobile ? `<br><a href="tel:+91${esc(p.mobile)}">${esc(p.mobile)}</a>` : ""),
        );
        return [p.latitude, p.longitude];
      });
      if (points.length === 1) map.setView(points[0], 14);
      else map.fitBounds(points, { padding: [30, 30], maxZoom: 14 });
      setTimeout(() => map.invalidateSize(), 120);
    }).catch(() => setFailed(true));
    return () => { cancelled = true; map?.remove(); };
    // Rebuild only when the pins change.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  if (!officers.length) {
    return (
      <div className="li-map-placeholder">
        <MapPin size={20} aria-hidden="true" />
        <span>No branches pinned yet. They appear here as officers pick their branch on the map in their KYC.</span>
      </div>
    );
  }
  if (failed) return <div className="li-map-placeholder">The map couldn’t load. Check the connection.</div>;
  return <div ref={el} className="li-map" role="region" aria-label={`Map of ${officers.length} officer branches`} />;
}
