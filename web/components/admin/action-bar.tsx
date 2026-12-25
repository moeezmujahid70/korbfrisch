import type { ReactNode } from "react";

/** Stays above the tab bar. */
export function ActionBar({ children }: { children: ReactNode }) {
  return (
    <div className="sticky bottom-[calc(4rem+1px+env(safe-area-inset-bottom))] z-20 mt-auto border-t border-line bg-white shell py-2.5 lg:bottom-0 print:hidden">
      {children}
    </div>
  );
}
