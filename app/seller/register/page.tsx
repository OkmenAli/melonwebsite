import AuthForm from "../../../components/marketplace/AuthForm";
import { sellerEnabled } from "../../../lib/marketplace/seller-server";
export default function Page() {
  return <AuthForm mode="register" enabled={sellerEnabled()} />;
}
