// A lender's first sign-in (or any sign-in while their KYC is incomplete):
// they fill in their details and upload their ID before any student file
// opens. The server enforces the same rule (Backend middleware/auth.js).
import { useEffect, useState } from "react";
import { AlertTriangle, CheckCircle, Circle, Landmark, LogOut, RefreshCw, ShieldCheck } from "lucide-react";
import { LenderKycFields, LenderDocuments } from "../Admin/LenderKyc";
import {
  docKindLabel, emptyProfile, profileProblem, fetchLenderProfile, saveLenderProfile,
  uploadLenderDocument, removeLenderDocument, openLenderDocument,
} from "../../utils/lenderKyc";
import { getBankLogo } from "../../utils/bankOptions";
import "./LenderKycGate.css";

const ME = "me"; // the lender's own KYC: /api/admins/me/...

export default function LenderKycGate({ onComplete, onSignOut }) {
  const [account, setAccount] = useState(null);
  const [profile, setProfile] = useState(null);
  const [documents, setDocuments] = useState([]);
  const [kyc, setKyc] = useState({ complete: false, missing: [] });
  const [saving, setSaving] = useState(false);
  const [docBusy, setDocBusy] = useState(false);
  const [msg, setMsg] = useState(null);
  const [sentBack, setSentBack] = useState(false); // here only to re-upload what staff rejected

  useEffect(() => {
    let cancelled = false;
    fetchLenderProfile(ME).then((r) => {
      if (cancelled) return;
      if (!r.success) { setMsg({ type: "err", text: r.error || "Couldn’t load your details." }); setProfile(emptyProfile()); return; }
      setAccount(r.account);
      setProfile({ ...emptyProfile(), ...(r.profile || {}), products: { types: [], countries: "", courses: "", ...(r.profile?.products || {}) } });
      setDocuments(r.documents || []);
      setKyc(r.kyc);
      setSentBack(Boolean(r.profile) && (r.documents || []).some((d) => d.status === "rejected"));
    }).catch(() => { if (!cancelled) { setMsg({ type: "err", text: "Couldn’t reach the server. Check your connection." }); setProfile(emptyProfile()); } });
    return () => { cancelled = true; };
  }, []);

  const detailsSaved = !kyc.missing.includes("details");
  const hasProof = !kyc.missing.some((m) => m.startsWith("ID"));
  const rejected = documents.filter((d) => d.status === "rejected");
  const reuploadOnly = sentBack && detailsSaved;

  const save = async (e) => {
    e.preventDefault();
    const problem = profileProblem(profile);
    if (problem) { setMsg({ type: "err", text: problem }); return; }
    setSaving(true);
    setMsg(null);
    try {
      const r = await saveLenderProfile(ME, profile);
      if (!r.success) { setMsg({ type: "err", text: r.error || "Couldn’t save your details." }); return; }
      setKyc(r.kyc);
      if (r.kyc.complete) onComplete();
      else setMsg({ type: "ok", text: "Details saved. Now upload your Employee ID card or an Authorisation letter to finish." });
    } finally {
      setSaving(false);
    }
  };

  const addDoc = async (kind, file) => {
    setDocBusy(true);
    try {
      const r = await uploadLenderDocument(ME, kind, file);
      if (!r.success) return r.error || "Upload failed.";
      // The server replaces a rejected document of the same kind
      const fresh = await fetchLenderProfile(ME);
      if (fresh.success) { setDocuments(fresh.documents || []); setKyc(fresh.kyc); }
      else setDocuments((prev) => [...prev, r.document]);
      if (fresh.success && fresh.kyc.complete && sentBack) setMsg({ type: "ok", text: "Thanks — your new document is on file. You can open student files again." });
      return null;
    } finally {
      setDocBusy(false);
    }
  };
  const removeDoc = async (doc) => {
    if (!window.confirm(`Remove ${doc.name}?`)) return;
    setDocBusy(true);
    try {
      const r = await removeLenderDocument(ME, doc.id);
      if (r.success) {
        setDocuments((prev) => prev.filter((d) => d.id !== doc.id));
        const fresh = await fetchLenderProfile(ME);
        if (fresh.success) setKyc(fresh.kyc);
      } else setMsg({ type: "err", text: r.error || "Couldn’t remove the document." });
    } finally {
      setDocBusy(false);
    }
  };
  const openDoc = (doc, download) => openLenderDocument(ME, doc, { download }).catch((err) => setMsg({ type: "err", text: err.message }));

  if (!profile) {
    return (
      <div className="lkg lkg--loading" role="status">
        <RefreshCw size={18} className="spin" aria-hidden="true" /> Checking your details…
      </div>
    );
  }

  return (
    <div className="lkg">
      <header className="lkg-head">
        <span className="lkg-icon" aria-hidden="true"><ShieldCheck size={22} /></span>
        <div>
          <h1>{reuploadOnly ? "Please upload your document again" : "Complete your details to open student files"}</h1>
          <p>{reuploadOnly
            ? "Our team couldn’t accept a document you uploaded. Upload a clear new copy below to open student files again."
            : "We keep a verified record of every lender contact we share student documents with. This takes about two minutes, once."}</p>
        </div>
      </header>

      {rejected.length > 0 && (
        <div className="lkg-rejected" role="alert">
          <AlertTriangle size={18} aria-hidden="true" />
          <div>
            <strong>{rejected.length === 1 ? "A document was sent back" : `${rejected.length} documents were sent back`}</strong>
            <ul>
              {rejected.map((d) => (
                <li key={d.id}>
                  <b>{docKindLabel(d.kind)}</b> ({d.name}): {d.rejection?.reasonLabel || "Rejected"}{d.rejection?.note ? ` — “${d.rejection.note}”` : ""}
                </li>
              ))}
            </ul>
            <small>Choose the same document type below and upload a new file. It replaces the rejected one.</small>
          </div>
        </div>
      )}

      <ol className="lkg-steps" aria-label="What’s needed">
        <li className={detailsSaved ? "is-done" : ""}>{detailsSaved ? <CheckCircle size={16} /> : <Circle size={16} />} Your contact and branch details</li>
        <li className={hasProof ? "is-done" : ""}>{hasProof ? <CheckCircle size={16} /> : <Circle size={16} />} Your Employee ID card or an Authorisation letter</li>
        {rejected.length > 0 && <li>{<Circle size={16} />} A new copy of each document sent back</li>}
      </ol>

      {account && (
        <div className="lkg-account">
          <span className="lkg-logo">{account.bank ? <img src={getBankLogo(account.bank)} alt="" /> : <Landmark size={18} aria-hidden="true" />}</span>
          <span>
            <strong>{account.name}</strong>
            <small>{[account.bank, account.email].filter(Boolean).join(" · ")}</small>
          </span>
        </div>
      )}

      <form className="lkg-form" onSubmit={save}>
        <LenderKycFields value={profile} onChange={setProfile} bank={account?.bank} />
        <LenderDocuments documents={documents} onAdd={addDoc} onRemove={removeDoc} onOpen={openDoc} busy={docBusy} />
        {msg && <p className={`bl-msg bl-msg--${msg.type}`} role="status">{msg.text}</p>}
        <div className="lkg-actions">
          <button type="submit" className="adm-btn adm-btn--primary" disabled={saving}>
            {saving ? <><RefreshCw size={15} className="spin" /> Saving…</> : kyc.complete ? "Save and open student files" : "Save details"}
          </button>
          {kyc.complete && <button type="button" className="adm-btn adm-btn--outline" onClick={onComplete}>Go to student files</button>}
          <button type="button" className="adm-btn adm-btn--ghost" onClick={onSignOut}><LogOut size={15} /> Sign out</button>
        </div>
      </form>
    </div>
  );
}
