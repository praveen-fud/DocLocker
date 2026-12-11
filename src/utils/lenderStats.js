// Banks & Lenders analytics: each lender's and officer's student files by
// loan status, KYC compliance, cities and products (LendersInsights.jsx).
import { useMemo } from "react";

export const STATUS = [
  { key: "sanctioned", label: "Sanctioned", color: "#16a34a" },
  { key: "pending", label: "Pending", color: "#d97706" },
  { key: "inprocess", label: "In process", color: "#2448c9" },
  { key: "rejected", label: "Rejected / dropped", color: "#dc2626" },
];
const statusOf = (s) => {
  if (s.loanStatus === "sanctioned" || s.loanStatus === "disbursed") return "sanctioned";
  if (s.loanStatus === "inprocess") return "inprocess";
  if (s.loanStatus === "rejected" || s.loanStatus === "dropped") return "rejected";
  return "pending";
};
export const pct = (n, d) => (d ? Math.round((n / d) * 100) : null);
// A readable name for an officer: their contact name, else the part of their
// login email before the @ ("rakhi.thakur@x.com" -> "Rakhi Thakur").
export function officerName(b = {}) {
  const contact = b.profile?.contactName?.trim();
  if (contact) return contact;
  const n = b.name || "";
  if (!n.includes("@")) return n;
  return n.split("@")[0].split(/[._-]+/).filter(Boolean).map((w) => w[0].toUpperCase() + w.slice(1)).join(" ") || n;
}
export const officerPlace = (p = {}) => [p.branchName, p.city].filter(Boolean).join(", ");
// "done" | "rejected" (a KYC document was sent back) | "missing"
export const kycState = (b = {}) => (b.kyc?.rejected ? "rejected" : b.kyc?.complete ? "done" : "missing");
export const initials = (n = "") => n.split(/[\s.@_]+/).filter(Boolean).slice(0, 2).map((w) => w[0]?.toUpperCase()).join("") || "?";

// Everything the two views show, worked out once.
export function useLenderStats(bankers, students, amountOf) {
  return useMemo(() => {
    const names = new Set(bankers.map((b) => b.name));
    const blank = () => ({ files: 0, sanctioned: 0, pending: 0, inprocess: 0, rejected: 0, strictRejected: 0, value: 0 });
    const officer = new Map(bankers.map((b) => [b.name, blank()]));
    const lenderMap = new Map();
    for (const b of bankers) {
      const bank = b.bank || "No lender set";
      if (!lenderMap.has(bank)) lenderMap.set(bank, { bank, officers: [], ...blank(), students: new Set() });
      lenderMap.get(bank).officers.push(b);
    }
    const sharedStudents = new Set();
    for (const s of students) {
      const holders = (s.sharedBankers || []).filter((n) => names.has(n));
      if (!holders.length) continue;
      sharedStudents.add(s);
      const st = statusOf(s);
      const value = st === "sanctioned" ? amountOf(s) : 0;
      for (const n of holders) {
        const o = officer.get(n);
        o.files += 1; o[st] += 1; o.value += value;
        if (s.loanStatus === "rejected") o.strictRejected += 1;
      }
      // A student counts once per lender even if two of its officers have them.
      for (const bank of new Set(holders.map((n) => bankers.find((b) => b.name === n)?.bank || "No lender set"))) {
        const l = lenderMap.get(bank);
        if (!l || l.students.has(s)) continue;
        l.students.add(s);
        l.files += 1; l[st] += 1; l.value += value;
        if (s.loanStatus === "rejected") l.strictRejected += 1;
      }
    }
    const lenders = [...lenderMap.values()]
      .map((l) => ({ ...l, approval: pct(l.sanctioned, l.sanctioned + l.strictRejected) }))
      .sort((a, b) => b.files - a.files || b.officers.length - a.officers.length || a.bank.localeCompare(b.bank));

    const shared = [...sharedStudents];
    const totals = blank();
    for (const s of shared) {
      const st = statusOf(s);
      totals[st] += 1;
      if (st === "sanctioned") totals.value += amountOf(s);
      if (s.loanStatus === "rejected") totals.strictRejected += 1;
    }
    totals.files = shared.length;

    const kycDone = bankers.filter((b) => b.kyc?.complete);
    const cities = new Map();
    for (const b of bankers) {
      const city = b.profile?.city?.trim();
      if (city) cities.set(city, (cities.get(city) || 0) + 1);
    }
    const products = { secured: 0, unsecured: 0 };
    for (const b of bankers) for (const t of b.profile?.products?.types || []) if (t in products) products[t] += 1;

    return {
      officer, lenders, totals,
      approval: pct(totals.sanctioned, totals.sanctioned + totals.strictRejected),
      kycDone: kycDone.length,
      kycMissing: bankers.filter((b) => !b.kyc?.complete),
      cities: [...cities.entries()].sort((a, b) => b[1] - a[1]),
      products,
      pinned: bankers.filter((b) => b.profile?.latitude != null && b.profile?.longitude != null),
      notShared: students.length - shared.length,
    };
  }, [bankers, students, amountOf]);
}

