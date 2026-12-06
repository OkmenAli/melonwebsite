import { redirect } from "next/navigation";
import { sellerUser } from "../../../lib/marketplace/seller-server";
import ApplicationStatus from "../../../components/marketplace/ApplicationStatus";
export default async function Page() {
  const auth = await sellerUser().catch(() => null);
  if (!auth) redirect("/seller/login");
  const { data, error } = await auth.client
    .from("marketplace_applications")
    .select(
      "id,status,review_message,submitted_at,created_at,updated_at,details",
    )
    .eq("user_id", auth.user.id)
    .maybeSingle();
  if (error)
    return (
      <p role="alert" className="container-page py-12">
        Application information is temporarily unavailable. Please try again
        later.
      </p>
    );
  return <ApplicationStatus application={data} />;
}
