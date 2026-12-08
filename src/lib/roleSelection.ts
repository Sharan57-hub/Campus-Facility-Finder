import { useCallback, useEffect, useState } from "react";

export type EntryRole = "student" | "visitor" | "admin";

const STORAGE_KEY = "cff.entryRole";
const CHANGE_EVENT = "cff:entry-role-change";

export function getSelectedEntryRole(): EntryRole | null {
  try {
    const value = window.sessionStorage.getItem(STORAGE_KEY);
    if (value === "student" || value === "visitor" || value === "admin") {
      return value;
    }
    return null;
  } catch {
    return null;
  }
}

export function setSelectedEntryRole(role: EntryRole | null) {
  try {
    if (role) {
      window.sessionStorage.setItem(STORAGE_KEY, role);
    } else {
      window.sessionStorage.removeItem(STORAGE_KEY);
    }
  } catch {
    // Ignore storage access errors in restricted environments.
  }
  window.dispatchEvent(new Event(CHANGE_EVENT));
}

export function useSelectedEntryRole() {
  const [role, setRoleState] = useState<EntryRole | null>(() => getSelectedEntryRole());

  useEffect(() => {
    const sync = () => setRoleState(getSelectedEntryRole());
    window.addEventListener(CHANGE_EVENT, sync);
    window.addEventListener("storage", sync);
    return () => {
      window.removeEventListener(CHANGE_EVENT, sync);
      window.removeEventListener("storage", sync);
    };
  }, []);

  const setRole = useCallback((nextRole: EntryRole | null) => {
    setSelectedEntryRole(nextRole);
  }, []);

  return [role, setRole] as const;
}
