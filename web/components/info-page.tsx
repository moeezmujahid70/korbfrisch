import type { ReactNode } from "react";
import { BackHeader } from "./back-header";
import { BasketLink } from "./basket-link";
import { Footer } from "./footer";

export function InfoPage({ title, children }: { title: string; children: ReactNode }) {
  return (
    <>
      <BackHeader title={title} href="/" heading>
        <BasketLink />
      </BackHeader>
      <main className="flex flex-col gap-4 px-4 pt-5 pb-8">{children}</main>
      <Footer />
    </>
  );
}
