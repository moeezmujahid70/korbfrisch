"use client";

import { Moon, Sun, SunMoon } from "lucide-react";
import { useTranslations } from "next-intl";
import { useRouter } from "next/navigation";
import { useSyncExternalStore } from "react";
import { applyTheme, readTheme, type Theme, THEMES } from "@/lib/theme";

const ICONS = { auto: SunMoon, light: Sun, dark: Moon };
const listeners = new Set<() => void>();
const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => void listeners.delete(listener);
};

export function ThemeSwitch({ className = "" }: { className?: string }) {
  const t = useTranslations("theme");
  const router = useRouter();
  const current = useSyncExternalStore(
    subscribe,
    () => readTheme(document.documentElement.dataset.theme),
    () => null,
  );

  function choose(theme: Theme) {
    applyTheme(theme);
    listeners.forEach((listener) => listener());
    router.refresh(); // for the colour of the browser's own bar
  }

  return (
    <div
      role="group"
      aria-label={t("title")}
      className={`flex w-fit overflow-hidden rounded-[14px] border border-line bg-white ${className}`}
    >
      {THEMES.map((theme) => {
        const Icon = ICONS[theme];
        return (
          <button
            key={theme}
            type="button"
            aria-label={t(theme)}
            title={t(theme)}
            aria-pressed={theme === current}
            onClick={() => choose(theme)}
            className="flex size-12 items-center justify-center text-muted aria-pressed:bg-lilac aria-pressed:text-aubergine"
          >
            <Icon aria-hidden size={22} />
          </button>
        );
      })}
    </div>
  );
}
