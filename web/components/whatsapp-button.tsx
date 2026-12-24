"use client";

import { MessageCircle } from "lucide-react";
import { useTranslations } from "next-intl";
import { useEffect } from "react";

/** Opens WhatsApp by itself once, right after "Order via WhatsApp". */
export function WhatsappButton({ url }: { url: string }) {
  const t = useTranslations("confirmation");
  useEffect(() => {
    const here = new URL(window.location.href);
    if (!here.searchParams.has("wa")) return;
    // Removed first, so going back does not open WhatsApp again.
    here.searchParams.delete("wa");
    window.history.replaceState(window.history.state, "", here);
    window.location.assign(url);
  }, [url]);
  return (
    <a href={url} className="btn bg-whatsapp text-whatsapp-ink">
      <MessageCircle aria-hidden size={22} />
      {t("openWhatsapp")}
    </a>
  );
}
