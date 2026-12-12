import createMiddleware from "next-intl/middleware";
import { NextResponse } from "next/server";
import { getBookingDepositReturn } from "./app/lib/bookingDepositReturn.mjs";
const localeMiddleware = createMiddleware({
  locales: ["es", "en"],
  defaultLocale: "es",
});
export default function proxy(request) {
  const depositReturn = getBookingDepositReturn(request.nextUrl);
  if (depositReturn) {
    const response = NextResponse.redirect(depositReturn.destination, 303);
    response.headers.set('Cache-Control', 'no-store');
    response.headers.set('Referrer-Policy', 'no-referrer');
    response.headers.set('X-Robots-Tag', 'noindex, nofollow');
    if (depositReturn.cookie) response.cookies.set(depositReturn.cookie);
    return response;
  }
  const pathname = request.nextUrl.pathname;
  const host = request.headers.get("host")?.toLowerCase().replace(/:\d+$/, "");
  if (host === "gamehouseba.com" && (request.method === "GET" || request.method === "HEAD")) {
    const destination = new URL("https://www.gamehouseba.com");
    destination.pathname = pathname;
    destination.search = request.nextUrl.search;
    return NextResponse.redirect(destination, 301);
  }
  if (/^\/(?:api|_next)(?:\/|$)/.test(pathname) || pathname.includes("."))
    return NextResponse.next();
  if (pathname === "/dashboard" || pathname.startsWith("/dashboard/"))
    return NextResponse.next();
  return localeMiddleware(request);
}
export const config = {
  matcher: [
    "/((?!api|_next|.*\\..*).*)",
    { source: "/:path*", has: [{ type: "host", value: "gamehouseba.com" }] },
  ],
};
