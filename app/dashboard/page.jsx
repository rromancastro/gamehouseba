import { Dashboard } from "./sections";
import { DashboardLogin } from "./DashboardLogin/DashboardLogin";
import { DashboardSessionBar } from "./DashboardLogin/DashboardSessionBar";
import { getDashboardUser } from "@/app/lib/dashboardSession";
import "./dashboardBase.scss";
import { loadDashboardReport } from "@/app/lib/dashboard/loadReport";
import { canViewDashboardBilling, dashboardReportForUser } from "@/app/lib/dashboardAccess";
import { Suspense } from "react";
import DashboardLoading from "./loading";
export const metadata = {
  title: "Game House · Dashboard de reservas",
  robots: { index: false, follow: false },
};
export const dynamic = "force-dynamic";
async function DashboardReport({ searchParams, user }) {
  let report = null;
  let loadError = false;
  try {
    report = dashboardReportForUser(await loadDashboardReport(await searchParams), user.email);
  } catch {
    loadError = true;
  }
  return loadError ? (
    <main className="dashboard">
      <h1>Dashboard de reservas</h1>
      <p role="alert">
        No se pudieron cargar las reservas de MySQL. Verificá la
        conexión al VPS y recargá la página.
      </p>
    </main>
  ) : <Dashboard report={report} canViewBilling={canViewDashboardBilling(user.email)} />;
}

export default async function DashboardPage({ searchParams }) {
  const user = await getDashboardUser();
  return (
    <div className="dashboard-app">
      {user ? (
        <>
          <DashboardSessionBar email={user.email} />
          <Suspense fallback={<DashboardLoading />}>
            <DashboardReport searchParams={searchParams} user={user} />
          </Suspense>
        </>
      ) : (
        <DashboardLogin />
      )}
    </div>
  );
}
