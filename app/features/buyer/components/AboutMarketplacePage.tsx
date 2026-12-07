import Link from "next/link";
import { HeartIcon, LifeBuoyIcon, PackageCheckIcon } from "lucide-react";
import { Button } from "#/components/ui/button";
import { resolveLocale } from "#/i18n/config";
import { createTranslator } from "#/i18n/server";

export function AboutMarketplacePage({ locale }: { locale: string }) {
  const t = createTranslator(locale);
  const language = resolveLocale(locale);
  const features = [
    { key: "browse", Icon: HeartIcon },
    { key: "orders", Icon: PackageCheckIcon },
    { key: "support", Icon: LifeBuoyIcon },
  ] as const;

  return (
    <div className="mx-auto max-w-6xl space-y-6 px-4 py-8 sm:py-12">
      <section className="rounded-3xl border border-border bg-card p-6 text-card-foreground shadow-sm sm:p-10">
        <p className="text-sm font-semibold text-primary">{t("aboutMarketplace.eyebrow")}</p>
        <h1 className="mt-3 max-w-3xl break-words text-3xl font-bold leading-tight sm:text-4xl">{t("aboutMarketplace.title")}</h1>
        <p className="mt-4 max-w-2xl text-base leading-8 text-muted-foreground">{t("aboutMarketplace.description")}</p>
        <div className="mt-6 flex flex-wrap gap-3">
          <Button asChild><Link href={`/${language}/search`}>{t("aboutMarketplace.shopAction")}</Link></Button>
          <Button asChild variant="outline"><Link href={`/${language}/support`}>{t("aboutMarketplace.supportAction")}</Link></Button>
        </div>
      </section>
      <div className="grid gap-4 md:grid-cols-3">
        {features.map(({ key, Icon }) => (
          <section key={key} className="rounded-2xl border border-border bg-card p-6 text-card-foreground">
            <Icon aria-hidden="true" className="size-6 text-primary" />
            <h2 className="mt-4 text-lg font-semibold">{t(`aboutMarketplace.${key}Title`)}</h2>
            <p className="mt-2 text-sm leading-7 text-muted-foreground">{t(`aboutMarketplace.${key}Description`)}</p>
          </section>
        ))}
      </div>
    </div>
  );
}
