import createMiddleware from "next-intl/middleware";
import { NextResponse } from "next/server";
const localeMiddleware = createMiddleware({
  locales: ["es", "en"],
  defaultLocale: "es",
});
export default function proxy(request) {
  const pathname = request.nextUrl.pathname;
  if (pathname === "/dashboard" || pathname.startsWith("/dashboard/"))
    return NextResponse.next();
  return localeMiddleware(request);
}
export const config = { matcher: ["/((?!api|_next|.*\\..*).*)"] };
