import { redirect } from "next/navigation";
import { sellerUser } from "../../../lib/marketplace/seller-server";
import SellerCentral from "../../../components/marketplace/catalog/SellerCentral";
export default async function Page() {
  const auth = await sellerUser().catch(() => null);
  if (!auth) redirect("/seller/login");
  const { data, error } = await auth.client
    .from("marketplace_businesses")
    .select("id,status,country")
    .eq("owner_id", auth.user.id)
    .maybeSingle();
  if (error || data?.status !== "approved")
    redirect("/seller/application-status");
  const application = await auth.client
    .from("marketplace_applications")
    .select("details")
    .eq("id", data.id)
    .single();
  const membership = await auth.client
    .from("marketplace_memberships")
    .select("free_starts_at,free_expires_at,extension_until")
    .eq("business_id", data.id)
    .single();
  if (application.error || membership.error)
    throw new Error("Unable to load seller details.");
  return (
    <main className="container-page min-h-[65vh] py-12 sm:py-16">
      <SellerCentral />
    </main>
  );
}
