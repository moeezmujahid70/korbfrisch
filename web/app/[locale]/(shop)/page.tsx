import { useLocale, useTranslations } from "next-intl";
import { AddControl } from "@/components/add-control";
import { CategoryGrid } from "@/components/category-grid";
import { DeliveryBanner } from "@/components/delivery-banner";
import { Footer } from "@/components/footer";
import { Header } from "@/components/header";
import { OrderAgain } from "@/components/order-again";
import { ProductCard } from "@/components/product-card";
import { Steps } from "@/components/steps";
import { StickyBar } from "@/components/sticky-bar";
import { Link } from "@/i18n/navigation";
import type { Catalogue } from "@/lib/api";
import { formatMoney, itemName } from "@/lib/format";
import { categoriesOf, defaultOption } from "@/lib/products";
import { getCatalogue } from "@/lib/server";

export default async function HomePage() {
  return <Home catalogue={await getCatalogue()} />;
}

function Home({ catalogue }: { catalogue: Catalogue }) {
  const t = useTranslations();
  const locale = useLocale();
  const { products, delivery_days, settings } = catalogue;
  const whatsapp = settings.whatsapp_number !== "";
  return (
    <>
      <Header />
      <DeliveryBanner day={delivery_days[0]} />
      <main className="flex flex-col gap-4 px-4 pt-5 pb-8">
        <h1 className="text-[32px] leading-[1.1] font-extrabold tracking-tight text-aubergine">
          {t("home.title")}
        </h1>
        <p>{t(whatsapp ? "home.intro" : "home.introNoWhatsapp")}</p>
        <Steps
          steps={[
            {
              title: t("steps.order"),
              text: t(whatsapp ? "steps.orderText" : "steps.orderTextNoWhatsapp"),
            },
            { title: t("steps.butcher"), text: t("steps.butcherText") },
            { title: t("steps.delivery"), text: t("steps.deliveryText") },
          ]}
        />
        <p className="text-center text-muted">
          {t("home.minimum", {
            amount: formatMoney(settings.min_order_cents, locale),
            fee: formatMoney(settings.delivery_fee_cents, locale),
          })}
        </p>
        <OrderAgain />
        <CategoryGrid categories={categoriesOf(products)} />
        <h2 className="mt-2 text-[21px] font-extrabold">{t("home.popular")}</h2>
        <ul className="flex flex-col gap-3">
          {products.slice(0, 4).map((product) => (
            <li key={product.id}>
              <ProductCard
                product={product}
                action={
                  <AddControl
                    optionId={defaultOption(product).id}
                    name={itemName(product, defaultOption(product), locale)}
                  />
                }
              />
            </li>
          ))}
        </ul>
        <h2 className="mt-2 text-[21px] font-extrabold">{t("home.good")}</h2>
        <dl className="rounded-card border border-line bg-white px-4">
          <div className="border-b border-line py-3">
            <dt className="text-[17px] font-bold">{t("home.oneOrderTitle")}</dt>
            <dd className="text-muted">{t("home.oneOrderText")}</dd>
          </div>
          <div className="border-b border-line py-3">
            <dt className="text-[17px] font-bold">{t("home.chilledTitle")}</dt>
            <dd className="text-muted">{t("home.chilledText")}</dd>
          </div>
          <div className="py-3">
            <dt className="text-[17px] font-bold">{t("home.deadlineTitle")}</dt>
            <dd className="text-muted">{t("home.deadlineText")}</dd>
          </div>
        </dl>
      </main>
      <Footer />
      <StickyBar>
        <Link href="/shop" className="btn bg-aubergine text-white">
          {t("common.shopNow")}
        </Link>
      </StickyBar>
    </>
  );
}
