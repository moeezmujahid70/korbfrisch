"use client";

import type { ReactNode } from "react";
import { Link, usePathname } from "@/i18n/navigation";

export function NavLink({ href, children }: { href: string; children: ReactNode }) {
  return (
    <Link
      href={href}
      aria-current={usePathname() === href ? "page" : undefined}
      className="flex min-h-12 min-w-12 items-center font-semibold aria-[current]:text-aubergine aria-[current]:underline aria-[current]:decoration-2 aria-[current]:underline-offset-6"
    >
      {children}
    </Link>
  );
}
