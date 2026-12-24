import { MessageCircle, Package, Truck } from "lucide-react";
import type { ReactNode } from "react";

export type Step = { title: string; text: string };

const ICONS = [MessageCircle, Package, Truck];

export function Steps({ steps }: { steps: [Step, Step, Step] }): ReactNode {
  return (
    <ol className="grid grid-cols-3 gap-1">
      {steps.map((step, index) => {
        const Icon = ICONS[index];
        return (
          <li key={step.title} className="relative flex flex-col items-center text-center">
            {index > 0 && (
              <span
                aria-hidden
                className="absolute top-[23px] right-[calc(50%+28px)] left-[calc(-50%+28px)] h-0.5 bg-saffron"
              />
            )}
            <span className="flex size-12 items-center justify-center rounded-full bg-aubergine text-saffron">
              <Icon aria-hidden size={22} />
            </span>
            <span className="mt-1.5 leading-tight font-bold hyphens-auto">{step.title}</span>
            <span className="mt-0.5 leading-snug text-muted">{step.text}</span>
          </li>
        );
      })}
    </ol>
  );
}
