import ShopPage from "../../../../components/marketplace/shop/ShopPage";
import {
  browseMarket,
  marketQuery,
} from "../../../../lib/marketplace/catalog/public-server";
export const dynamic = "force-dynamic";
type Props = {
  params: Promise<{ slug: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};
export async function generateMetadata({ params, searchParams }: Props) {
  const slug = (await params).slug,
    q = await marketQuery(await searchParams),
    data = await browseMarket(q),
    c = data.categories.find((c) => c.id === slug);
  return {
    title: c?.name ?? "Category unavailable",
    description: c
      ? `Explore ${c.name.toLowerCase()} from independent businesses on Melon.`
      : undefined,
    alternates: {
      canonical: `/marketplace/category/${slug}?country=${q.country}`,
    },
    robots: { index: !!c, follow: !!c },
  };
}
export default async function Page({ params, searchParams }: Props) {
  return <ShopPage raw={await searchParams} category={(await params).slug} />;
}
