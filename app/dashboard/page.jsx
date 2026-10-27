import { Dashboard } from "./sections";
import { DashboardLogin } from "./DashboardLogin/DashboardLogin";
import { DashboardSessionBar } from "./DashboardLogin/DashboardSessionBar";
import { getDashboardUser } from "@/app/lib/dashboardSession";
import "./dashboardBase.scss";
import { loadDashboardReport } from "@/app/lib/dashboard/loadReport";
export const metadata = {
  title: "Game House · Dashboard de reservas",
  robots: { index: false, follow: false },
};
export const dynamic = "force-dynamic";
export default async function DashboardPage({ searchParams }) {
  const user = await getDashboardUser();
  let report = null;
  let loadError = false;
  if (user) {
    try {
      report = await loadDashboardReport(await searchParams);
    } catch {
      loadError = true;
    }
  }
  return (
    <div className="dashboard-app">
      {user ? (
        <>
          <DashboardSessionBar email={user.email} />
          {loadError ? (
            <main className="dashboard">
              <h1>Dashboard de reservas</h1>
              <p role="alert">
                No se pudieron cargar las reservas de MySQL. Verificá la
                conexión al VPS y recargá la página.
              </p>
            </main>
          ) : (
            <Dashboard report={report} />
          )}
        </>
      ) : (
        <DashboardLogin />
      )}
    </div>
  );
}
