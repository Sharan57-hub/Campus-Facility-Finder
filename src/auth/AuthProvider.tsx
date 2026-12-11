import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type PropsWithChildren,
} from "react";
import type { Session, User } from "@supabase/supabase-js";
import { requireSupabase, supabase } from "@/lib/supabase";
import type { InstitutionMember } from "@/types/database";

type AuthState = {
  session: Session | null;
  user: User | null;
  memberships: InstitutionMember[];
  loading: boolean;
  refreshMemberships: () => Promise<InstitutionMember[]>;
  signIn: (email: string, password: string) => Promise<InstitutionMember[]>;
  signUp: (
    email: string,
    password: string,
    displayName: string,
    role?: "student" | "campus_admin",
    campusId?: string | null,
  ) => Promise<{ userId: string | null; hasSession: boolean }>;
  signOut: () => Promise<void>;
  requestPasswordReset: (email: string) => Promise<void>;
};

const AuthContext = createContext<AuthState | null>(null);

export function AuthProvider({ children }: PropsWithChildren) {
  const [session, setSession] = useState<Session | null>(null);
  const [memberships, setMemberships] = useState<InstitutionMember[]>([]);
  const [loading, setLoading] = useState(Boolean(supabase));

  const refreshMemberships = useCallback(async (): Promise<InstitutionMember[]> => {
    const client = requireSupabase();
    const { data: authData } = await client.auth.getUser();
    if (!authData.user) {
      setMemberships([]);
      return [];
    }

    const metadataName =
      typeof authData.user.user_metadata?.display_name === "string"
        ? authData.user.user_metadata.display_name.trim()
        : "";
    if (metadataName) {
      const { data: profile } = await client
        .from("profiles")
        .select("display_name")
        .eq("id", authData.user.id)
        .maybeSingle();
      if (profile && !profile.display_name.trim()) {
        await client
          .from("profiles")
          .update({ display_name: metadataName.slice(0, 120) })
          .eq("id", authData.user.id);
      }
    }

    const { data, error } = await client
      .from("institution_members")
      .select("*")
      .eq("user_id", authData.user.id)
      .eq("status", "active");
    if (error) throw error;

    if (!data.length) {
      const requestedRole =
        typeof authData.user.user_metadata?.requested_role === "string"
          ? authData.user.user_metadata.requested_role
          : null;
      const requestedCampusId =
        typeof authData.user.user_metadata?.campus_id === "string" &&
        authData.user.user_metadata.campus_id.trim()
          ? authData.user.user_metadata.campus_id.trim()
          : null;

      const { error: provisionError } = await client.rpc("ensure_user_membership", {
        requested_role: requestedRole,
        target_campus_id: requestedCampusId,
      });

      if (!provisionError) {
        const { data: provisioned, error: retryError } = await client
          .from("institution_members")
          .select("*")
          .eq("user_id", authData.user.id)
          .eq("status", "active");
        if (retryError) throw retryError;
        setMemberships(provisioned);
        return provisioned;
      }
    }

    setMemberships(data);
    return data;
  }, []);

  useEffect(() => {
    if (!supabase) {
      setLoading(false);
      return;
    }

    let active = true;
    void supabase.auth.getSession().then(async ({ data, error }) => {
      if (error) {
        console.error("Could not restore the authentication session.", error);
      }
      if (!active) return;
      setSession(data.session);
      try {
        if (data.session) await refreshMemberships();
      } catch (membershipError) {
        console.error("Could not load institution memberships.", membershipError);
      } finally {
        if (active) setLoading(false);
      }
    });

    const { data: listener } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      setSession(nextSession);
      if (!nextSession) {
        setMemberships([]);
        setLoading(false);
        return;
      }
      setLoading(true);
      queueMicrotask(() => {
        void refreshMemberships()
          .catch((error: unknown) => {
            console.error("Could not refresh institution memberships.", error);
          })
          .finally(() => {
            if (active) setLoading(false);
          });
      });
    });

    return () => {
      active = false;
      listener.subscription.unsubscribe();
    };
  }, [refreshMemberships]);

  const signIn = useCallback(
    async (email: string, password: string): Promise<InstitutionMember[]> => {
      const { data, error } = await requireSupabase().auth.signInWithPassword({ email, password });
      if (error) throw error;
      if (data.session) {
        setSession(data.session);
        return refreshMemberships();
      }
      return [];
    },
    [refreshMemberships],
  );

  const signUp = useCallback(
    async (
      email: string,
      password: string,
      displayName: string,
      role: "student" | "campus_admin" = "student",
      campusId: string | null = null,
    ) => {
      const { data, error } = await requireSupabase().auth.signUp({
        email,
        password,
        options: {
          data: {
            display_name: displayName,
            requested_role: role,
            campus_id: campusId,
          },
        },
      });
      if (error) throw error;
      if (data.session) {
        setSession(data.session);
        await refreshMemberships();
      }
      return { userId: data.user?.id ?? null, hasSession: Boolean(data.session) };
    },
    [refreshMemberships],
  );

  const signOut = useCallback(async () => {
    const { error } = await requireSupabase().auth.signOut();
    if (error) throw error;
  }, []);

  const requestPasswordReset = useCallback(async (email: string) => {
    const { error } = await requireSupabase().auth.resetPasswordForEmail(email, {
      redirectTo: `${window.location.origin}/reset-password`,
    });
    if (error) throw error;
  }, []);

  const value = useMemo<AuthState>(
    () => ({
      session,
      user: session?.user ?? null,
      memberships,
      loading,
      refreshMemberships,
      signIn,
      signUp,
      signOut,
      requestPasswordReset,
    }),
    [
      session,
      memberships,
      loading,
      refreshMemberships,
      signIn,
      signUp,
      signOut,
      requestPasswordReset,
    ],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) throw new Error("useAuth must be used within AuthProvider.");
  return context;
}
