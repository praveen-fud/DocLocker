// Lender KYC on the add / edit lender form: who the contact is, the branch,
// what they cover, and their ID / authorisation documents.
import { lazy, Suspense, useRef, useState } from "react";
import { CheckCircle, Download, Eye, FileText, MapPin, RefreshCw, ShieldAlert, Trash2, Upload } from "lucide-react";
import { DOC_ACCEPT, DOC_KINDS, PRODUCT_TYPES, docKindLabel, docKindPhrase, fileProblem } from "../../utils/lenderKyc";
import { GOOGLE_MAPS_KEY, googleMapsAuthFailed } from "../../utils/googleMaps";
import "./LenderKyc.css";

// The map (and its library) loads only when someone opens it: Google Maps
// when a key is set (utils/googleMaps.js), otherwise OpenStreetMap.
const BranchMapPicker = lazy(() => import("./BranchMapPicker"));
const GoogleBranchPicker = lazy(() => import("./GoogleBranchPicker"));

function Field({ label, required, hint, children, wide }) {
  return (
    <label className={`bl-field${wide ? " lk-wide" : ""}`}>
      <span>{label} {required && <em className="bl-req">*</em>} {hint && <small>{hint}</small>}</span>
      {children}
    </label>
  );
}

// bank: the lender picked above, to start the map search with.
export function LenderKycFields({ value, onChange, bank }) {
  const [mapOpen, setMapOpen] = useState(false);
  const [useGoogle, setUseGoogle] = useState(Boolean(GOOGLE_MAPS_KEY) && !googleMapsAuthFailed());
  const [mapNote, setMapNote] = useState("");
  const set = (k) => (e) => onChange({ ...value, [k]: e.target.value });
  const hasPin = value.latitude !== null && value.latitude !== undefined && value.latitude !== "";
  // From the map: the address, city and PIN always follow the spot picked;
  // a branch name already typed is kept.
  const fromMap = (b) => onChange({
    ...value,
    latitude: b.latitude, longitude: b.longitude,
    ...(b.branchAddress && { branchAddress: b.branchAddress }),
    ...(b.city && { city: b.city }),
    ...(b.pincode && { pincode: b.pincode }),
    ...(b.branchName && !String(value.branchName || "").trim() && { branchName: b.branchName }),
    // Google lists most branches' phone numbers: a landline already typed is kept
    ...(b.landline && !String(value.landline || "").trim() && { landline: b.landline }),
  });
  const products = value.products || { types: [], countries: "", courses: "" };
  const setProducts = (patch) => onChange({ ...value, products: { ...products, ...patch } });
  const toggleType = (t) => setProducts({ types: products.types?.includes(t) ? products.types.filter((x) => x !== t) : [...(products.types || []), t] });

  return (
    <div className="lk">
      <fieldset className="lk-group">
        <legend>Contact details</legend>
        <div className="lk-grid">
          <Field label="Designation or role" required>
            <input className="bl-input" value={value.designation} onChange={set("designation")} placeholder="e.g. Relationship Manager" autoComplete="off" />
          </Field>
          <Field label="Mobile" required>
            <input className="bl-input" type="tel" inputMode="numeric" value={value.mobile} onChange={set("mobile")} placeholder="10-digit mobile" autoComplete="off" />
          </Field>
          <Field label="Landline" hint="if available" wide>
            <input className="bl-input" type="tel" value={value.landline} onChange={set("landline")} placeholder="e.g. 040 2345 6789" autoComplete="off" />
          </Field>
        </div>
      </fieldset>

      <fieldset className="lk-group">
        <legend>Branch</legend>
        <div className="lk-maprow">
          <button type="button" className={`adm-btn ${mapOpen ? "adm-btn--outline" : "adm-btn--primary"} lk-mapbtn`} onClick={() => setMapOpen((o) => !o)} aria-expanded={mapOpen}>
            <MapPin size={15} /> {mapOpen ? "Hide map" : hasPin ? "Change on map" : "Find the branch on the map"}
          </button>
          <span className={`lk-pin ${hasPin ? "is-set" : ""}`}>
            {hasPin ? "Location pinned — the address below came from the map" : "Pick it on the map and the address fills itself in"}
          </span>
        </div>
        {mapOpen && (
          <Suspense fallback={<p className="lk-fine"><RefreshCw size={13} className="spin" /> Loading map…</p>}>
            {useGoogle ? (
              <GoogleBranchPicker
                initialQuery={[bank, value.branchName, value.city].filter(Boolean).join(" ")}
                pin={hasPin ? { latitude: Number(value.latitude), longitude: Number(value.longitude) } : null}
                onPick={fromMap}
                onFail={(why) => { setMapNote(why); setUseGoogle(false); }}
              />
            ) : (
              <>
                {mapNote && <p className="lk-fine">{mapNote}</p>}
                <BranchMapPicker
                  initialQuery={[bank, value.branchName, value.city].filter(Boolean).join(" ")}
                  pin={hasPin ? { latitude: Number(value.latitude), longitude: Number(value.longitude) } : null}
                  onPick={fromMap}
                />
              </>
            )}
          </Suspense>
        )}
        <div className="lk-grid">
          <Field label="Branch name" required>
            <input className="bl-input" value={value.branchName} onChange={set("branchName")} placeholder="e.g. Banjara Hills" autoComplete="off" />
          </Field>
          <Field label="City" required>
            <input className="bl-input" value={value.city} onChange={set("city")} placeholder="e.g. Hyderabad" autoComplete="off" />
          </Field>
          <Field label="PIN code">
            <input className="bl-input" inputMode="numeric" maxLength={6} value={value.pincode || ""} onChange={(e) => onChange({ ...value, pincode: e.target.value.replace(/\D/g, "").slice(0, 6) })} placeholder="e.g. 500034" autoComplete="off" />
          </Field>
          <Field label="Branch address" wide>
            <textarea className="bl-input lk-textarea" rows={2} value={value.branchAddress} onChange={set("branchAddress")} placeholder="Building, street, area, PIN code" />
          </Field>
        </div>
      </fieldset>

      <fieldset className="lk-group">
        <legend>Working with them</legend>
        <div className="lk-grid">
          <Field label="Lender code or reference ID" hint="the one we use with them">
            <input className="bl-input" value={value.lenderCode} onChange={set("lenderCode")} placeholder="e.g. DSA-HYD-0042" autoComplete="off" />
          </Field>
          <div className="bl-field">
            <span>Products covered</span>
            <div className="lk-chips" role="group" aria-label="Products covered">
              {PRODUCT_TYPES.map((t) => (
                <button key={t.value} type="button" className="lk-chip" aria-pressed={Boolean(products.types?.includes(t.value))} onClick={() => toggleType(t.value)}>
                  {products.types?.includes(t.value) && <CheckCircle size={13} aria-hidden="true" />} {t.label}
                </button>
              ))}
            </div>
          </div>
          <Field label="Countries">
            <input className="bl-input" value={products.countries || ""} onChange={(e) => setProducts({ countries: e.target.value })} placeholder="e.g. USA, UK, Canada" autoComplete="off" />
          </Field>
          <Field label="Courses">
            <input className="bl-input" value={products.courses || ""} onChange={(e) => setProducts({ courses: e.target.value })} placeholder="e.g. STEM Masters, MBA" autoComplete="off" />
          </Field>
          <Field label="Notes" hint="e.g. who handles new files, who handles disbursements" wide>
            <textarea className="bl-input lk-textarea" rows={3} value={value.notes} onChange={set("notes")} placeholder="New files: Rajesh (this contact). Disbursements: Priya, 98xxxxxxx." />
          </Field>
        </div>
      </fieldset>
    </div>
  );
}

// documents: [{ id?, kind, name, size, file? }]. With onOpen the documents are
// saved ones (view / download); without it they are files waiting to upload
// once the lender is created.
export function LenderDocuments({ documents, onAdd, onRemove, onOpen, busy }) {
  const [kind, setKind] = useState("employee_id");
  const [error, setError] = useState("");
  const inputRef = useRef(null);
  const hasProof = documents.some((d) => d.status !== "rejected" && DOC_KINDS.find((k) => k.value === d.kind)?.proof);
  const rejected = documents.filter((d) => d.status === "rejected");

  const pick = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    const problem = fileProblem(file);
    if (problem) { setError(problem); return; }
    setError("");
    const msg = await onAdd(kind, file);
    if (msg) setError(msg);
  };

  return (
    <fieldset className="lk-group lk-docs">
      <legend>KYC documents</legend>
      <p className={`lk-kyc ${hasProof ? "is-ok" : "is-missing"}`}>
        {hasProof ? <CheckCircle size={14} aria-hidden="true" /> : <ShieldAlert size={14} aria-hidden="true" />}
        {hasProof ? "ID proof on file." : "Add an Employee ID card or an Authorisation letter from the lender to complete KYC."}
      </p>
      {rejected.length > 0 && (
        <p className="lk-kyc is-rejected" role="alert">
          <ShieldAlert size={14} aria-hidden="true" />
          {rejected.length === 1 ? "1 document was rejected." : `${rejected.length} documents were rejected.`} Upload a new one of the same type to replace it.
        </p>
      )}

      {documents.length > 0 && (
        <ul className="lk-doclist">
          {documents.map((d, i) => (
            <li key={d.id || `${d.name}-${i}`} className={`lk-doc${d.status === "rejected" ? " is-rejected" : ""}`}>
              <FileText size={16} aria-hidden="true" className="lk-doc-icon" />
              <span className="lk-doc-text">
                <strong>{docKindLabel(d.kind)}</strong>
                <span>{d.name}{d.size ? ` · ${Math.max(1, Math.round(d.size / 1024))} KB` : ""}{!onOpen ? " · uploads when you create the officer" : ""}</span>
                {d.rejection && (
                  <span className="lk-doc-rejection">
                    Rejected: {d.rejection.reasonLabel}{d.rejection.note ? ` — ${d.rejection.note}` : ""}. Upload a new {docKindPhrase(d.kind)}.
                  </span>
                )}
              </span>
              {onOpen && (
                <>
                  <button type="button" className="lk-icon-btn" onClick={() => onOpen(d, false)} aria-label={`View ${d.name}`}><Eye size={15} /></button>
                  <button type="button" className="lk-icon-btn" onClick={() => onOpen(d, true)} aria-label={`Download ${d.name}`}><Download size={15} /></button>
                </>
              )}
              <button type="button" className="lk-icon-btn is-danger" onClick={() => onRemove(d, i)} aria-label={`Remove ${d.name}`} disabled={busy}><Trash2 size={15} /></button>
            </li>
          ))}
        </ul>
      )}

      <div className="lk-upload">
        <select className="bl-input lk-kind" value={kind} onChange={(e) => setKind(e.target.value)} aria-label="Document type">
          {DOC_KINDS.map((k) => <option key={k.value} value={k.value}>{k.label}</option>)}
        </select>
        <button type="button" className="adm-btn adm-btn--outline" onClick={() => inputRef.current?.click()} disabled={busy}>
          {busy ? <RefreshCw size={15} className="spin" /> : <Upload size={15} />} Add document
        </button>
        <input ref={inputRef} type="file" accept={DOC_ACCEPT} hidden onChange={pick} />
      </div>
      <p className="lk-fine">PDF, JPG, PNG or WEBP, up to 10 MB. Stored encrypted; only staff who manage lenders can open them.</p>
      {error && <p className="bl-msg bl-msg--err" role="alert">{error}</p>}
    </fieldset>
  );
}
