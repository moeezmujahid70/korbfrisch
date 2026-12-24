import "server-only";
import { getLocale } from "next-intl/server";
import { cookies, headers } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { PATH_HEADER } from "@/proxy";

const COOKIE = "kf_admin";

/** Reads from the admin API for a page. Sends people without a login to the login page. */
export async function adminGet<T>(path: string): Promise<T> {
  const token = (await cookies()).get(COOKIE)?.value;
  const base = process.env.API_URL ?? "http://127.0.0.1:8000";
  const response = await fetch(`${base}/api/admin${path}`, {
    cache: "no-store",
    headers: token ? { Cookie: `${COOKIE}=${token}` } : {},
    signal: AbortSignal.timeout(8000),
  });
  if (response.status === 401) {
    const here = (await headers()).get(PATH_HEADER) ?? "";
    redirect(`/${await getLocale()}/admin/login?next=${encodeURIComponent(here)}`);
  }
  if (response.status === 404) notFound();
  if (!response.ok) throw new Error(`Admin request failed: ${response.status}`);
  return (response.status === 204 ? undefined : await response.json()) as T;
}
