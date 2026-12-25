"use client";

import { X } from "lucide-react";
import { useTranslations } from "next-intl";
import { type ReactNode, useEffect, useId, useRef } from "react";

type Props = { title: string; open: boolean; onClose: () => void; children: ReactNode };

/** Bottom sheet. The native dialog handles focus and the Escape key. */
export function Sheet({ title, open, onClose, children }: Props) {
  const t = useTranslations("common");
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();

  useEffect(() => {
    const dialog = ref.current;
    if (open && !dialog?.open) dialog?.showModal();
    if (!open && dialog?.open) dialog.close();
  }, [open]);

  return (
    <dialog
      ref={ref}
      aria-labelledby={titleId}
      onClose={onClose}
      onClick={(event) => {
        if (event.target === ref.current) onClose();
      }}
      className="mx-auto mt-auto mb-0 max-h-[88dvh] w-full max-w-xl overflow-y-auto rounded-t-[24px] bg-cream text-ink lg:my-auto lg:rounded-[24px] backdrop:bg-[rgba(38,14,40,0.58)]"
    >
      <div className="flex flex-col gap-2.5 p-4 pb-[max(1rem,env(safe-area-inset-bottom))]">
        <div className="flex items-center justify-between">
          <h2 id={titleId} className="text-[21px] font-extrabold">
            {title}
          </h2>
          <button
            type="button"
            aria-label={t("close")}
            onClick={onClose}
            className="-mr-2 flex size-12 items-center justify-center"
          >
            <X aria-hidden size={24} />
          </button>
        </div>
        {children}
      </div>
    </dialog>
  );
}
