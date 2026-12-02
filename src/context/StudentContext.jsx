/* eslint-disable react-refresh/only-export-components */
import { createContext, useContext, useEffect, useRef, useState } from "react";
import { clearApplicantToken } from "../utils/applicantApi";
import { SESSION_ENDED_EVENT, endStaffSession } from "../utils/sessionGuard";

const StudentContext = createContext(null);

// Admin session TTL: 8 hours in milliseconds
const ADMIN_SESSION_TTL_MS = 8 * 60 * 60 * 1000;

function isAdminSessionValid() {
  try {
    const raw = localStorage.getItem("abroad_admin_session");
    if (!raw) return false;
    const { active, expiresAt } = JSON.parse(raw);
    return active === true && Date.now() < expiresAt;
  } catch {
    return false;
  }
}

function getStoredAdminRole() {
  try {
    const raw = localStorage.getItem("abroad_admin_session");
    if (!raw) return null;
    const { role } = JSON.parse(raw);
    return role || null;
  } catch {
    return null;
  }
}

function getStoredAdvisorName() {
  try {
    const raw = localStorage.getItem("abroad_admin_session");
    if (!raw) return "";
    const { advisorName } = JSON.parse(raw);
    return advisorName || "";
  } catch {
    return "";
  }
}

function getStoredAdminName() {
  try {
    const raw = localStorage.getItem("abroad_admin_session");
    if (!raw) return "";
    const { adminName } = JSON.parse(raw);
    return adminName || "";
  } catch {
    return "";
  }
}

function getStoredAdminToken() {
  try {
    const raw = localStorage.getItem("abroad_admin_session");
    if (!raw) return "";
    const { token } = JSON.parse(raw);
    return token || "";
  } catch {
    return "";
  }
}

function getStoredAdminAccount() {
  try {
    const raw = localStorage.getItem("abroad_admin_session");
    if (!raw) return null;
    return JSON.parse(raw).account || null;
  } catch {
    return null;
  }
}

function getStoredAdminBank() {
  try {
    const raw = localStorage.getItem("abroad_admin_session");
    if (!raw) return "";
    const { adminBank } = JSON.parse(raw);
    return adminBank || "";
  } catch {
    return "";
  }
}

export function StudentProvider({ children }) {
  const [student, setStudentState] = useState(() => {
    try {
      const saved = localStorage.getItem("abroad_student");
      return saved ? JSON.parse(saved) : null;
    } catch {
      return null;
    }
  });

  const [isAdmin, setIsAdmin] = useState(() => isAdminSessionValid());
  const [adminRole, setAdminRole] = useState(() =>
    isAdminSessionValid() ? getStoredAdminRole() : null,
  );
  const [adminAdvisorName, setAdminAdvisorName] = useState(() =>
    isAdminSessionValid() ? getStoredAdvisorName() : "",
  );
  const [adminName, setAdminName] = useState(() =>
    isAdminSessionValid() ? getStoredAdminName() : "",
  );
  const [adminToken, setAdminToken] = useState(() =>
    isAdminSessionValid() ? getStoredAdminToken() : "",
  );
  const [adminBank, setAdminBank] = useState(() =>
    isAdminSessionValid() ? getStoredAdminBank() : "",
  );
  // { id, name, email, role, company: { id, name, slug, kind } } from the server
  const [adminAccount, setAdminAccount] = useState(() =>
    isAdminSessionValid() ? getStoredAdminAccount() : null,
  );

  const setStudent = (data) => {
    setStudentState(data);
    localStorage.setItem("abroad_student", JSON.stringify(data));
  };

  const clearStudent = () => {
    setStudentState(null);
    localStorage.removeItem("abroad_student");
    clearApplicantToken();
  };

  // role: "superadmin" | "admin" | "advisor" | "banker"
  // advisorName: the advisor's name (same as adminName for advisors)
  // name: the account's display name
  // token: JWT from backend
  // bank: the bank name for lender accounts
  // account: the server's account summary (id, email, company)
  const loginAdmin = (role = "superadmin", advisorName = "", name = "", token = "", bank = "", account = null) => {
    setIsAdmin(true);
    setAdminAccount(account);
    setAdminRole(role);
    setAdminAdvisorName(advisorName);
    setAdminName(name);
    setAdminToken(token);
    setAdminBank(bank);
    localStorage.setItem(
      "abroad_admin_session",
      JSON.stringify({
        active: true,
        role,
        advisorName,
        adminName: name,
        token,
        adminBank: bank,
        account,
        expiresAt: Date.now() + ADMIN_SESSION_TTL_MS,
      }),
    );
    localStorage.removeItem("abroad_admin");
  };

  // Refresh the stored account summary (e.g. after the company logo changes).
  const updateAdminAccount = (account) => {
    if (!account) return;
    setAdminAccount(account);
    try {
      const raw = localStorage.getItem("abroad_admin_session");
      if (raw) localStorage.setItem("abroad_admin_session", JSON.stringify({ ...JSON.parse(raw), account }));
    } catch { /* storage blocked: the in-memory copy still updates */ }
  };

  const logoutAdmin = () => {
    setIsAdmin(false);
    setAdminRole(null);
    setAdminAdvisorName("");
    setAdminName("");
    setAdminToken("");
    setAdminBank("");
    setAdminAccount(null);
    localStorage.removeItem("abroad_admin_session");
    localStorage.removeItem("abroad_admin");
  };

  // The session can end outside this page: the server says it's over (a
  // 401 — utils/sessionGuard.js), it's signed out or replaced in another
  // tab, or it expired while the tab sat in the background. Any of these
  // signs this tab out too, so the guards send it to the sign-in page
  // instead of leaving a page whose every request fails.
  const logoutRef = useRef(logoutAdmin);
  useEffect(() => { logoutRef.current = logoutAdmin; });
  const isAdminRef = useRef(isAdmin);
  useEffect(() => { isAdminRef.current = isAdmin; }, [isAdmin]);
  useEffect(() => {
    const onEnded = () => logoutRef.current();
    const onStorage = (e) => {
      if (e.key !== "abroad_admin_session" || !isAdminRef.current) return;
      if (!e.newValue) endStaffSession("You signed out in another tab. Please sign in again.");
      else if (JSON.parse(e.newValue || "{}").token !== JSON.parse(e.oldValue || "{}").token) window.location.reload();
    };
    const onReturn = () => {
      if (document.visibilityState === "visible" && isAdminRef.current && !isAdminSessionValid()) endStaffSession();
    };
    window.addEventListener(SESSION_ENDED_EVENT, onEnded);
    window.addEventListener("storage", onStorage);
    document.addEventListener("visibilitychange", onReturn);
    window.addEventListener("focus", onReturn);
    return () => {
      window.removeEventListener(SESSION_ENDED_EVENT, onEnded);
      window.removeEventListener("storage", onStorage);
      document.removeEventListener("visibilitychange", onReturn);
      window.removeEventListener("focus", onReturn);
    };
  }, []);

  const checkAdminSession = () => {
    if (isAdmin && !isAdminSessionValid()) {
      logoutAdmin();
      return false;
    }
    return isAdmin;
  };

  const validSession = checkAdminSession();

  return (
    <StudentContext.Provider
      value={{
        student,
        setStudent,
        clearStudent,
        isAdmin: validSession,
        adminRole: validSession ? adminRole : null,
        adminAdvisorName: validSession ? adminAdvisorName : "",
        adminName: validSession ? adminName : "",
        adminToken: validSession ? adminToken : "",
        adminBank: validSession ? adminBank : "",
        adminAccount: validSession ? adminAccount : null,
        loginAdmin,
        updateAdminAccount,
        logoutAdmin,
      }}
    >
      {children}
    </StudentContext.Provider>
  );
}

export const useStudent = () => useContext(StudentContext);
