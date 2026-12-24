import createMiddleware from "next-intl/middleware";
import { NextRequest } from "next/server";
import { routing } from "./i18n/routing";

/** Tells server components which page was asked for, so a login can return to it. */
export const PATH_HEADER = "x-kf-path";

const handleLanguage = createMiddleware(routing);

export default function proxy(request: NextRequest) {
  const headers = new Headers(request.headers);
  headers.set(PATH_HEADER, request.nextUrl.pathname + request.nextUrl.search);
  return handleLanguage(new NextRequest(request, { headers }));
}

export const config = {
  matcher: "/((?!api|_next|.*\\..*).*)",
};
