"use client";

import { useTranslations } from "next-intl";
import { type AddressChoice as Choice, chosenAddress } from "@/lib/account";
import type { CheckoutDraft } from "@/lib/checkout";

type Props = {
  choices: Choice[];
  draft: CheckoutDraft;
  onChoose: (changes: Pick<CheckoutDraft, "address" | "room">) => void;
};

/** One tap fills in a saved address. It can still be changed for this order. */
export function AddressChoice({ choices, draft, onChoose }: Props) {
  const t = useTranslations();
  if (choices.length === 0) return null;
  const chosen = chosenAddress(choices, draft);
  return (
    <fieldset>
      <legend className="mb-1 font-bold">{t("checkout.deliverTo")}</legend>
      <div className="flex flex-col gap-2">
        {choices.map((choice, index) => {
          const title = choice.main ? t("checkout.mainAddress") : choice.label;
          const place = [choice.address, choice.room].filter(Boolean).join(", ");
          return (
            <label
              key={index}
              className="flex min-h-13 cursor-pointer flex-col justify-center rounded-field border-2 border-line bg-white px-4 py-2 has-checked:border-aubergine has-checked:bg-lilac has-checked:text-aubergine has-focus-visible:outline-3 has-focus-visible:outline-saffron"
            >
              <input
                type="radio"
                name="saved-address"
                className="sr-only"
                checked={index === chosen}
                onChange={() => onChoose({ address: choice.address, room: choice.room ?? "" })}
              />
              {title && <strong className="break-words">{title}</strong>}
              <span className="break-words">{place}</span>
            </label>
          );
        })}
      </div>
    </fieldset>
  );
}
