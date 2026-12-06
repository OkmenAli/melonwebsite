import ShopPage, {
  listingMetadata,
} from "../../../../components/marketplace/shop/ShopPage";
export const dynamic = "force-dynamic";
type Props = {
  params: Promise<{ slug: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};
export async function generateMetadata({ params, searchParams }: Props) {
  return listingMetadata((await params).slug, "storefront", await searchParams);
}
export default async function Page({ params, searchParams }: Props) {
  return (
    <ShopPage
      raw={await searchParams}
      slug={(await params).slug}
      kind="storefront"
    />
  );
}
