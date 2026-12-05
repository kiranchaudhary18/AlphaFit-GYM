"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { usePathname } from "next/navigation";
import { ApiError, api } from "@/services/api";

export type AuthUser = {
  id: string;
  fullName: string;
  email: string;
  phone: string;
  role: "user" | "admin";
  profileImage: string;
  isBlocked: boolean;
  isEmailVerified: boolean;
};

type Credentials = {
  identifier: string;
  password: string;
  role: AuthUser["role"];
};

type RegistrationDetails = {
  fullName: string;
  email: string;
  phone: string;
  password: string;
};

type AuthContextValue = {
  user: AuthUser | null;
  isAuthenticated: boolean;
  isLoading: boolean;
  isLogoutRedirecting: boolean;
  sessionError: string | null;
  login: (credentials: Credentials) => Promise<AuthUser>;
  register: (details: RegistrationDetails) => Promise<AuthUser>;
  logout: (onLogoutComplete?: () => void) => Promise<void>;
  refreshUser: () => Promise<AuthUser | null>;
};

type ProfileResponse = { user: AuthUser };
type AuthResponse = { user: AuthUser };

const AuthContext = createContext<AuthContextValue | null>(null);

function isUnauthorized(error: unknown): error is ApiError {
  return error instanceof ApiError && error.statusCode === 401;
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const [user, setUser] = useState<AuthUser | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isLogoutRedirecting, setIsLogoutRedirecting] = useState(false);
  const [sessionError, setSessionError] = useState<string | null>(null);
  const profileRequest = useRef<Promise<AuthUser | null> | null>(null);
  const profileVersion = useRef(0);
  const initialized = useRef(false);

  useEffect(() => {
    if (
      !isLogoutRedirecting ||
      pathname.startsWith("/dashboard") ||
      pathname.startsWith("/admin")
    ) {
      return;
    }
    const timeout = window.setTimeout(
      () => setIsLogoutRedirecting(false),
      0,
    );
    return () => window.clearTimeout(timeout);
  }, [isLogoutRedirecting, pathname]);

  const refreshUser = useCallback(async (force = false) => {
    if (force) {
      profileVersion.current += 1;
      profileRequest.current = null;
    } else if (profileRequest.current) {
      return profileRequest.current;
    }

    const requestVersion = ++profileVersion.current;
    const request = api
      .get<ProfileResponse>("/auth/me")
      .then(({ data }) => {
        if (requestVersion === profileVersion.current) {
          setUser(data.user);
          setSessionError(null);
        }
        return data.user;
      })
      .catch((error: unknown) => {
        if (isUnauthorized(error)) {
          if (requestVersion === profileVersion.current) {
            setUser(null);
            setSessionError(null);
          }
          return null;
        }
        throw error;
      })
      .finally(() => {
        if (profileRequest.current === request) {
          profileRequest.current = null;
        }
        if (requestVersion === profileVersion.current) {
          setIsLoading(false);
        }
      });

    profileRequest.current = request;
    return request;
  }, []);

  useEffect(() => {
    if (initialized.current) return;
    initialized.current = true;
    void refreshUser().catch(() => {
      setSessionError("Your session could not be checked. Please try again.");
    });
  }, [refreshUser]);

  const login = useCallback(
    async ({ identifier, password, role }: Credentials) => {
      const endpoint =
        role === "admin" ? "/auth/admin/login" : "/auth/login";
      await api.post<AuthResponse>(endpoint, { identifier, password });
      const authenticatedUser = await refreshUser(true);
      if (!authenticatedUser) {
        throw new Error("Sign-in completed, but the session could not be verified.");
      }
      return authenticatedUser;
    },
    [refreshUser],
  );

  const register = useCallback(
    async ({ fullName, email, phone, password }: RegistrationDetails) => {
      await api.post<AuthResponse>("/auth/register", {
        fullName,
        email,
        phone,
        password,
      });
      const authenticatedUser = await refreshUser(true);
      if (!authenticatedUser) {
        throw new Error(
          "Registration completed, but the new session could not be verified.",
        );
      }
      return authenticatedUser;
    },
    [refreshUser],
  );

  const logout = useCallback(async (onLogoutComplete?: () => void) => {
    if (!user) {
      setUser(null);
      onLogoutComplete?.();
      return;
    }
    if (onLogoutComplete) setIsLogoutRedirecting(true);
    const endpoint =
      user.role === "admin" ? "/auth/admin/logout" : "/auth/logout";
    profileVersion.current += 1;
    profileRequest.current = null;
    try {
      await api.post(endpoint);
      setUser(null);
      setSessionError(null);
      onLogoutComplete?.();
    } catch (error) {
      if (isUnauthorized(error)) {
        setUser(null);
        setSessionError(null);
        onLogoutComplete?.();
        return;
      }
      if (onLogoutComplete) setIsLogoutRedirecting(false);
      throw error;
    }
  }, [user]);

  return (
    <AuthContext.Provider
      value={{
        user,
        isAuthenticated: user !== null,
        isLoading,
        isLogoutRedirecting,
        sessionError,
        login,
        register,
        logout,
        refreshUser,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error("useAuth must be used within an AuthProvider.");
  }
  return context;
}
