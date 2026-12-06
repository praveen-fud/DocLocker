// Pick a lender's branch with Google Maps: search the branch as you type, or
// click it on the map. Branch name, city, PIN, address and the branch's phone
// fill in from Google's listing. Falls back (onFail) if Google refuses the key.
import { useEffect, useRef, useState } from "react";
import { ExternalLink, Loader2, MapPin, Phone, Search, Star } from "lucide-react";
import { GOOGLE_MAP_ID, PLACE_FIELDS, geocodeToBranch, loadGoogleMaps, placeToBranch } from "../../utils/googleMaps";
import "./BranchMapPicker.css";

const INDIA = { lat: 22.5, lng: 79 };

export default function GoogleBranchPicker({ initialQuery, pin, onPick, onFail }) {
  const mapEl = useRef(null);
  const g = useRef({}); // google libraries, map, marker, session token
  const onPickRef = useRef(onPick);
  const onFailRef = useRef(onFail);
  useEffect(() => { onPickRef.current = onPick; onFailRef.current = onFail; });
  const [query, setQuery] = useState(initialQuery || "");
  const [suggestions, setSuggestions] = useState([]);
  const [chosen, setChosen] = useState(null);
  const [busy, setBusy] = useState(false);
  const [ready, setReady] = useState(false);
  const [error, setError] = useState("");

  const movePin = (lat, lng, zoom) => {
    const { map, marker } = g.current;
    if (!map) return;
    marker.position = { lat, lng };
    marker.map = map;
    map.panTo({ lat, lng });
    if (zoom) map.setZoom(zoom);
  };

  // A Google listing (from search or a click on a place on the map)
  const pickPlace = async (place) => {
    setBusy(true);
    setError("");
    try {
      await place.fetchFields({ fields: PLACE_FIELDS });
      const branch = placeToBranch(place);
      setChosen(branch);
      if (branch.latitude != null) movePin(branch.latitude, branch.longitude, 17);
      onPickRef.current(branch);
      g.current.session = new g.current.places.AutocompleteSessionToken(); // a search session ends at a pick
    } catch {
      setError("Couldn’t read that place from Google. Try another result, or click the spot on the map.");
    } finally {
      setBusy(false);
    }
  };
  const pickPlaceRef = useRef(pickPlace);
  useEffect(() => { pickPlaceRef.current = pickPlace; });

  // Any spot (a click away from listed places, or a dragged pin)
  const pickPoint = async (lat, lng) => {
    setBusy(true);
    setError("");
    setChosen(null);
    try {
      const { results } = await g.current.geocoder.geocode({ location: { lat, lng } });
      onPickRef.current(geocodeToBranch(results?.[0], lat, lng));
    } catch {
      onPickRef.current({ latitude: lat, longitude: lng });
      setError("Pinned, but Google couldn’t name the address there. Type it in below.");
    } finally {
      setBusy(false);
    }
  };
  const pickPointRef = useRef(pickPoint);
  useEffect(() => { pickPointRef.current = pickPoint; });

  useEffect(() => {
    let cancelled = false;
    const onAuthFail = () => onFailRef.current?.("Google Maps refused the key, so the free map is shown instead.");
    window.addEventListener("doclocker:maps-auth-failed", onAuthFail);
    (async () => {
      try {
        const maps = await loadGoogleMaps();
        const [{ Map }, { AdvancedMarkerElement }, places, { Geocoder }] = await Promise.all([
          maps.importLibrary("maps"), maps.importLibrary("marker"), maps.importLibrary("places"), maps.importLibrary("geocoding"),
        ]);
        if (cancelled || !mapEl.current) return;
        const start = pin ? { lat: pin.latitude, lng: pin.longitude } : INDIA;
        const map = new Map(mapEl.current, {
          center: start, zoom: pin ? 16 : 5, mapId: GOOGLE_MAP_ID,
          streetViewControl: false, mapTypeControl: false, fullscreenControl: true, clickableIcons: true,
        });
        const marker = new AdvancedMarkerElement({ map: pin ? map : null, position: start, gmpDraggable: true, title: "Branch location" });
        marker.addListener("dragend", () => {
          const p = marker.position;
          const lat = typeof p.lat === "function" ? p.lat() : p.lat;
          const lng = typeof p.lng === "function" ? p.lng() : p.lng;
          pickPointRef.current(lat, lng);
        });
        map.addListener("click", (e) => {
          if (e.placeId) {
            e.stop(); // our own card instead of Google's pop-up
            pickPlaceRef.current(new places.Place({ id: e.placeId }));
          } else if (e.latLng) {
            const lat = e.latLng.lat();
            const lng = e.latLng.lng();
            marker.position = { lat, lng };
            marker.map = map;
            pickPointRef.current(lat, lng);
          }
        });
        g.current = { map, marker, places, geocoder: new Geocoder(), session: new places.AutocompleteSessionToken() };
        setReady(true);
      } catch (e) {
        if (!cancelled) onFailRef.current?.(e.message);
      }
    })();
    return () => {
      cancelled = true;
      window.removeEventListener("doclocker:maps-auth-failed", onAuthFail);
      if (g.current.marker) g.current.marker.map = null;
      g.current = {};
    };
    // Once, when the picker opens.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Suggestions as you type (after a short pause)
  useEffect(() => {
    const text = query.trim();
    const tooShort = !ready || text.length < 3;
    const timer = setTimeout(async () => {
      if (tooShort) { setSuggestions([]); return; }
      try {
        const { suggestions: found } = await g.current.places.AutocompleteSuggestion.fetchAutocompleteSuggestions({
          input: text, includedRegionCodes: ["in"], sessionToken: g.current.session,
        });
        setSuggestions((found || []).filter((s) => s.placePrediction).slice(0, 6));
      } catch {
        setSuggestions([]);
      }
    }, tooShort ? 0 : 300);
    return () => clearTimeout(timer);
  }, [query, ready]);

  const choose = (s) => {
    setSuggestions([]);
    setQuery(s.placePrediction.text.toString());
    pickPlace(s.placePrediction.toPlace());
  };

  return (
    <div className="bmp">
      <div className="bmp-search">
        <Search size={15} aria-hidden="true" className="bmp-search-icon" />
        <input
          className="bl-input bmp-input"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Type the branch, e.g. HDFC Credila Banjara Hills"
          aria-label="Search the branch on Google Maps"
          onKeyDown={(e) => {
            if (e.key === "Enter") { e.preventDefault(); if (suggestions[0]) choose(suggestions[0]); }
          }}
        />
        {busy && <Loader2 size={16} className="spin bmp-busy" aria-label="Working" />}
      </div>

      {suggestions.length > 0 && (
        <ul className="bmp-results" role="listbox" aria-label="Places found">
          {suggestions.map((s) => (
            <li key={s.placePrediction.placeId}>
              <button type="button" role="option" aria-selected="false" className="bmp-result" onClick={() => choose(s)}>
                <MapPin size={14} aria-hidden="true" />
                <span>
                  <strong>{s.placePrediction.mainText?.toString() || s.placePrediction.text.toString()}</strong>
                  <small>{s.placePrediction.secondaryText?.toString() || ""}</small>
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}

      {chosen?.placeName && (
        <div className="bmp-card">
          <strong>{chosen.placeName}</strong>
          <span className="bmp-card-meta">
            {chosen.rating != null && <span><Star size={12} aria-hidden="true" /> {chosen.rating} ({chosen.ratingCount || 0})</span>}
            {chosen.landline && <span><Phone size={12} aria-hidden="true" /> {chosen.landline}</span>}
            {chosen.open && chosen.open !== "OPERATIONAL" && <span className="bmp-card-warn">{chosen.open === "CLOSED_PERMANENTLY" ? "Permanently closed" : "Temporarily closed"}</span>}
          </span>
          <span className="bmp-card-addr">{chosen.branchAddress}</span>
          {chosen.mapsUrl && <a className="bmp-gmaps" href={chosen.mapsUrl} target="_blank" rel="noopener noreferrer">Open in Google Maps <ExternalLink size={12} aria-hidden="true" /></a>}
        </div>
      )}

      <div className="bmp-map-wrap">
        <div ref={mapEl} className="bmp-map" aria-label="Google map: click the branch or any spot" />
        {!ready && <div className="bmp-loading"><Loader2 size={18} className="spin" /> Loading Google Maps…</div>}
      </div>
      <p className="bmp-hint">
        Pick a suggestion, or click the bank on the map. Drag the pin to adjust — the address fills in from the spot.
        {pin && !chosen?.mapsUrl && (
          <a className="bmp-gmaps" href={`https://www.google.com/maps?q=${pin.latitude},${pin.longitude}`} target="_blank" rel="noopener noreferrer">
            Open in Google Maps <ExternalLink size={12} aria-hidden="true" />
          </a>
        )}
      </p>
      {error && <p className="bl-msg bl-msg--err" role="alert">{error}</p>}
    </div>
  );
}
