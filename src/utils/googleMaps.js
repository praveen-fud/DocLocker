// Google Maps for the lender form's branch picker. Used only when
// VITE_GOOGLE_MAPS_API_KEY is set (restrict that key to DocLocker's web
// addresses in Google Cloud); otherwise the picker uses OpenStreetMap.
//
// Needs these APIs enabled on the key's project: Maps JavaScript API,
// Places API (New) and Geocoding API.

export const GOOGLE_MAPS_KEY = import.meta.env?.VITE_GOOGLE_MAPS_API_KEY || "";
// A Map ID from Google Cloud (Map Management) styles the map and is needed
// for the draggable pin; Google's demo ID works until one is made.
export const GOOGLE_MAP_ID = import.meta.env?.VITE_GOOGLE_MAPS_MAP_ID || "DEMO_MAP_ID";

let loading = null;
let authFailed = false;

// Loads Google's script once and resolves with google.maps. Rejects if the
// script can't load or the key is refused (wrong key, API off, no billing).
export function loadGoogleMaps() {
  if (!GOOGLE_MAPS_KEY) return Promise.reject(new Error("No Google Maps key"));
  if (authFailed) return Promise.reject(new Error("The Google Maps key was refused"));
  if (window.google?.maps?.importLibrary) return Promise.resolve(window.google.maps);
  if (!loading) {
    loading = new Promise((resolve, reject) => {
      const callback = `__docLockerMaps${Date.now()}`;
      window[callback] = () => { delete window[callback]; resolve(window.google.maps); };
      // Google calls this when the key is invalid or not allowed here.
      window.gm_authFailure = () => {
        authFailed = true;
        window.dispatchEvent(new CustomEvent("doclocker:maps-auth-failed"));
      };
      const s = document.createElement("script");
      const qs = new URLSearchParams({ key: GOOGLE_MAPS_KEY, v: "weekly", loading: "async", callback, region: "IN", language: "en" });
      s.src = `https://maps.googleapis.com/maps/api/js?${qs}`;
      s.async = true;
      s.onerror = () => { loading = null; reject(new Error("Google Maps couldn’t load. Check the connection.")); };
      document.head.appendChild(s);
    });
  }
  return loading;
}

export const googleMapsAuthFailed = () => authFailed;

// A Google place → the lender form's branch fields.
export function placeToBranch(place) {
  const parts = place.addressComponents || [];
  const get = (...types) => parts.find((c) => types.some((t) => c.types?.includes(t)))?.longText || "";
  const loc = place.location;
  const lat = typeof loc?.lat === "function" ? loc.lat() : loc?.lat;
  const lng = typeof loc?.lng === "function" ? loc.lng() : loc?.lng;
  const pincode = get("postal_code");
  return {
    placeName: place.displayName || "",
    branchName: get("sublocality_level_1", "sublocality", "neighborhood") || get("locality"),
    city: get("locality", "administrative_area_level_3", "administrative_area_level_2"),
    pincode: /^\d{6}$/.test(pincode) ? pincode : "",
    branchAddress: (place.formattedAddress || "").replace(/,\s*India$/, ""),
    landline: place.nationalPhoneNumber || "",
    latitude: lat ?? null,
    longitude: lng ?? null,
    mapsUrl: place.googleMapsURI || "",
    rating: place.rating ?? null,
    ratingCount: place.userRatingCount ?? null,
    open: place.businessStatus || "",
  };
}

// A reverse-geocoded address (Geocoding API) → the same shape.
export function geocodeToBranch(result, lat, lng) {
  const parts = result?.address_components || [];
  const get = (...types) => parts.find((c) => types.some((t) => c.types?.includes(t)))?.long_name || "";
  const pincode = get("postal_code");
  return {
    branchName: get("sublocality_level_1", "sublocality", "neighborhood"),
    city: get("locality", "administrative_area_level_3", "administrative_area_level_2"),
    pincode: /^\d{6}$/.test(pincode) ? pincode : "",
    branchAddress: (result?.formatted_address || "").replace(/,\s*India$/, ""),
    latitude: lat,
    longitude: lng,
  };
}

export const PLACE_FIELDS = [
  "displayName", "formattedAddress", "location", "addressComponents",
  "nationalPhoneNumber", "googleMapsURI", "rating", "userRatingCount", "businessStatus",
];
