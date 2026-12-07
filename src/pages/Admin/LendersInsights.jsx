// Banks & Lenders: the analytics overview and the officer directory, built
// from each officer's KYC details and the students shared with them.
//
// Status colours (validated with the dataviz palette checker, in this order):
// sanctioned #16a34a · pending #d97706 · in process #2448c9 · rejected #dc2626.
// Every segment also has a legend entry, a tooltip and a table row, so no
// number depends on colour alone.
import { lazy, Suspense, useState } from "react";
import {
  AlertTriangle, BadgeCheck, Building2, CheckCircle, Eye, FileCheck2, Hourglass, Landmark, Mail, MapPin,
  Pencil, Phone, Search, Send, ShieldAlert, ShieldCheck, TrendingUp, Users,
} from "lucide-react";
import { getBankLogo } from "../../utils/bankOptions";
import { STATUS, pct, initials } from "../../utils/lenderStats";
import "./LendersInsights.css";

const LenderNetworkMap = lazy(() => import("./LenderNetworkMap"));

function Kpi({ icon: Icon, label, value, sub, tone, onClick }) {
  const Tag = onClick ? "button" : "div";
  return (
    <Tag {...(onClick ? { type: "button", onClick } : {})} className={`li-kpi is-${tone}${onClick ? " is-link" : ""}`}>
      <span className="li-kpi-top"><span>{label}</span><Icon size={17} aria-hidden="true" /></span>
      <strong className="li-kpi-value">{value}</strong>
      <span className="li-kpi-sub">{sub}</span>
    </Tag>
  );
}

// One lender's files split by status, with a tooltip per segment.
function StatusBar({ row, max, compactInr }) {
  const [hover, setHover] = useState(null);
  const width = max ? Math.max(2, (row.files / max) * 100) : 0;
  return (
    <div className="li-bar-row">
      <div className="li-bar-label">
        <img src={getBankLogo(row.bank)} alt="" className="li-logo" />
        <span>
          <strong>{row.bank}</strong>
          <small>{row.officers.length} officer{row.officers.length === 1 ? "" : "s"}</small>
        </span>
      </div>
      <div className="li-bar-track">
        <div className="li-bar" style={{ width: `${width}%` }} onMouseLeave={() => setHover(null)}>
          {STATUS.map((st) => row[st.key] > 0 && (
            <span
              key={st.key}
              tabIndex={0}
              className="li-seg"
              style={{ flexGrow: row[st.key], background: st.color }}
              aria-label={`${row.bank}: ${row[st.key]} ${st.label.toLowerCase()}`}
              onMouseEnter={() => setHover(st.key)}
              onFocus={() => setHover(st.key)}
              onBlur={() => setHover(null)}
            />
          ))}
        </div>
        {hover && (
          <div className="li-tip" role="tooltip">
            <strong>{row.bank}</strong>
            {STATUS.map((st) => (
              <span key={st.key} className={st.key === hover ? "is-on" : ""}>
                <i style={{ background: st.color }} /> {st.label} <b>{row[st.key]}</b>
              </span>
            ))}
            <span>Sanctioned value <b>{compactInr(row.value)}</b></span>
          </div>
        )}
      </div>
      <div className="li-bar-end">
        <strong>{row.files}</strong>
        <small>{row.approval == null ? "—" : `${row.approval}% approved`}</small>
      </div>
    </div>
  );
}

export function LendersOverview({ bankers, stats, compactInr, onEdit, onOpenRequests, pendingRequests, onOpenDirectory, onView }) {
  const [showTable, setShowTable] = useState(false);
  const { totals, lenders, kycMissing } = stats;
  const maxFiles = Math.max(1, ...lenders.map((l) => l.files));
  const kycPct = pct(stats.kycDone, bankers.length) ?? 0;
  const topOfficers = bankers
    .map((b) => ({ b, ...stats.officer.get(b.name) }))
    .filter((o) => o.files > 0)
    .sort((a, b) => b.sanctioned - a.sanctioned || b.files - a.files)
    .slice(0, 6);
  const maxCity = Math.max(1, ...stats.cities.map(([, n]) => n));

  return (
    <div className="li">
      <section className="li-kpis" aria-label="Lending at a glance">
        <Kpi icon={Building2} tone="violet" label="Lenders" value={lenders.length} sub={lenders[0] ? `Most files: ${lenders[0].bank}` : "No lenders yet"} />
        <Kpi icon={Users} tone="blue" label="Loan officers" value={bankers.length} sub={`${stats.kycDone} of ${bankers.length} KYC complete`} onClick={onOpenDirectory} />
        <Kpi icon={FileCheck2} tone="teal" label="Files with lenders" value={totals.files} sub={stats.notShared ? `${stats.notShared} students not shared yet` : "Every student is shared"} />
        <Kpi icon={TrendingUp} tone="indigo" label="In process" value={totals.inprocess} sub={`${totals.pending} not started yet`} />
        <Kpi icon={BadgeCheck} tone="green" label="Sanctioned" value={totals.sanctioned} sub={totals.value ? `${compactInr(totals.value)} sanctioned` : "No sanctions yet"} />
        <Kpi icon={ShieldCheck} tone="gold" label="Approval rate" value={stats.approval == null ? "—" : `${stats.approval}%`} sub={`${totals.sanctioned} sanctioned · ${totals.strictRejected} rejected`} />
        {pendingRequests > 0 && <Kpi icon={Hourglass} tone="red" label="Requests to review" value={pendingRequests} sub="Waiting for approval" onClick={onOpenRequests} />}
      </section>

      <div className="li-grid">
        <section className="li-card li-span-2" aria-labelledby="li-perf">
          <header className="li-card-head">
            <div>
              <h2 id="li-perf">Lender performance</h2>
              <p>Student files with each lender, by where the loan stands. Approval rate = sanctioned ÷ (sanctioned + rejected).</p>
            </div>
            <button type="button" className="li-link" onClick={() => setShowTable((v) => !v)} aria-expanded={showTable}>{showTable ? "Hide table" : "Show as table"}</button>
          </header>
          <ul className="li-legend" aria-label="Legend">
            {STATUS.map((st) => <li key={st.key}><i style={{ background: st.color }} /> {st.label}</li>)}
          </ul>
          {lenders.length === 0 ? <p className="li-empty">No lenders yet.</p> : (
            <div className="li-bars">{lenders.map((l) => <StatusBar key={l.bank} row={l} max={maxFiles} compactInr={compactInr} />)}</div>
          )}
          {showTable && (
            <div className="li-table-wrap">
              <table className="li-table">
                <thead><tr><th>Lender</th><th className="is-num">Officers</th><th className="is-num">Files</th>{STATUS.map((st) => <th key={st.key} className="is-num">{st.label}</th>)}<th className="is-num">Approval</th><th className="is-num">Sanctioned value</th></tr></thead>
                <tbody>
                  {lenders.map((l) => (
                    <tr key={l.bank}>
                      <td>{l.bank}</td><td className="is-num">{l.officers.length}</td><td className="is-num">{l.files}</td>
                      {STATUS.map((st) => <td key={st.key} className="is-num">{l[st.key]}</td>)}
                      <td className="is-num">{l.approval == null ? "—" : `${l.approval}%`}</td><td className="is-num">{compactInr(l.value)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>

        <section className="li-card" aria-labelledby="li-kyc">
          <header className="li-card-head"><div><h2 id="li-kyc">KYC compliance</h2><p>Details and an ID document on file for every officer.</p></div></header>
          <div className="li-kyc-hero">
            <strong>{stats.kycDone}<small>/{bankers.length}</small></strong>
            <span>{kycPct}% complete</span>
          </div>
          <div className="li-meter" role="img" aria-label={`${kycPct}% of officers have complete KYC`}><span style={{ width: `${kycPct}%` }} /></div>
          {kycMissing.length === 0 ? (
            <p className="li-ok"><CheckCircle size={15} aria-hidden="true" /> Every officer’s KYC is complete.</p>
          ) : (
            <>
              <p className="li-note"><ShieldAlert size={14} aria-hidden="true" /> These officers can’t open student files until their KYC is done. They’re asked at their next sign-in; you can also fill it in.</p>
              <ul className="li-kyc-list">
                {kycMissing.slice(0, 7).map((b) => (
                  <li key={b.id}>
                    <img src={getBankLogo(b.bank)} alt="" className="li-logo li-logo--sm" />
                    <button type="button" className="li-name-btn" onClick={() => onView(b)}><strong>{b.profile?.contactName || b.name}</strong><small>{(b.kyc?.missing || []).join(" + ") || "details"}</small></button>
                    <button type="button" className="li-icon-btn" onClick={() => onEdit(b)} aria-label={`Complete KYC for ${b.name}`}><Pencil size={14} /></button>
                  </li>
                ))}
              </ul>
              {kycMissing.length > 7 && <button type="button" className="li-link" onClick={onOpenDirectory}>All {kycMissing.length} in the directory</button>}
            </>
          )}
        </section>

        <section className="li-card li-span-2" aria-labelledby="li-map">
          <header className="li-card-head">
            <div><h2 id="li-map">Branch network</h2><p>{stats.pinned.length} of {bankers.length} officers have their branch pinned on the map.</p></div>
          </header>
          <Suspense fallback={<div className="li-map-placeholder">Loading map…</div>}>
            <LenderNetworkMap officers={stats.pinned} />
          </Suspense>
        </section>

        <section className="li-card" aria-labelledby="li-city">
          <header className="li-card-head"><div><h2 id="li-city">Officers by city</h2><p>Where your lender contacts sit.</p></div></header>
          {stats.cities.length === 0 ? <p className="li-empty">No branch cities yet — they appear as officers complete their KYC.</p> : (
            <ul className="li-hbars">
              {stats.cities.slice(0, 8).map(([city, n]) => (
                <li key={city} title={`${city}: ${n} officer${n === 1 ? "" : "s"}`}>
                  <span className="li-hbar-label">{city}</span>
                  <span className="li-hbar-track"><span style={{ width: `${(n / maxCity) * 100}%` }} /></span>
                  <span className="li-hbar-value">{n}</span>
                </li>
              ))}
            </ul>
          )}
          <h3 className="li-subhead">Products covered</h3>
          <div className="li-chips">
            <span className="li-chip"><b>{stats.products.secured}</b> secured</span>
            <span className="li-chip"><b>{stats.products.unsecured}</b> unsecured</span>
          </div>
        </section>

        <section className="li-card li-span-3" aria-labelledby="li-top">
          <header className="li-card-head"><div><h2 id="li-top">Most productive officers</h2><p>By loans sanctioned, then files handled.</p></div></header>
          {topOfficers.length === 0 ? <p className="li-empty">No files shared with officers yet.</p> : (
            <div className="li-table-wrap">
              <table className="li-table">
                <thead><tr><th>Officer</th><th>Branch</th><th className="is-num">Files</th><th className="is-num">In process</th><th className="is-num">Sanctioned</th><th className="is-num">Value</th></tr></thead>
                <tbody>
                  {topOfficers.map((o) => (
                    <tr key={o.b.id}>
                      <td><button type="button" className="li-who li-name-btn" onClick={() => onView(o.b)}><img src={getBankLogo(o.b.bank)} alt="" className="li-logo li-logo--sm" /><span><strong>{o.b.profile?.contactName || o.b.name}</strong><small>{o.b.bank}</small></span></button></td>
                      <td>{[o.b.profile?.branchName, o.b.profile?.city].filter(Boolean).join(", ") || "—"}</td>
                      <td className="is-num">{o.files}</td><td className="is-num">{o.inprocess}</td><td className="is-num">{o.sanctioned}</td><td className="is-num">{compactInr(o.value)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}

export function LendersDirectory({ bankers, stats, compactInr, onEdit, onShare, onView }) {
  const [q, setQ] = useState("");
  const [bank, setBank] = useState("");
  const [city, setCity] = useState("");
  const [kyc, setKyc] = useState("");
  const banks = [...new Set(bankers.map((b) => b.bank || "No lender set"))].sort();
  const cities = stats.cities.map(([c]) => c);
  const needle = q.trim().toLowerCase();
  const list = bankers.filter((b) => {
    const p = b.profile || {};
    if (bank && (b.bank || "No lender set") !== bank) return false;
    if (city && p.city !== city) return false;
    if (kyc === "done" && !b.kyc?.complete) return false;
    if (kyc === "missing" && b.kyc?.complete) return false;
    if (kyc === "rejected" && !b.kyc?.rejected) return false;
    if (!needle) return true;
    return [b.name, b.email, b.bank, p.contactName, p.designation, p.branchName, p.city, p.lenderCode, p.mobile]
      .filter(Boolean).join(" ").toLowerCase().includes(needle);
  });

  return (
    <div className="li">
      <div className="li-filters">
        <label className="li-search"><Search size={15} aria-hidden="true" /><input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search name, branch, city, code, phone" aria-label="Search officers" /></label>
        <select value={bank} onChange={(e) => setBank(e.target.value)} aria-label="Lender"><option value="">All lenders</option>{banks.map((b) => <option key={b}>{b}</option>)}</select>
        <select value={city} onChange={(e) => setCity(e.target.value)} aria-label="City"><option value="">All cities</option>{cities.map((c) => <option key={c}>{c}</option>)}</select>
        <select value={kyc} onChange={(e) => setKyc(e.target.value)} aria-label="KYC"><option value="">Any KYC status</option><option value="done">KYC complete</option><option value="missing">KYC incomplete</option><option value="rejected">Re-upload needed</option></select>
        <span className="li-count">{list.length} of {bankers.length}</span>
      </div>

      {list.length === 0 ? <p className="li-empty li-card">No officers match these filters.</p> : (
        <div className="li-cards">
          {list.map((b) => {
            const p = b.profile || {};
            const o = stats.officer.get(b.name) || {};
            const types = p.products?.types || [];
            return (
              <article key={b.id} className="li-officer">
                <header className="li-officer-head">
                  <span className="li-avatar" aria-hidden="true">{initials(p.contactName || b.name)}</span>
                  <span className="li-officer-id">
                    <button type="button" className="li-name-btn li-name-btn--title" onClick={() => onView(b)}>{p.contactName || b.name}</button>
                    <small>{p.designation || "Designation not added"}</small>
                  </span>
                  <span className={`li-kyc ${b.kyc?.complete ? "is-ok" : "is-missing"}`}>
                    {b.kyc?.complete ? <><ShieldCheck size={12} aria-hidden="true" /> KYC</> : b.kyc?.rejected ? <><AlertTriangle size={12} aria-hidden="true" /> Re-upload needed</> : <><AlertTriangle size={12} aria-hidden="true" /> KYC incomplete</>}
                  </span>
                </header>
                <div className="li-officer-bank">
                  <img src={getBankLogo(b.bank)} alt="" className="li-logo li-logo--sm" />
                  <span>{b.bank || "No lender set"}{p.lenderCode && <em> · {p.lenderCode}</em>}</span>
                </div>
                <ul className="li-contact">
                  <li><MapPin size={13} aria-hidden="true" />{[p.branchName, p.city, p.pincode].filter(Boolean).join(", ") || "Branch not added"}
                    {p.latitude != null && <a href={`https://www.google.com/maps?q=${p.latitude},${p.longitude}`} target="_blank" rel="noopener noreferrer">Map</a>}</li>
                  <li><Phone size={13} aria-hidden="true" />{p.mobile ? <a href={`tel:+91${p.mobile}`}>{p.mobile}</a> : "No mobile"}{p.landline && <> · <a href={`tel:${p.landline.replace(/[^\d+]/g, "")}`}>{p.landline}</a></>}</li>
                  <li><Mail size={13} aria-hidden="true" />{b.email ? <a href={`mailto:${b.email}`}>{b.email}</a> : "No email"}</li>
                </ul>
                {(types.length > 0 || p.products?.countries) && (
                  <div className="li-chips">
                    {types.map((t) => <span key={t} className="li-chip">{t === "secured" ? "Secured" : "Unsecured"}</span>)}
                    {p.products?.countries && <span className="li-chip is-muted">{p.products.countries}</span>}
                  </div>
                )}
                {p.notes && <p className="li-notes">{p.notes}</p>}
                <dl className="li-officer-stats">
                  <div><dt>Files</dt><dd>{o.files || 0}</dd></div>
                  <div><dt>In process</dt><dd>{o.inprocess || 0}</dd></div>
                  <div><dt>Sanctioned</dt><dd>{o.sanctioned || 0}</dd></div>
                  <div><dt>Value</dt><dd>{compactInr(o.value || 0)}</dd></div>
                </dl>
                <footer className="li-officer-actions">
                  <button type="button" className="li-btn" onClick={() => onShare(b)}><Send size={14} /> Share files</button>
                  <button type="button" className="li-btn is-quiet" onClick={() => onView(b)}><Eye size={14} /> View profile</button>
                  <button type="button" className="li-btn is-quiet" onClick={() => onEdit(b)}><Pencil size={14} /> Edit</button>
                  {b.documents?.length > 0 && <span className="li-docs"><Landmark size={13} aria-hidden="true" /> {b.documents.length} doc{b.documents.length === 1 ? "" : "s"}</span>}
                </footer>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
