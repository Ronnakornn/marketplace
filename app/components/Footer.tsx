"use client";

import Link from "next/link";
import { useTranslations } from "#/i18n/client";
import { useLocalePath } from "#/i18n/navigation";

export default function Footer() {
  const t = useTranslations();
  const localePath = useLocalePath();
  const year = new Date().getFullYear();

  return (
    <footer className="mt-12 border-t border-border bg-card px-4 py-8 text-muted-foreground">
      <div className="mx-auto flex max-w-6xl flex-col items-center justify-between gap-4 text-center sm:flex-row sm:text-left">
        <p className="text-sm">&copy; {year} {t("common.marketplace")}. {t("common.allRightsReserved")}</p>
        <div className="flex flex-wrap justify-center gap-2">
          <Link href={localePath("/about")} className="inline-flex min-h-11 items-center rounded-xl px-3 text-sm hover:bg-muted hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring">{t("aboutMarketplace.eyebrow")}</Link>
          <Link href={localePath("/support")} className="inline-flex min-h-11 items-center rounded-xl px-3 text-sm hover:bg-muted hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring">{t("support.title")}</Link>
        </div>
      </div>
    </footer>
  );
}
