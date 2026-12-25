"use client";

import { useTranslations } from "next-intl";
import { useState } from "react";
import { useChange } from "@/lib/admin/use-change";
import { Sheet } from "../sheet";
import { Failure } from "./failure";

export function OpenShop({ open, ready }: { open: boolean; ready: boolean }) {
  const t = useTranslations("admin.launch");
  const { change, busy, failure } = useChange();
  const [asking, setAsking] = useState(false);
  const label = t(open ? "closeShop" : "openShop");

  async function confirm() {
    await change("POST", open ? "/launch/close" : "/launch/open");
    setAsking(false);
  }

  return (
    <>
      <button
        type="button"
        disabled={busy || (!open && !ready)}
        onClick={() => setAsking(true)}
        className={`btn ${open ? "border border-aubergine bg-white text-aubergine" : "bg-aubergine text-white"}`}
      >
        {label}
      </button>
      {!open && !ready && <p className="-mt-2 text-center text-muted">{t("notReady")}</p>}
      <Failure failure={failure} />
      <Sheet title={`${label}?`} open={asking} onClose={() => setAsking(false)}>
        <p>{t(open ? "closeText" : "openText")}</p>
        <button
          type="button"
          disabled={busy}
          onClick={confirm}
          className="btn bg-aubergine text-white"
        >
          {label}
        </button>
      </Sheet>
    </>
  );
}
