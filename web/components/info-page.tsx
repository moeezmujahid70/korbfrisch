import type { ReactNode } from "react";
import { BackHeader } from "./back-header";
import { BasketLink } from "./basket-link";
import { Footer } from "./footer";

export function InfoPage({ title, children }: { title: string; children: ReactNode }) {
  return (
    <>
      <div className="contents lg:[--shell-width:44rem]">
        <BackHeader title={title} href="/" heading>
          <BasketLink className="lg:hidden" />
        </BackHeader>
        <main className="flex flex-col gap-4 shell pt-5 pb-8">{children}</main>
      </div>
      <Footer />
    </>
  );
}
