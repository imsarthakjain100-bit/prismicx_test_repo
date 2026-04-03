import { createContext, useContext, useEffect, useState, ReactNode } from "react";
import { auth } from "@/lib/firebase";
import { onAuthStateChanged, signInWithEmailAndPassword, signOut, getIdTokenResult, updateProfile as fbUpdateProfile, updateEmail as fbUpdateEmail, updatePassword as fbUpdatePassword, EmailAuthProvider, reauthenticateWithCredential } from "firebase/auth";

const AUTH_TIMEOUT_MS = 15000;

const withTimeout = async <T,>(promise: Promise<T>, timeoutMs: number, message: string): Promise<T> => {
  let timeoutId: ReturnType<typeof setTimeout> | undefined;
  const timeoutPromise = new Promise<never>((_, reject) => {
    timeoutId = setTimeout(() => reject(new Error(message)), timeoutMs);
  });

  try {
    return await Promise.race([promise, timeoutPromise]);
  } finally {
    if (timeoutId) clearTimeout(timeoutId);
  }
};

const isRecord = (value: unknown): value is Record<string, unknown> => {
  return typeof value === "object" && value !== null;
};

interface User {
  id: string;
  email: string;
  name: string;
  role: "owner" | "admin" | "manager" | "agent";
  organizationId: string;
  emailVerified: boolean;
  phoneNumber?: string;
}

interface AuthContextType {
  user: User | null;
  isAuthenticated: boolean;
  isAuthInitializing: boolean;
  login: (email: string, password: string) => Promise<boolean>;
  logout: () => void;
  updateUserProfile: (data: { name?: string; email?: string }) => Promise<boolean>;
  changePassword: (currentPassword: string, newPassword: string) => Promise<boolean>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export const AuthProvider = ({ children }: { children: ReactNode }) => {
  const [user, setUser] = useState<User | null>(null);
  const [isAuthInitializing, setIsAuthInitializing] = useState(true);

  // Subscribe to Firebase auth state
  useEffect(() => {
    if (!auth) {
      setUser(null);
      setIsAuthInitializing(false);
      return;
    }
    const unsub = onAuthStateChanged(auth, async (fbUser) => {
      if (!fbUser) {
        setUser(null);
        setIsAuthInitializing(false);
        return;
      }
      const token = await withTimeout(
        getIdTokenResult(fbUser, false),
        AUTH_TIMEOUT_MS,
        "Timed out while reading auth token"
      );
      const claims = isRecord(token.claims) ? token.claims : {};
      const roleRaw = claims.role;
      const role = roleRaw === "owner" || roleRaw === "admin" || roleRaw === "manager" || roleRaw === "agent" ? roleRaw : undefined;
      const orgRaw = claims.organization_id;
      const organizationId = typeof orgRaw === "string" ? orgRaw : "";
      const mapped: User = {
        id: fbUser.uid,
        email: fbUser.email || "",
        name: fbUser.displayName || (fbUser.email ? fbUser.email.split("@")[0] : "User"),
        role: role || "admin",
        organizationId,
        emailVerified: fbUser.emailVerified,
        phoneNumber: fbUser.phoneNumber || undefined,
      };
      setUser(mapped);
      setIsAuthInitializing(false);
    });
    return () => unsub();
  }, []);

  const login = async (email: string, password: string): Promise<boolean> => {
    try {
      if (!auth) return false;
      const cred = await withTimeout(
        signInWithEmailAndPassword(auth, email, password),
        AUTH_TIMEOUT_MS,
        "Timed out while signing in"
      );
      const token = await withTimeout(
        getIdTokenResult(cred.user, false),
        AUTH_TIMEOUT_MS,
        "Timed out while loading auth claims"
      );
      const claims = isRecord(token.claims) ? token.claims : {};
      const roleRaw = claims.role;
      const role = roleRaw === "owner" || roleRaw === "admin" || roleRaw === "manager" || roleRaw === "agent" ? roleRaw : undefined;
      const orgRaw = claims.organization_id;
      const organizationId = typeof orgRaw === "string" ? orgRaw : "";
      const mapped: User = {
        id: cred.user.uid,
        email: cred.user.email || email,
        name: cred.user.displayName || email.split("@")[0],
        role: role || "admin",
        organizationId,
        emailVerified: cred.user.emailVerified,
        phoneNumber: cred.user.phoneNumber || undefined,
      };
      setUser(mapped);
      return true;
    } catch {
      return false;
    }
  };

  const logout = () => {
    setUser(null);
    if (!auth) return;
    signOut(auth).catch(() => {});
  };

  const updateUserProfile = async (data: { name?: string; email?: string }): Promise<boolean> => {
    try {
      const fbUser = auth?.currentUser;
      if (!fbUser) return false;
      if (data.name !== undefined) {
        await fbUpdateProfile(fbUser, { displayName: data.name });
      }
      if (data.email !== undefined && data.email !== fbUser.email) {
        await fbUpdateEmail(fbUser, data.email);
      }
      // Update local state immediately
      setUser((prev) => prev ? {
        ...prev,
        ...(data.name !== undefined ? { name: data.name } : {}),
        ...(data.email !== undefined ? { email: data.email } : {}),
      } : null);
      return true;
    } catch {
      return false;
    }
  };

  const changePassword = async (currentPassword: string, newPassword: string): Promise<boolean> => {
    try {
      const fbUser = auth?.currentUser;
      if (!fbUser || !fbUser.email) return false;
      const credential = EmailAuthProvider.credential(fbUser.email, currentPassword);
      await reauthenticateWithCredential(fbUser, credential);
      await fbUpdatePassword(fbUser, newPassword);
      return true;
    } catch {
      return false;
    }
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        isAuthenticated: !!user,
        isAuthInitializing,
        login,
        logout,
        updateUserProfile,
        changePassword,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error("useAuth must be used within AuthProvider");
  }
  return context;
};
