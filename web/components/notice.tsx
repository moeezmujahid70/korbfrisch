import { Info } from "lucide-react";
import type { ReactNode } from "react";

export function Notice({ children, role }: { children: ReactNode; role?: "alert" | "status" }) {
  return (
    <div
      role={role}
      className="flex gap-3 rounded-[16px] border border-saffron bg-saffron-soft p-3 text-saffron-ink"
    >
      <Info aria-hidden size={22} className="mt-0.5 shrink-0" />
      <div>{children}</div>
    </div>
  );
}
