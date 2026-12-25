import { getTranslations } from "next-intl/server";
import { Link } from "@/i18n/navigation";
import { getCatalogue } from "@/lib/server";

/** For pages without the large footer, so help and the imprint are always one tap away. */
export async function LegalLinks() {
  const [t, { info }] = await Promise.all([getTranslations(), getCatalogue()]);
  return (
    <footer className="flex flex-wrap justify-center gap-x-5 bg-white shell pb-2 lg:mt-auto lg:border-t lg:border-line lg:py-2">
      <Link
        href="/contact"
        className="flex min-h-12 items-center font-semibold text-aubergine underline underline-offset-3"
      >
        {t("contact.ask")}
      </Link>
      {info.legal.map((kind) => (
        <Link
          key={kind}
          href={`/legal/${kind}`}
          className="flex min-h-12 min-w-12 items-center text-muted underline underline-offset-3"
        >
          {t(`legal.${kind}`)}
        </Link>
      ))}
    </footer>
  );
}
