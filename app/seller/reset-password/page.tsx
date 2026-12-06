import { redirect } from "next/navigation";
import AuthForm from "../../../components/marketplace/AuthForm";
import { sellerUser } from "../../../lib/marketplace/seller-server";
export default async function Page() {
  let user;
  try {
    ({ user } = await sellerUser());
  } catch {
    redirect("/seller/forgot-password");
  }
  return <AuthForm mode="reset" enabled account={{ id: user.id, email: user.email ?? "" }} />;
}
