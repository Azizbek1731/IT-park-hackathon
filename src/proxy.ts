import { NextResponse, type NextRequest } from "next/server";
import { DEFAULT_LANG, isLang, LANG_COOKIE } from "@/i18n/config";

/**
 * /ru/panel or /en (a shared language link) opens in that language and remembers it in the cookie.
 * URLs without a language (/panel) get theirs from the cookie in next.config.ts (rewrites).
 */
export function proxy(request: NextRequest) {
  const response = NextResponse.next();
  const lang = request.nextUrl.pathname.split("/")[1];
  const cookie = request.cookies.get(LANG_COOKIE)?.value;
  if (isLang(lang) && lang !== (isLang(cookie) ? cookie : DEFAULT_LANG)) {
    response.cookies.set(LANG_COOKIE, lang, { path: "/", maxAge: 60 * 60 * 24 * 365, sameSite: "lax" });
  }
  return response;
}

export const config = {
  matcher: ["/uz/:path*", "/ru/:path*", "/en/:path*"],
};
