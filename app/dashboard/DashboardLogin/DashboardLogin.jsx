"use client";
import Link from "next/link";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { loginWithEmail } from "@/app/lib/auth";
import "./dashboardLogin.scss";
import DashboardLoading from "../loading";
import { DashboardSessionBar } from "./DashboardSessionBar";
export const DashboardLogin = () => {
  const router = useRouter();
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [authenticatedEmail, setAuthenticatedEmail] = useState(null);
  async function submit(event) {
    event.preventDefault();
    setBusy(true);
    setError("");
    const form = new FormData(event.currentTarget);
    try {
      const user = await loginWithEmail(
        String(form.get("email")).trim(),
        String(form.get("password")),
      );
      const response = await fetch("/api/admin/dashboard-session", {
        method: "POST",
        headers: {
          Authorization: "Bearer " + (await user.getIdToken()),
          "Content-Type": "application/json",
        },
      });
      const result = await response.json();
      if (!response.ok)
        throw new Error(result.error || "No se pudo abrir el dashboard.");
      setAuthenticatedEmail(user.email);
      router.refresh();
    } catch (failure) {
      setError(
        failure.code
          ? "No se pudo iniciar sesión. Revisá tus credenciales e intentá nuevamente."
          : failure.message,
      );
    } finally {
      setBusy(false);
    }
  }
  if (authenticatedEmail) return (
    <>
      <DashboardSessionBar email={authenticatedEmail} />
      <DashboardLoading />
    </>
  );
  return (
    <main className="dashboard-login">
      <form onSubmit={submit}>
        <p className="eyebrow">GAME HOUSE</p>
        <h1>Dashboard de reservas</h1>
        <p>Ingresá con tu cuenta autorizada de administración.</p>
        <label>
          Correo electrónico
          <input
            type="email"
            name="email"
            autoComplete="username"
            required
            disabled={busy}
          />
        </label>
        <label>
          Contraseña
          <input
            type="password"
            name="password"
            autoComplete="current-password"
            required
            disabled={busy}
          />
        </label>
        {error && (
          <p role="alert" className="login-error">
            {error}
          </p>
        )}
        <button disabled={busy}>{busy ? "Ingresando…" : "Ingresar"}</button>
        <Link href="/es" prefetch={false}>
          Volver a Game House
        </Link>
      </form>
    </main>
  );
};
