import { redirect } from "next/navigation";
import { sellerUser } from "../../../lib/marketplace/seller-server";
import ApplicationForm from "../../../components/marketplace/ApplicationForm";
export default async function Page() {
  try {
    await sellerUser();
  } catch {
    redirect("/seller/login");
  }
  return <ApplicationForm />;
}
