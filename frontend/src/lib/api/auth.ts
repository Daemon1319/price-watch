import { apiFetch } from "@/lib/api/client";
import type { AuthUser } from "@/lib/types";

export function register(email: string, password: string): Promise<AuthUser> {
  return apiFetch<AuthUser>("/api/v1/auth/register", {
    method: "POST",
    body: { email, password },
    skipAuthRedirect: true,
  });
}

export function login(email: string, password: string): Promise<AuthUser> {
  return apiFetch<AuthUser>("/api/v1/auth/login", {
    method: "POST",
    body: { email, password },
    skipAuthRedirect: true,
  });
}

export async function getCurrentUser(): Promise<AuthUser | null> {
  try {
    return await apiFetch<AuthUser>("/api/v1/auth/me", {
      skipAuthRedirect: true,
    });
  } catch {
    return null;
  }
}

export async function logout(): Promise<void> {
  try {
    await apiFetch<void>("/api/v1/auth/logout", {
      method: "POST",
      skipAuthRedirect: true,
    });
  } catch {
    // Ignore network errors on logout
  }
}
