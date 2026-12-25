"use client";

import { useTranslations } from "next-intl";
import { useState } from "react";
import { useRouter } from "@/i18n/navigation";
import { type AdminFailure, adminSend } from "@/lib/admin/client";
import { Sheet } from "../sheet";
import { Failure } from "./failure";

export function DeleteCustomer({ id }: { id: number }) {
  const t = useTranslations("admin.customers");
  const router = useRouter();
  const [asking, setAsking] = useState(false);
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState<AdminFailure | null>(null);

  async function remove() {
    setBusy(true);
    setFailure(null);
    const result = await adminSend("DELETE", `/customers/${id}`);
    // Already deleted, for example by the customer, is just as good.
    if (result.ok || result.code === "not_found") return router.replace("/admin/customers");
    setBusy(false);
    setFailure(result);
  }

  return (
    <>
      <button
        type="button"
        onClick={() => setAsking(true)}
        className="min-h-12 font-bold text-aubergine underline underline-offset-3"
      >
        {t("delete")}
      </button>
      <Sheet title={t("delete")} open={asking} onClose={() => setAsking(false)}>
        <p>{t("deleteText")}</p>
        <Failure failure={failure} />
        <button
          type="button"
          disabled={busy}
          onClick={remove}
          className="btn bg-aubergine text-white"
        >
          {t("delete")}
        </button>
        <button
          type="button"
          onClick={() => setAsking(false)}
          className="btn border border-aubergine bg-white text-aubergine"
        >
          {t("keep")}
        </button>
      </Sheet>
    </>
  );
}
