"use client";

import { useTranslations } from "next-intl";
import { useEffect, useRef, useState } from "react";
import { Sheet } from "../sheet";

/** Asks before a link or a reload throws away unsaved changes. */
export function LeaveGuard({ active }: { active: boolean }) {
  const t = useTranslations("admin.leave");
  const [target, setTarget] = useState<string | null>(null);
  const confirmed = useRef(false); // so the browser does not ask a second time

  useEffect(() => {
    if (!active) return;
    const onUnload = (event: BeforeUnloadEvent) => {
      if (!confirmed.current) event.preventDefault();
    };
    const onClick = (event: MouseEvent) => {
      const link = event.target instanceof Element ? event.target.closest("a[href]") : null;
      if (!(link instanceof HTMLAnchorElement) || link.target === "_blank") return;
      if (link.origin !== window.location.origin) return; // such as a phone number
      if (event.metaKey || event.ctrlKey) return;
      event.preventDefault();
      event.stopPropagation();
      setTarget(link.href);
    };
    window.addEventListener("beforeunload", onUnload);
    window.addEventListener("click", onClick, true); // before the link itself reacts
    return () => {
      window.removeEventListener("beforeunload", onUnload);
      window.removeEventListener("click", onClick, true);
    };
  }, [active]);

  return (
    <Sheet title={t("title")} open={target !== null} onClose={() => setTarget(null)}>
      <p>{t("text")}</p>
      <button
        type="button"
        onClick={() => setTarget(null)}
        className="btn bg-aubergine text-white"
      >
        {t("stay")}
      </button>
      <button
        type="button"
        onClick={() => {
          confirmed.current = true;
          window.location.assign(target ?? "");
        }}
        className="btn border border-aubergine bg-white text-aubergine"
      >
        {t("leave")}
      </button>
    </Sheet>
  );
}
