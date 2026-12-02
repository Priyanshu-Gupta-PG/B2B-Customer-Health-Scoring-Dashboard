"use client";

import { Moon, Sun } from "lucide-react";
import { useTheme } from "@/features/theme/ThemeProvider";
import { cn } from "@/lib/cn";

export function ThemeToggle({
  className,
  showLabel = false,
}: {
  className?: string;
  showLabel?: boolean;
}) {
  const { theme, toggleTheme } = useTheme();
  const isLight = theme === "light";

  return (
    <button
      type="button"
      onClick={toggleTheme}
      aria-label={isLight ? "Switch to dark theme" : "Switch to light theme"}
      title={isLight ? "Switch to dark theme" : "Switch to light theme"}
      className={cn(
        "inline-flex h-8 shrink-0 items-center justify-center gap-1.5 rounded-lg border px-2 text-xs font-medium transition-all duration-150",
        "border-blue-500/30 bg-blue-500/10 text-blue-600 dark:text-blue-300",
        "hover:border-blue-500/50 hover:bg-blue-500/15 hover:text-blue-500 dark:hover:text-blue-200",
        showLabel ? "min-w-[5.5rem]" : "min-w-8",
        className,
      )}
    >
      {isLight ? <Moon className="size-3.5 shrink-0" /> : <Sun className="size-3.5 shrink-0" />}
      {showLabel && <span>{isLight ? "Dark" : "Light"}</span>}
    </button>
  );
}
