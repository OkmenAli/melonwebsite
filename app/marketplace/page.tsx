import type { Metadata } from "next";
import ShopPage from "../../components/marketplace/shop/ShopPage";
export const dynamic = "force-dynamic";
export const metadata: Metadata = {
  title: "Marketplace",
  description:
    "Discover thoughtfully made food, wellness and everyday products from independent businesses in Canada and the United States.",
  alternates: { canonical: "/marketplace" },
};
export default async function Page({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  return <ShopPage raw={await searchParams} />;
}
