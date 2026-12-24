"use client";

import { Camera } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { type ChangeEvent, useState } from "react";
import type { AdminFailure } from "@/lib/admin/client";
import type { AdminProduct } from "@/lib/admin/types";
import { useChange } from "@/lib/admin/use-change";
import { ProductPhoto } from "../product-photo";
import { Failure } from "./failure";

const MAX_BYTES = 15 * 1024 * 1024;

/** Photos are saved right away, separately from the form below. */
export function PhotoField({ product }: { product: AdminProduct }) {
  const t = useTranslations("admin.product.photo");
  const locale = useLocale();
  const { change, busy, failure } = useChange();
  const [tooLarge, setTooLarge] = useState<AdminFailure | null>(null);
  const path = `/products/${product.id}/photo`;

  async function upload(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = ""; // so the same file can be chosen again
    if (!file) return;
    if (file.size > MAX_BYTES) {
      return setTooLarge({ ok: false, code: "too_large", details: {} });
    }
    setTooLarge(null);
    const form = new FormData();
    form.set("photo", file);
    await change("PUT", path, form);
  }

  return (
    <section className="flex flex-col gap-3 px-4 pt-4" aria-busy={busy}>
      <ProductPhoto
        name={product[`name_${locale}`]}
        imageKey={product.image_key}
        size="large"
        className="h-50 w-full"
      />
      <label
        className={`btn border border-aubergine bg-white text-aubergine has-focus-visible:outline-3 has-focus-visible:outline-saffron ${busy ? "opacity-55" : "cursor-pointer"}`}
      >
        <Camera aria-hidden size={22} />
        {t(busy ? "uploading" : product.image_key ? "replace" : "add")}
        <input
          type="file"
          accept="image/jpeg,image/png,image/webp,image/heic,image/heif"
          disabled={busy}
          onChange={upload}
          className="sr-only"
        />
      </label>
      <span role="status" className="sr-only">
        {busy && t("uploading")}
      </span>
      {product.image_key && (
        <button
          type="button"
          disabled={busy}
          onClick={() => change("DELETE", path)}
          className="min-h-12 font-bold text-aubergine underline underline-offset-3"
        >
          {t("remove")}
        </button>
      )}
      <Failure failure={tooLarge ?? failure} />
    </section>
  );
}
