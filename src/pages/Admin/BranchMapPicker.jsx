// Pick a lender's branch on a map; the branch name, city, PIN code and
// address fill themselves in from the place picked.
//
// OpenStreetMap: free, no API key. Only the search text (e.g. "HDFC Credila
// Banjara Hills") and the picked point go to it — never student data. The map
// library loads only when the picker is opened.
import { useEffect, useRef, useState } from "react";
import { ExternalLink, Loader2, MapPin, Search } from "lucide-react";
import "./BranchMapPicker.css";

const NOMINATIM = "https://nominatim.openstreetmap.org";
const INDIA = [22.5, 79];

// A place → the form's branch fields.
function toBranch(place) {
  const a = place.address || {};
  const city = a.city || a.town || a.village || a.municipality || a.county || a.state_district || "";
  const area = a.suburb || a.neighbourhood || a.quarter || a.city_district || a.road || "";
  const street = [a.house_number, a.building, a.road].filter(Boolean).join(" ");
  const address = [place.name && place.name !== street ? place.name : "", street, area !== a.road ? area : "", city, a.state, a.postcode]
    .filter(Boolean)
    .filter((v, i, arr) => arr.indexOf(v) === i)
    .join(", ");
  return {
    branchName: area,
    city,
    pincode: /^\d{6}$/.test(a.postcode || "") ? a.postcode : "",
    branchAddress: address || place.display_name || "",
    latitude: Number(place.lat),
    longitude: Number(place.lon),
  };
}

async function nominatim(path, params) {
  const qs = new URLSearchParams({ format: "jsonv2", addressdetails: "1", "accept-language": "en", ...params });
  const res = await fetch(`${NOMINATIM}/${path}?${qs}`, { headers: { Accept: "application/json" } });
  if (!res.ok) throw new Error("The map search isn’t answering right now. Try again in a moment.");
  return res.json();
}

export default function BranchMapPicker({ initialQuery, pin, onPick }) {
  const mapEl = useRef(null);
  const mapRef = useRef(null);
  const markerRef = useRef(null);
  const leafletRef = useRef(null);
  const onPickRef = useRef(onPick);
  useEffect(() => { onPickRef.current = onPick; });
  const [query, setQuery] = useState(initialQuery || "");
  const [results, setResults] = useState([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [ready, setReady] = useState(false);

  // Fill the form from whatever is at a point (a click or a dragged pin).
  const pickPoint = async (lat, lng) => {
    setBusy(true);
    setError("");
    try {
      const place = await nominatim("reverse", { lat: String(lat), lon: String(lng), zoom: "18" });
      onPickRef.current({ ...toBranch(place), latitude: lat, longitude: lng });
    } catch (e) {
      onPickRef.current({ latitude: lat, longitude: lng });
      setError(e.message);
    } finally {
      setBusy(false);
    }
  };
  const pickPointRef = useRef(pickPoint);
  useEffect(() => { pickPointRef.current = pickPoint; });

  const placePin = (lat, lng, zoom) => {
    const L = leafletRef.current;
    const map = mapRef.current;
    if (!L || !map) return;
    if (!markerRef.current) {
      markerRef.current = L.marker([lat, lng], {
        draggable: true,
        icon: L.divIcon({ className: "bmp-pin", html: "<span></span>", iconSize: [28, 36], iconAnchor: [14, 34] }),
      }).addTo(map);
      markerRef.current.on("dragend", () => {
        const p = markerRef.current.getLatLng();
        pickPointRef.current(p.lat, p.lng);
      });
    } else {
      markerRef.current.setLatLng([lat, lng]);
    }
    map.setView([lat, lng], zoom || Math.max(map.getZoom(), 16));
  };
  const placePinRef = useRef(placePin);
  useEffect(() => { placePinRef.current = placePin; });

  // Load the map once, when the picker opens.
  useEffect(() => {
    let cancelled = false;
    Promise.all([import("leaflet"), import("leaflet/dist/leaflet.css")]).then(([mod]) => {
      if (cancelled || !mapEl.current) return;
      const L = mod.default || mod;
      leafletRef.current = L;
      const start = pin ? [pin.latitude, pin.longitude] : INDIA;
      const map = L.map(mapEl.current, { scrollWheelZoom: true }).setView(start, pin ? 16 : 5);
      L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
        maxZoom: 19,
        attribution: "&copy; OpenStreetMap contributors",
      }).addTo(map);
      map.on("click", (e) => { placePinRef.current(e.latlng.lat, e.latlng.lng); pickPointRef.current(e.latlng.lat, e.latlng.lng); });
      mapRef.current = map;
      if (pin) placePinRef.current(pin.latitude, pin.longitude, 16);
      setReady(true);
      // The map is inside a pop-up that just appeared: let it measure itself.
      setTimeout(() => map.invalidateSize(), 150);
    }).catch(() => setError("The map couldn’t load. Check the connection and try again."));
    return () => {
      cancelled = true;
      mapRef.current?.remove();
      mapRef.current = null;
      markerRef.current = null;
    };
    // Once, when the picker opens.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const search = async (e) => {
    e?.preventDefault();
    if (!query.trim()) return;
    setBusy(true);
    setError("");
    try {
      const found = await nominatim("search", { q: query.trim(), countrycodes: "in", limit: "8" });
      setResults(found);
      if (!found.length) setError("No places found. Try the area or city name, or click the spot on the map.");
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  const choose = (place) => {
    const branch = toBranch(place);
    placePin(branch.latitude, branch.longitude, 17);
    onPick(branch);
    setResults([]);
  };

  return (
    <div className="bmp">
      {/* Not a <form>: it sits inside the lender form, and Enter must search, not save */}
      <div className="bmp-search">
        <Search size={15} aria-hidden="true" className="bmp-search-icon" />
        <input
          className="bl-input bmp-input"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search the branch, e.g. HDFC Credila Banjara Hills"
          aria-label="Search the branch on the map"
          onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); search(); } }}
        />
        <button type="button" className="adm-btn adm-btn--outline" onClick={search} disabled={busy}>
          {busy ? <Loader2 size={15} className="spin" /> : <Search size={15} />} Search
        </button>
      </div>

      {results.length > 0 && (
        <ul className="bmp-results" role="listbox" aria-label="Places found">
          {results.map((r) => (
            <li key={r.place_id}>
              <button type="button" role="option" aria-selected="false" className="bmp-result" onClick={() => choose(r)}>
                <MapPin size={14} aria-hidden="true" />
                <span>
                  <strong>{r.name || r.display_name.split(",")[0]}</strong>
                  <small>{r.display_name}</small>
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}

      <div className="bmp-map-wrap">
        <div ref={mapEl} className="bmp-map" aria-label="Map: click to set the branch location" />
        {!ready && <div className="bmp-loading"><Loader2 size={18} className="spin" /> Loading map…</div>}
      </div>
      <p className="bmp-hint">
        Pick a result, or click the branch on the map. Drag the pin to adjust — the address fills in from the spot.
        {pin && (
          <a className="bmp-gmaps" href={`https://www.google.com/maps?q=${pin.latitude},${pin.longitude}`} target="_blank" rel="noopener noreferrer">
            Open in Google Maps <ExternalLink size={12} aria-hidden="true" />
          </a>
        )}
      </p>
      {error && <p className="bl-msg bl-msg--err" role="alert">{error}</p>}
    </div>
  );
}
