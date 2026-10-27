"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import "./dashboardLogin.scss";
export const DashboardSessionBar = ({ email }) => {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const router = useRouter();
  async function signOut() {
    setBusy(true);
    setError("");
    try {
      const response = await fetch("/api/admin/dashboard-session", {
        method: "DELETE",
      });
      if (!response.ok) throw new Error();
      router.refresh();
    } catch {
      setError("No se pudo cerrar la sesión. Intentá nuevamente.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="dashboard-session-bar">
      <span>{email}</span>
      <span>Reservas de Bookeo · MySQL</span>
      <button onClick={signOut} disabled={busy}>
        {busy ? "Cerrando…" : "Cerrar sesión del dashboard"}
      </button>
      {error && <span role="alert">{error}</span>}
    </div>
  );
};
