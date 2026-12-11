// A lender officer's full profile: who they are, their KYC and documents,
// how their files are doing, the students they hold, and what happened when.
import { lazy, Suspense, useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import {
  AlertTriangle, ArrowLeft, CheckCircle, Circle, Download, Eye, FileImage, FileText, History, Landmark, Mail, MapPin,
  Pencil, Phone, RefreshCw, Send, ShieldAlert, ShieldCheck, ThumbsDown, Undo2, UserRound, X,
} from "lucide-react";
import { getBankLogo } from "../../utils/bankOptions";
import {
  REJECT_REASONS, docKindLabel, docKindPhrase, fetchLenderDocumentBlob, fetchLenderProfile, openLenderDocument,
  rejectLenderDocument, undoRejectLenderDocument,
} from "../../utils/lenderKyc";
import { getAuditLog } from "../../utils/driveApi";
import { STATUS, initials, officerName, officerPlace, pct } from "../../utils/lenderStats";
import { KycPill } from "./LendersInsights";
import LenderReaderAccess from "./LenderReaderAccess";
import "./LenderProfile.css";

const LenderNetworkMap = lazy(() => import("./LenderNetworkMap"));
const when = (ts) => (ts ? new Date(ts).toLocaleString("en-IN", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" }) : "—");
const day = (ts) => (ts ? new Date(ts).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" }) : "—");
const size = (n) => (n > 1048576 ? `${(n / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.round((n || 0) / 1024))} KB`);
const isImage = (d) => /^image\//.test(d.mimeType || "");

// A KYC document shown inside DocLocker (PDF or photo), with download.
function DocViewer({ bankerId, doc, onClose, onReject }) {
  const [url, setUrl] = useState(null);
  const [error, setError] = useState("");
  const onCloseRef = useRef(onClose);
  useEffect(() => { onCloseRef.current = onClose; });
  useEffect(() => {
    let objectUrl;
    let cancelled = false;
    fetchLenderDocumentBlob(bankerId, doc)
      .then((blob) => { if (cancelled) return; objectUrl = URL.createObjectURL(blob); setUrl(objectUrl); })
      .catch((e) => { if (!cancelled) setError(e.message); });
    const onKey = (e) => { if (e.key === "Escape") onCloseRef.current(); };
    document.addEventListener("keydown", onKey);
    return () => { cancelled = true; document.removeEventListener("keydown", onKey); if (objectUrl) URL.revokeObjectURL(objectUrl); };
  }, [bankerId, doc]);
  return createPortal(
    <div className="lpf-viewer-backdrop" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="lpf-viewer" role="dialog" aria-modal="true" aria-label={doc.name}>
        <header className="lpf-viewer-head">
          <span><strong>{docKindLabel(doc.kind)}</strong><small>{doc.name} · {size(doc.size)}</small></span>
          {doc.status === "rejected"
            ? <span className="lpf-doc-flag"><ThumbsDown size={13} /> Rejected</span>
            : <button type="button" className="lpf-btn is-danger" onClick={() => onReject(doc)}><ThumbsDown size={15} /> Reject</button>}
          <button type="button" className="lpf-btn is-quiet" onClick={() => openLenderDocument(bankerId, doc, { download: true }).catch((e) => setError(e.message))}><Download size={15} /> Download</button>
          <button type="button" className="lpf-icon" onClick={onClose} aria-label="Close"><X size={18} /></button>
        </header>
        <div className="lpf-viewer-body">
          {error ? <p className="lpf-viewer-msg">{error}</p>
            : !url ? <p className="lpf-viewer-msg"><RefreshCw size={16} className="spin" /> Opening…</p>
              : isImage(doc) ? <img src={url} alt={docKindLabel(doc.kind)} />
                : <iframe src={url} title={doc.name} />}
        </div>
      </div>
    </div>,
    document.querySelector(".admin-shell") || document.body,
  );
}

// Send a KYC document back with a reason; the lender must upload a new one.
function RejectDialog({ bankerId, doc, lenderName, onClose, onDone }) {
  const [reason, setReason] = useState("");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const onCloseRef = useRef(onClose);
  useEffect(() => { onCloseRef.current = onClose; });
  useEffect(() => {
    const onKey = (e) => { if (e.key === "Escape") onCloseRef.current(); };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, []);
  const submit = async (e) => {
    e.preventDefault();
    if (!reason) { setError("Choose why the document is being rejected."); return; }
    if (reason === "other" && note.trim().length < 3) { setError("Write what is wrong with the document."); return; }
    setBusy(true);
    setError("");
    try {
      const r = await rejectLenderDocument(bankerId, doc.id, reason, note.trim());
      if (!r.success) { setError(r.error || "Couldn’t reject the document."); return; }
      onDone(r.document);
    } catch (err) {
      setError(err.message || "Couldn’t reject the document.");
    } finally {
      setBusy(false);
    }
  };
  return createPortal(
    <div className="lpf-viewer-backdrop lpf-reject-backdrop" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <form className="lpf-reject" role="dialog" aria-modal="true" aria-labelledby="lpf-reject-title" onSubmit={submit}>
        <header>
          <span className="lpf-reject-icon" aria-hidden="true"><ThumbsDown size={18} /></span>
          <span>
            <h3 id="lpf-reject-title">Reject the {docKindPhrase(doc.kind)}</h3>
            <small>{doc.name}</small>
          </span>
          <button type="button" className="lpf-icon" onClick={onClose} aria-label="Close"><X size={18} /></button>
        </header>
        <fieldset className="lpf-reasons">
          <legend>What’s wrong with it?</legend>
          {REJECT_REASONS.map((r) => (
            <label key={r.value} className={reason === r.value ? "is-on" : ""}>
              <input type="radio" name="reason" value={r.value} checked={reason === r.value} onChange={() => { setReason(r.value); setError(""); }} />
              <span><strong>{r.label}</strong><small>{r.hint}</small></span>
            </label>
          ))}
        </fieldset>
        <label className="lpf-reject-note">
          <span>Note for {lenderName}{reason === "other" ? "" : " (if needed)"}</span>
          <textarea rows={2} maxLength={300} value={note} onChange={(e) => setNote(e.target.value)} placeholder="e.g. Upload a clear photo of the front of your ID card" />
        </label>
        <p className="lpf-reject-fine">
          <ShieldAlert size={14} aria-hidden="true" />
          They’ll see this reason the next time they open DocLocker, and can’t open student files until they upload a new one.
        </p>
        {error && <p className="bl-msg bl-msg--err" role="alert">{error}</p>}
        <footer>
          <button type="button" className="lpf-btn is-quiet" onClick={onClose}>Cancel</button>
          <button type="submit" className="lpf-btn is-danger" disabled={busy}>
            {busy ? <RefreshCw size={15} className="spin" /> : <ThumbsDown size={15} />} Reject and ask to re-upload
          </button>
        </footer>
      </form>
    </div>,
    document.querySelector(".admin-shell") || document.body,
  );
}

function Section({ title, icon: Icon, children, action }) {
  return (
    <section className="lpf-section">
      <header className="lpf-section-head"><h3>{Icon && <Icon size={16} aria-hidden="true" />}{title}</h3>{action}</header>
      {children}
    </section>
  );
}

const Row = ({ label, children }) => (
  <div className="lpf-row"><dt>{label}</dt><dd>{children || <span className="lpf-muted">Not added</span>}</dd></div>
);

export default function LenderProfile({
  banker, stats, students, compactInr, renderStatus, actionLabel, onBack, onEdit, onShare, onOpenStudent, canManageReader = false,
}) {
  const [fresh, setFresh] = useState(null);
  const [activity, setActivity] = useState(null);
  const [viewing, setViewing] = useState(null);
  const [rejecting, setRejecting] = useState(null);
  const [docMsg, setDocMsg] = useState(null);
  const [tab, setTab] = useState("details");

  const reloadKyc = () => fetchLenderProfile(banker.id).then((r) => { if (r.success) setFresh(r); }).catch(() => {});
  const undoReject = async (d) => {
    setDocMsg(null);
    const r = await undoRejectLenderDocument(banker.id, d.id).catch((e) => ({ success: false, error: e.message }));
    if (!r.success) { setDocMsg({ type: "err", text: r.error || "Couldn’t undo the rejection." }); return; }
    setDocMsg({ type: "ok", text: `${docKindLabel(d.kind)} accepted again.` });
    reloadKyc();
  };

  // The latest details and documents (someone may have just edited them)
  useEffect(() => {
    let cancelled = false;
    fetchLenderProfile(banker.id).then((r) => { if (!cancelled && r.success) setFresh(r); }).catch(() => {});
    // What this officer did, and what was done about them
    Promise.all([
      getAuditLog({ search: banker.name, limit: 60 }).catch(() => ({ entries: [] })),
      getAuditLog({ actor: banker.name, limit: 60 }).catch(() => ({ entries: [] })),
    ]).then(([a, b]) => {
      if (cancelled) return;
      const byId = new Map([...a.entries, ...b.entries].map((e) => [e.id, e]));
      setActivity([...byId.values()].sort((x, y) => (x.ts < y.ts ? 1 : -1)).slice(0, 40));
    });
    return () => { cancelled = true; };
  }, [banker.id, banker.name]);

  const p = (fresh?.profile ?? banker.profile) || {};
  const documents = fresh?.documents ?? banker.documents ?? [];
  const kyc = fresh?.kyc ?? banker.kyc ?? { complete: false, missing: [] };
  const o = stats.officer.get(banker.name) || { files: 0, sanctioned: 0, pending: 0, inprocess: 0, rejected: 0, strictRejected: 0, value: 0 };
  const approval = pct(o.sanctioned, o.sanctioned + o.strictRejected);
  const held = useMemo(
    () => students.filter((s) => (s.sharedBankers || []).includes(banker.name)),
    [students, banker.name],
  );
  const name = officerName({ ...banker, profile: p });
  const pinned = p.latitude != null && p.longitude != null;
  const proof = documents.some((d) => d.status !== "rejected" && (d.kind === "employee_id" || d.kind === "authorisation_letter"));
  const rejectedDocs = documents.filter((d) => d.status === "rejected");
  const checklist = [
    { label: "Designation", ok: Boolean(p.designation) },
    { label: "Mobile number", ok: Boolean(p.mobile) },
    { label: "Branch and city", ok: Boolean(p.branchName && p.city) },
    { label: "Branch address", ok: Boolean(p.branchAddress), optional: true },
    { label: "Branch pinned on the map", ok: pinned, optional: true },
    { label: "Employee ID or authorisation letter", ok: proof },
    ...(rejectedDocs.length ? [{ label: `Re-upload ${rejectedDocs.length === 1 ? "the rejected document" : `${rejectedDocs.length} rejected documents`}`, ok: false }] : []),
  ];
  const types = p.products?.types || [];

  const missingNeeded = checklist.filter((c) => !c.ok && !c.optional).map((c) => c.label);
  const place = officerPlace(p);
  const firstName = name.split(" ")[0];
  const tabs = [
    { id: "details", label: "Details" },
    { id: "students", label: "Students", count: held.length },
    { id: "documents", label: "KYC documents", count: documents.length, alert: rejectedDocs.length > 0 },
    ...(canManageReader ? [{ id: "reader", label: "Document Reader" }] : []),
    { id: "activity", label: "Activity" },
  ];
  const kpis = [
    { label: "Student files", value: o.files },
    { label: "In process", value: o.inprocess },
    { label: "Sanctioned", value: o.sanctioned, tone: "good" },
    { label: "Rejected / dropped", value: o.rejected, tone: o.rejected ? "bad" : "" },
    { label: "Sanctioned value", value: compactInr(o.value) },
    { label: "Approval rate", value: approval == null ? "—" : `${approval}%` },
  ];

  return (
    <div className="lpf">
      <div className="lpf-top">
        <button type="button" className="lpf-back" onClick={onBack}><ArrowLeft size={16} /> All loan officers</button>
        <div className="lpf-top-actions">
          <button type="button" className="lpf-btn is-quiet" onClick={() => onEdit(banker)}><Pencil size={15} /> Edit details</button>
          <button type="button" className="lpf-btn" onClick={() => onShare(banker)}><Send size={15} /> Share files</button>
        </div>
      </div>

      {/* ── Who they are, how to reach them, how their files are doing ── */}
      <section className="lpf-card lpf-hero" aria-label="Loan officer">
        <div className="lpf-hero-main">
          <span className="lpf-avatar" aria-hidden="true">{initials(name)}</span>
          <div className="lpf-hero-id">
            <div className="lpf-hero-line">
              <h2>{name}</h2>
              <KycPill banker={{ ...banker, kyc }} size="md" />
              {banker.status !== "active" && <span className="lpf-disabled">Account disabled</span>}
            </div>
            <p className="lpf-hero-sub">
              {p.designation || <span className="lpf-muted">Designation not added</span>}
              {place && <><i aria-hidden="true" />{place}</>}
            </p>
            <p className="lpf-hero-bank">
              <img src={getBankLogo(banker.bank)} alt="" onError={(e) => { e.currentTarget.style.visibility = "hidden"; }} />
              <strong>{banker.bank || "No lender set"}</strong>
              {p.lenderCode && <small>Code {p.lenderCode}</small>}
            </p>
          </div>
          <ul className="lpf-contact" aria-label="Contact">
            {banker.email && <li><a href={`mailto:${banker.email}`} title={banker.email}><Mail size={15} aria-hidden="true" /><span><small>Email</small>{banker.email}</span></a></li>}
            {p.mobile && <li><a href={`tel:+91${p.mobile}`}><Phone size={15} aria-hidden="true" /><span><small>Mobile</small>{p.mobile}</span></a></li>}
            {p.landline && <li><a href={`tel:${p.landline.replace(/[^\d+]/g, "")}`}><Phone size={15} aria-hidden="true" /><span><small>Landline</small>{p.landline}</span></a></li>}
            {pinned && <li><a href={`https://www.google.com/maps?q=${p.latitude},${p.longitude}`} target="_blank" rel="noopener noreferrer"><MapPin size={15} aria-hidden="true" /><span><small>Branch on map</small>{p.branchName || p.city || "Open map"}</span></a></li>}
          </ul>
        </div>
        <dl className="lpf-kpis">
          {kpis.map((k) => <div key={k.label} className={k.tone ? `is-${k.tone}` : undefined}><dt>{k.label}</dt><dd>{k.value}</dd></div>)}
        </dl>
        {o.files > 0 && (
          <div className="lpf-split">
            <div className="lpf-statusbar" role="img" aria-label={STATUS.map((st) => `${o[st.key]} ${st.label.toLowerCase()}`).join(", ")}>
              {STATUS.map((st) => o[st.key] > 0 && <span key={st.key} style={{ flexGrow: o[st.key], background: st.color }} title={`${st.label}: ${o[st.key]}`} />)}
            </div>
            <ul className="lpf-legend">{STATUS.map((st) => <li key={st.key}><i style={{ background: st.color }} />{st.label} <b>{o[st.key]}</b></li>)}</ul>
          </div>
        )}
      </section>

      {!kyc.complete && (
        <div className="lpf-alert" role="status">
          <ShieldAlert size={20} aria-hidden="true" />
          <div>
            <strong>{firstName} can’t open student files until their KYC is complete</strong>
            <span>{missingNeeded.length ? `Still needed: ${missingNeeded.join(", ")}.` : "Some details are still missing."} They’re asked at their next sign-in, or you can fill it in now.</span>
          </div>
          <button type="button" className="lpf-btn is-warn" onClick={() => onEdit(banker)}><Pencil size={15} /> Complete KYC</button>
        </div>
      )}

      <div className="lpf-tabs" role="tablist" aria-label="Profile sections">
        {tabs.map((t) => (
          <button key={t.id} type="button" role="tab" id={`lpf-tab-${t.id}`} aria-selected={tab === t.id} aria-controls="lpf-panel" className={`lpf-tab${tab === t.id ? " is-on" : ""}`} onClick={() => setTab(t.id)}>
            {t.label}
            {t.count != null && <b className={t.alert ? "is-alert" : undefined}>{t.count}</b>}
          </button>
        ))}
      </div>

      <div id="lpf-panel" role="tabpanel" aria-labelledby={`lpf-tab-${tab}`} className="lpf-panel">
        {tab === "details" && (
          <div className="lpf-grid">
            <section className="lpf-card">
              <Section title="KYC checklist" icon={ShieldCheck} action={!kyc.complete && <button type="button" className="lpf-link" onClick={() => onEdit(banker)}>Fill in</button>}>
                <ul className="lpf-check">
                  {checklist.map((c) => (
                    <li key={c.label} className={c.ok ? "is-ok" : c.optional ? "is-optional" : "is-missing"}>
                      {c.ok ? <CheckCircle size={16} /> : c.optional ? <Circle size={16} /> : <AlertTriangle size={16} />}
                      <span>{c.label}{c.optional && !c.ok && <small> · optional</small>}</span>
                    </li>
                  ))}
                </ul>
              </Section>
            </section>

            <section className="lpf-card">
              <Section title="Branch" icon={MapPin}>
                <dl className="lpf-rows">
                  <Row label="Branch">{p.branchName}</Row>
                  <Row label="City">{[p.city, p.pincode].filter(Boolean).join(" · ")}</Row>
                  <Row label="Address">{p.branchAddress}</Row>
                </dl>
                {pinned && (
                  <div className="lpf-map">
                    <Suspense fallback={<div className="li-map-placeholder">Loading map…</div>}>
                      <LenderNetworkMap officers={[{ ...banker, profile: p }]} />
                    </Suspense>
                  </div>
                )}
              </Section>
            </section>

            <section className="lpf-card">
              <Section title="What they cover" icon={Landmark}>
                <dl className="lpf-rows lpf-rows--wide">
                  <Row label="Products">{types.length ? <span className="lpf-chips">{types.map((t) => <span key={t} className="lpf-chip">{t === "secured" ? "Secured" : "Unsecured"}</span>)}</span> : null}</Row>
                  <Row label="Countries">{p.products?.countries}</Row>
                  <Row label="Courses">{p.products?.courses}</Row>
                  <Row label="Notes">{p.notes && <span className="lpf-notes">{p.notes}</span>}</Row>
                </dl>
              </Section>
            </section>

            <section className="lpf-card">
              <Section title="Account" icon={UserRound}>
                <dl className="lpf-rows lpf-rows--wide">
                  <Row label="Signs in with">{banker.email}</Row>
                  <Row label="Status">{banker.status === "active" ? "Active" : "Disabled"}</Row>
                  <Row label="Added">{banker.createdAt ? day(banker.createdAt) : null}</Row>
                  <Row label="Last updated">{p.updatedAt ? `${day(p.updatedAt)}${p.updatedBy ? ` by ${p.updatedBy}` : ""}` : null}</Row>
                </dl>
              </Section>
            </section>
          </div>
        )}

        {tab === "students" && (
          <section className="lpf-card">
            <Section title={`Students shared with ${firstName}`} action={<button type="button" className="lpf-link" onClick={() => onShare(banker)}>Manage sharing</button>}>
              {held.length === 0 ? (
                <div className="lpf-blank">
                  <p>No students are shared with {firstName} yet.</p>
                  <button type="button" className="lpf-btn" onClick={() => onShare(banker)}><Send size={15} /> Share files</button>
                </div>
              ) : (
                <ul className="lpf-students">
                  {held.map((s) => (
                    <li key={s.studentKey || s.name}>
                      <button type="button" onClick={() => onOpenStudent(s)}>
                        <span className="lpf-s-name"><strong>{s.personalInfo?.firstName ? [s.personalInfo.firstName, s.personalInfo.lastName].filter(Boolean).join(" ") : (s.name || "").split("__")[0]}</strong><small>{s.applicationId || s.email || ""}</small></span>
                        {renderStatus(s)}
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </Section>
          </section>
        )}

        {tab === "documents" && (
          <section className="lpf-card">
            <Section title="KYC documents" icon={FileText} action={<button type="button" className="lpf-link" onClick={() => onEdit(banker)}>Add or remove</button>}>
              {docMsg && <p className={`bl-msg bl-msg--${docMsg.type}`} role="status">{docMsg.text}</p>}
              {documents.length === 0 ? (
                <div className="lpf-blank">
                  <p>No documents yet. An Employee ID card or an authorisation letter completes their KYC.</p>
                  <button type="button" className="lpf-btn" onClick={() => onEdit(banker)}><FileText size={15} /> Upload a document</button>
                </div>
              ) : (
                <ul className="lpf-docs">
                  {documents.map((d) => (
                    <li key={d.id} className={`lpf-doc${d.status === "rejected" ? " is-rejected" : ""}`}>
                      <span className={`lpf-doc-icon${isImage(d) ? " is-image" : ""}`} aria-hidden="true">{isImage(d) ? <FileImage size={22} /> : <FileText size={22} />}</span>
                      <span className="lpf-doc-text">
                        <strong>{docKindLabel(d.kind)}</strong>
                        <small>{d.name}</small>
                        <small>{size(d.size)} · {d.uploadedBy ? `by ${d.uploadedBy}, ` : ""}{day(d.uploadedAt)}</small>
                      </span>
                      <span className="lpf-doc-actions">
                        <button type="button" className="lpf-btn is-quiet is-sm" onClick={() => setViewing(d)}><Eye size={14} /> View</button>
                        <button type="button" className="lpf-icon" onClick={() => openLenderDocument(banker.id, d, { download: true })} aria-label={`Download ${d.name}`} title="Download"><Download size={15} /></button>
                        {d.status !== "rejected" && (
                          <button type="button" className="lpf-icon is-danger" onClick={() => setRejecting(d)} aria-label={`Reject ${d.name}`} title="Reject and ask to re-upload"><ThumbsDown size={15} /></button>
                        )}
                      </span>
                      {d.rejection && (
                        <div className="lpf-doc-rejection">
                          <span className="lpf-doc-flag"><ThumbsDown size={12} /> Rejected — waiting for a new upload</span>
                          <p><strong>{d.rejection.reasonLabel}</strong>{d.rejection.note ? ` · ${d.rejection.note}` : ""}</p>
                          <small>by {d.rejection.by || "staff"}, {when(d.rejection.at)}</small>
                          <button type="button" className="lpf-link" onClick={() => undoReject(d)}><Undo2 size={13} /> Undo</button>
                        </div>
                      )}
                    </li>
                  ))}
                </ul>
              )}
            </Section>
          </section>
        )}

        {tab === "reader" && canManageReader && <LenderReaderAccess bankerId={banker.id} />}

        {tab === "activity" && (
          <section className="lpf-card">
            <Section title="Activity" icon={History}>
              {activity === null ? <p className="lpf-empty"><RefreshCw size={14} className="spin" /> Loading…</p>
                : activity.length === 0 ? <p className="lpf-empty">Nothing recorded yet.</p> : (
                  <ol className="lpf-timeline">
                    {activity.map((e) => (
                      <li key={e.id}>
                        <span className={`lpf-dot${e.action === "banker_access.revoke" ? " is-red" : e.action.startsWith("lender.") ? " is-blue" : ""}`} aria-hidden="true" />
                        <span className="lpf-t-text">
                          <strong>{actionLabel(e.action)}</strong>
                          <small>
                            {e.actor}{e.role ? ` (${e.role})` : ""}
                            {e.target && e.target !== banker.name ? ` · ${String(e.target).split("__")[0]}` : ""}
                            {e.details?.fileName ? ` · ${e.details.fileName}` : ""}
                          </small>
                        </span>
                        <time>{when(e.ts)}</time>
                      </li>
                    ))}
                  </ol>
                )}
            </Section>
          </section>
        )}
      </div>

      {viewing && <DocViewer bankerId={banker.id} doc={viewing} onClose={() => setViewing(null)} onReject={(d) => { setViewing(null); setRejecting(d); }} />}
      {rejecting && (
        <RejectDialog
          bankerId={banker.id}
          doc={rejecting}
          lenderName={name}
          onClose={() => setRejecting(null)}
          onDone={(d) => {
            setRejecting(null);
            setDocMsg({ type: "ok", text: `${docKindLabel(d.kind)} rejected. ${name} will be asked to upload a new one before opening student files.` });
            reloadKyc();
          }}
        />
      )}
    </div>
  );
}
