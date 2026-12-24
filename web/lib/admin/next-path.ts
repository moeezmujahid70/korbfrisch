import type { Locale } from "@/lib/api";

/** Where to go after logging in. Only admin pages, so a link cannot send people elsewhere. */
export function nextPath(path: string | undefined, locale: Locale): string {
  const allowed =
    path && /^\/(de|en)\/admin(?:$|[/?])/.test(path) && !/\/admin\/login|\.\.|\\/.test(path);
  return allowed ? path : `/${locale}/admin`;
}
