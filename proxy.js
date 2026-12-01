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
  if (pathname === "/dashboard" || pathname.startsWith("/dashboard/"))
    return NextResponse.next();
  return localeMiddleware(request);
}
export const config = { matcher: ["/((?!api|_next|.*\\..*).*)"] };
