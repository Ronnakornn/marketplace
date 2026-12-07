import { AboutMarketplacePage } from "#/features/buyer/components/AboutMarketplacePage";

export default async function AboutPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  return <AboutMarketplacePage locale={locale} />;
}
