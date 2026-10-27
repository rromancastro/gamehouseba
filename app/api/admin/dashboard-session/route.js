import { NextResponse } from "next/server";
import { getAdminAuth } from "@/app/lib/firebaseAdmin";
import { canAccessDashboard } from "@/app/lib/dashboardAccess";
import {
  DASHBOARD_SESSION_COOKIE,
  DASHBOARD_SESSION_SECONDS,
} from "@/app/lib/dashboardSession";
export const runtime = "nodejs";
const options = {
  httpOnly: true,
  secure: process.env.NODE_ENV === "production",
  sameSite: "strict",
  path: "/",
  maxAge: DASHBOARD_SESSION_SECONDS,
};
function sameOrigin(req) {
  return req.headers.get("origin") === new URL(req.url).origin;
}
export async function POST(req) {
  if (!sameOrigin(req))
    return NextResponse.json(
      { error: "Origen no permitido." },
      { status: 403 },
    );
  const token = (req.headers.get("authorization") || "").replace(
    /^Bearer /,
    "",
  );
  if (!token || token.length > 16000)
    return NextResponse.json(
      { error: "Iniciá sesión para continuar." },
      { status: 401 },
    );
  try {
    const auth = getAdminAuth();
    const user = await auth.verifyIdToken(token, true);
    if (!canAccessDashboard(user.email))
      return NextResponse.json(
        { error: "Tu cuenta no tiene acceso al dashboard." },
        { status: 403 },
      );
    if (!user.auth_time || Date.now() / 1000 - user.auth_time > 300)
      return NextResponse.json(
        { error: "Volvé a ingresar tu contraseña para abrir el dashboard." },
        { status: 401 },
      );
    const session = await auth.createSessionCookie(token, {
      expiresIn: DASHBOARD_SESSION_SECONDS * 1000,
    });
    const response = NextResponse.json({ authenticated: true });
    response.headers.set("Cache-Control", "no-store");
    response.cookies.set(DASHBOARD_SESSION_COOKIE, session, options);
    return response;
  } catch {
    return NextResponse.json(
      { error: "No se pudo validar la sesión. Volvé a iniciar sesión." },
      { status: 401 },
    );
  }
}
export async function DELETE(req) {
  if (!sameOrigin(req))
    return NextResponse.json(
      { error: "Origen no permitido." },
      { status: 403 },
    );
  const response = NextResponse.json({ authenticated: false });
  response.cookies.set(DASHBOARD_SESSION_COOKIE, "", { ...options, maxAge: 0 });
  return response;
}
