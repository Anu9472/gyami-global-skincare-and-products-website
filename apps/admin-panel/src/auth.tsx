import {
  createContext,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import { api, sessions, type Session } from "./api";

export { DEMO_ADMIN_CREDENTIALS } from "./demoCredentials";
interface Auth {
  session: Session | null;
  login: (id: string, password: string) => Promise<void>;
  logout: () => Promise<void>;
  /** Drops the local session after the server has already revoked it. */
  clear: (notice: string) => void;
  /** Shown on the sign-in page after `clear`. */
  notice: string;
  updateEmail: (email: string) => void;
}
const Context = createContext<Auth | null>(null);
export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState(sessions.get());
  const [notice, setNotice] = useState("");
  useEffect(() => {
    const expire = () => setSession(null);
    window.addEventListener("admin:expired", expire);
    return () => window.removeEventListener("admin:expired", expire);
  }, []);
  const value = useMemo<Auth>(
    () => ({
      session,
      login: async (id, password) => {
        const next = await api.post<Session>("/auth/login", {
          emailOrMobile: id,
          password,
        });
        if (!next.user || next.user.role !== "ADMIN") {
          sessions.clear();
          throw new Error("Administrator access is required.");
        }
        sessions.set(next);
        setSession(next);
        setNotice("");
      },
      notice,
      clear: (message) => {
        sessions.clear();
        setSession(null);
        setNotice(message);
      },
      updateEmail: (email) => {
        // Read the stored session: its tokens may have been refreshed since.
        const current = sessions.get();
        if (!current) return;
        const next = { ...current, user: { ...current.user, email } };
        sessions.set(next);
        setSession(next);
      },
      logout: async () => {
        try {
          await api.post("/auth/logout");
        } finally {
          sessions.clear();
          setSession(null);
        }
      },
    }),
    [session, notice],
  );
  return <Context.Provider value={value}>{children}</Context.Provider>;
}
export function useAuth() {
  const value = useContext(Context);
  if (!value) throw new Error("AuthProvider missing");
  return value;
}
