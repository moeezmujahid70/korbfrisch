"use client";

import { LogOut } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { useState } from "react";
import { adminSend } from "@/lib/admin/client";

export function LogoutButton() {
  const t = useTranslations("admin");
  const locale = useLocale();
  const [failed, setFailed] = useState(false);

  async function logOut() {
    const result = await adminSend("POST", "/logout");
    if (!result.ok && result.code !== "login_required") return setFailed(true);
    sessionStorage.clear();
    // A full load, so no customer details stay in the browser's memory.
    // eslint-disable-next-line @next/next/no-location-assign-relative-destination
    window.location.assign(`/${locale}/admin/login`);
  }

  return (
    <>
      <button
        type="button"
        onClick={logOut}
        aria-label={t("logOut")}
        className="flex size-12 items-center justify-center text-aubergine"
      >
        <LogOut aria-hidden size={22} />
      </button>
      {failed && (
        <span role="alert" className="font-semibold text-aubergine">
          {t("logOutFailed")}
        </span>
      )}
    </>
  );
}
