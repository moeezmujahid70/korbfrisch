import type { ReactNode } from "react";

/** Fixed to the bottom of a phone, a normal block in its column on a wide screen. */
export function StickyBar({
  children,
  className = "",
}: {
  children: ReactNode;
  className?: string;
}) {
  return (
    <div
      className={`sticky bottom-0 z-20 mt-auto border-t border-line bg-white shell pt-2.5 pb-[max(0.75rem,env(safe-area-inset-bottom))] lg:static lg:mt-0 lg:border-0 lg:bg-transparent lg:p-0 ${className}`}
    >
      {children}
    </div>
  );
}
