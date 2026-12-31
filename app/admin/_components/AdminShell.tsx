"use client";

import { useState } from "react";
import type { ReactNode } from "react";
import Image from "next/image";
import { AdminSidebar } from "./AdminSidebar";
import { useAdminSession, type AdminAppUser } from "../_lib/admin-session";
import { AdminIcon } from "./AdminIcon";
import { Btn, control, ErrorNote, Label } from "./ui";

type ApiOk<T> = { success: true; message: string; data: T };
type ApiErr = { success: false; message: string };

async function parseJson<T>(res: Response): Promise<T> {
  return (await res.json()) as T;
}

export function AdminShell({ children }: { children: ReactNode }) {
  const { accessToken, me, hydrated, setSession, logout } = useAdminSession();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isSidebarOpen, setIsSidebarOpen] = useState(false);

  const login = async () => {
    setError(null);
    setLoading(true);
    try {
      const res = await fetch("/api/auth/login/password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: email.trim(), password }),
      });
      const payload = await parseJson<
        | ApiOk<{ user: AdminAppUser; accessToken: string; refreshToken: string } | { requiresOtp: boolean; email: string }>
        | ApiErr
      >(res);
      if (!res.ok || !("success" in payload) || !payload.success) {
        throw new Error("message" in payload ? payload.message : "Login failed");
      }
      const data = payload.data;
      if ("requiresOtp" in data && data.requiresOtp) {
        throw new Error("This account signs in with an emailed code, so it cannot be used here. Use an administrator account.");
      }
      if (!("accessToken" in data)) {
        throw new Error("Unexpected login response");
      }
      setSession(data.accessToken, data.user);
      if (data.user.role !== "SYSTEM_ADMIN") {
        setError("You are signed in, but this account is not an administrator, so nothing here will load.");
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : "Login failed");
    } finally {
      setLoading(false);
    }
  };

  if (!hydrated) {
    return <div className="flex min-h-screen items-center justify-center text-base text-muted">Loading…</div>;
  }

  if (!accessToken) {
    return (
      <div className="flex min-h-screen flex-col lg:flex-row">
        <div className="flex items-end bg-ink p-6 lg:w-2/5 lg:p-12">
          <Image src="/lockup.png" alt="CrimeBook" width={180} height={179} className="w-24 brightness-0 invert lg:w-44" priority />
        </div>
        <form
          className="flex w-full max-w-md flex-col gap-5 px-6 py-10 lg:justify-center lg:px-12"
          onSubmit={(e) => {
            e.preventDefault();
            void login();
          }}
        >
          <div>
            <h1 className="font-bold tracking-tight text-4xl">Sign in</h1>
            <p className="mt-1 text-base text-muted">For CrimeBook administrators.</p>
          </div>
          <Label text="Email">
            <input type="email" className={control} value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" />
          </Label>
          <Label text="Password">
            <input
              type="password"
              className={control}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              autoComplete="current-password"
            />
          </Label>
          <Btn type="submit" className="min-h-14 justify-between! text-lg" disabled={loading}>
            {loading ? "Signing in…" : "Sign in"}
            <span aria-hidden="true">→</span>
          </Btn>
          <ErrorNote>{error}</ErrorNote>
        </form>
      </div>
    );
  }

  return (
    <div className="flex min-h-screen bg-white">
      <AdminSidebar isOpen={isSidebarOpen} onClose={() => setIsSidebarOpen(false)} email={me?.email} onLogout={logout} />

      {isSidebarOpen && (
        <div className="fixed inset-0 z-40 bg-[#04182f]/60 lg:hidden" onClick={() => setIsSidebarOpen(false)} />
      )}

      <div className="flex min-h-screen min-w-0 flex-1 flex-col">
        <header className="flex shrink-0 items-center justify-between bg-ink px-4 py-2 text-white lg:hidden">
          <Image src="/wordmark.png" alt="CrimeBook" width={98} height={42} className="brightness-0 invert" />
          <button
            type="button"
            aria-label="Open menu"
            className="flex h-11 w-11 items-center justify-center"
            onClick={() => setIsSidebarOpen(true)}
          >
            <AdminIcon name="menu" className="h-7 w-7" />
          </button>
        </header>

        <main className="min-w-0 flex-1 px-4 py-6 lg:px-10 lg:py-9">
          <ErrorNote>{error}</ErrorNote>
          {children}
        </main>
      </div>
    </div>
  );
}
