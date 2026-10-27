import "server-only";
import { cookies } from "next/headers";
import { getAdminAuth } from "./firebaseAdmin";
import { canAccessDashboard } from "./dashboardAccess";
export const DASHBOARD_SESSION_COOKIE = "gamehouse-dashboard-session";
export const DASHBOARD_SESSION_SECONDS = 8 * 60 * 60;
export async function getDashboardUser() {
  const session = (await cookies()).get(DASHBOARD_SESSION_COOKIE)?.value;
  if (!session) return null;
  try {
    const user = await getAdminAuth().verifySessionCookie(session, true);
    return canAccessDashboard(user.email) ? { email: user.email } : null;
  } catch {
    return null;
  }
}
