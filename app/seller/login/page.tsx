import AuthForm from "../../../components/marketplace/AuthForm";
import { sellerEnabled } from "../../../lib/marketplace/seller-server";
export default async function Page({
  searchParams,
}: {
  searchParams: Promise<{ verification?: string }>;
}) {
  const params = await searchParams;
  return (
    <>
      {params.verification === "failed" && (
        <p role="alert" className="mx-auto mb-6 max-w-md text-red-700">
          This link has expired or is invalid. Request another verification or
          recovery email.
        </p>
      )}
      <AuthForm mode="login" enabled={sellerEnabled()} />
    </>
  );
}
