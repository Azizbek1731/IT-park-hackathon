import { NextResponse, type NextRequest } from "next/server";
import { DEFAULT_LANG, isLang, LANG_COOKIE } from "@/i18n/config";
import { SESSION_COOKIE } from "@/lib/auth/cookie";

/** Pages behind sign-in, with or without a language prefix (/panel, /ru/panel). */
const PROTECTED = /^\/(?:(?:uz|ru|en)\/)?(?:panel|bemor|yuz|tana|kartalar|hamroh|oila|vrachim|vrach|hisobot|admin)(?:\/|$)/;

/**
 * 1. A signed-out visitor of the app goes to /kirish first, and back to the page afterwards
 *    (?keyin=). This only checks that a session cookie exists; every page and API route
 *    verifies the session itself.
 * 2. /ru/panel or /en (a shared language link) opens in that language and remembers it in the
 *    cookie. URLs without a language (/panel) get theirs from the cookie in next.config.ts.
 */
export function proxy(request: NextRequest) {
  const { pathname, search } = request.nextUrl;
  const lang = pathname.split("/")[1];

  if (PROTECTED.test(pathname) && !request.cookies.has(SESSION_COOKIE)) {
    const url = request.nextUrl.clone();
    // Same host as the request, so Next sends a relative Location (right behind nginx too).
    url.pathname = isLang(lang) ? `/${lang}/kirish` : "/kirish";
    url.search = `?keyin=${encodeURIComponent(pathname.replace(/^\/(?:uz|ru|en)(?=\/|$)/, "") + search)}`;
    return NextResponse.redirect(url);
  }

  const response = NextResponse.next();
  const cookie = request.cookies.get(LANG_COOKIE)?.value;
  if (isLang(lang) && lang !== (isLang(cookie) ? cookie : DEFAULT_LANG)) {
    response.cookies.set(LANG_COOKIE, lang, { path: "/", maxAge: 60 * 60 * 24 * 365, sameSite: "lax" });
  }
  return response;
}

export const config = {
  matcher: [
    "/uz/:path*",
    "/ru/:path*",
    "/en/:path*",
    "/(panel|bemor|yuz|tana|kartalar|hamroh|oila|vrachim|vrach|hisobot|admin)/:path*",
  ],
};
