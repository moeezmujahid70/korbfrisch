import { CircleCheck, CircleDashed } from "lucide-react";
import type { Metadata } from "next";
import { getLocale, getTranslations } from "next-intl/server";
import type { ReactNode } from "react";
import { LaunchChecks } from "@/components/admin/launch-checks";
import { OpenShop } from "@/components/admin/open-shop";
import { BackHeader } from "@/components/back-header";
import { Link } from "@/i18n/navigation";
import { adminGet } from "@/lib/admin/server";
import type { Launch } from "@/lib/admin/types";
import { LEGAL_KINDS } from "@/lib/api";
import { formatDeadline } from "@/lib/format";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations("admin.launch"))("title") };
}

const LINK =
  "inline-flex min-h-12 items-center py-1.5 font-semibold text-aubergine underline underline-offset-3";

export default async function LaunchPage() {
  const [launch, t, legal, locale] = await Promise.all([
    adminGet<Launch>("/launch"),
    getTranslations("admin.launch"),
    getTranslations("legal"),
    getLocale(),
  ]);
  const { points, checks } = launch;
  const all = [...Object.values(points), ...Object.values(checks)];
  const missing = all.filter((done) => !done).length;

  const point = (key: keyof Launch["points"], children?: ReactNode) => (
    <li key={key} className="flex gap-3 border-b border-line py-3 last:border-0">
      {points[key] ? (
        <CircleCheck role="img" aria-label={t("done")} className="shrink-0 text-aubergine" />
      ) : (
        <CircleDashed role="img" aria-label={t("open")} className="shrink-0 text-muted" />
      )}
      <div className="min-w-0 flex-1">
        <h3 className="font-bold">{t(`point.${key}`)}</h3>
        {children}
      </div>
    </li>
  );
  const fix = (key: keyof Launch["points"], href: string) =>
    point(
      key,
      !points[key] && (
        <Link href={href} className={LINK}>
          {t(`fix.${key as "contact" | "halal" | "delivery_days" | "demo_orders"}`)}
        </Link>
      ),
    );

  return (
    <div className="contents lg:[--shell-width:72rem]">
      <BackHeader title={t("title")} href="/admin" heading />
      <main className="flex flex-col gap-4 shell pt-4 pb-6 lg:grid lg:grid-cols-2 lg:items-start lg:gap-6">
        <div className="rounded-card bg-aubergine p-4 text-white lg:col-span-2">
          <h2 className="text-[21px] font-extrabold">{t(launch.open ? "isOpen" : "isDemo")}</h2>
          <p>
            {launch.opened_at
              ? t("openSince", { date: formatDeadline(launch.opened_at, locale) })
              : t("demoText")}
          </p>
          {missing > 0 && <p className="mt-2 font-bold">{t("missing", { count: missing })}</p>}
        </div>

        <section aria-labelledby="points" className="rounded-card border border-line bg-white p-4">
          <h2 id="points" className="text-[19px] font-extrabold">
            {t("points")}
          </h2>
          <ul>
            {point(
              "legal",
              <ul>
                {LEGAL_KINDS.map((kind) => (
                  <li key={kind}>
                    <Link href={`/admin/legal/${kind}`} className={LINK}>
                      {legal(kind)}: {t(launch.legal[kind] ? "published" : "notPublished")}
                    </Link>
                  </li>
                ))}
              </ul>,
            )}
            {point(
              "products",
              <ul>
                {launch.products.map((product) => (
                  <li key={product.id}>
                    <Link href={`/admin/products/${product.id}`} className={LINK}>
                      {t("gaps", {
                        product: product[`name_${locale}`],
                        details: product.missing.map((name) => t(`detail.${name}`)).join(", "),
                      })}
                    </Link>
                  </li>
                ))}
              </ul>,
            )}
            {fix("contact", "/admin/info")}
            {fix("halal", "/admin/info")}
            {point("alerts", !points.alerts && <p className="text-muted">{t("fix.alerts")}</p>)}
            {fix("delivery_days", "/admin/delivery")}
            {fix("demo_orders", "/admin/orders")}
          </ul>
        </section>

        <div className="flex flex-col gap-4">
          <LaunchChecks checks={checks} />
          <OpenShop open={launch.open} ready={missing === 0} />
        </div>
      </main>
    </div>
  );
}
