import Link from "next/link";
import Image from "next/image";
import { sellerEnabled } from "../../lib/marketplace/seller-server";
export const metadata = { title: "Become a Seller | Melon" };
export default function Page() {
  return (
    <main>
      <section className="container-page grid items-center gap-10 py-16 lg:grid-cols-[1.3fr_1fr]">
        <div>
          <p className="text-sm font-semibold text-melon-700">
            Melon Marketplace
          </p>
          <h1 className="mt-4 text-4xl font-semibold leading-tight sm:text-5xl">
            Become a Melon seller.
          </h1>
          <p className="mt-6 max-w-xl text-lg leading-8 text-zinc-600">
            For farms and small businesses in Canada and the United States.
            Share what makes your business special, with people who care about
            what they buy.
          </p>
          <h2 className="mt-8 text-2xl font-semibold">
            Your first 3 months are on us.
          </h2>
          <p className="mt-3">
            No credit card required. No subscription required.
          </p>
          <div className="mt-8 flex flex-wrap items-center gap-6">
            {sellerEnabled() ? (
              <Link
                href="/seller/register"
                className="rounded-md bg-melon-700 px-6 py-3 font-semibold text-white"
              >
                Become a Seller
              </Link>
            ) : (
              <p>Seller applications are opening soon.</p>
            )}
            <Link href="/seller/login" className="text-melon-700 underline">
              Seller sign in
            </Link>
          </div>
        </div>
        <Image
          src="/images/melon-marketplace-mascot.png"
          alt="Melon marketplace mascot"
          width={1254}
          height={1254}
          sizes="(max-width: 390px) calc(100vw - 40px), 340px"
          className="mx-auto h-auto w-full max-w-[340px]"
        />
      </section>
      <section className="container-page border-t border-zinc-200 py-12">
        <h2 className="text-2xl font-semibold">
          Simple, transparent membership
        </h2>
        <div className="mt-6 grid gap-8 md:grid-cols-3">
          <div>
            <h3 className="font-semibold">Start free</h3>
            <p className="mt-3 leading-7 text-zinc-600">
              Free registration and pre-launch access. Your first three
              commercial months start on launch or approval, whichever is later.
              No automatic subscription.
            </p>
          </div>
          <div>
            <h3 className="font-semibold">Keep more of every sale</h3>
            <p className="mt-3 leading-7 text-zinc-600">
              A planned 2% commission will apply when purchasing opens, including during
              free membership, excluding taxes and shipping. No setup or extra
              listing fees. Unlimited listings.
            </p>
          </div>
          <div>
            <h3 className="font-semibold">Your business, your fulfillment</h3>
            <p className="mt-3 leading-7 text-zinc-600">
              Manage your own shipping and fulfillment. Direct seller payments
              through Stripe are planned for a later phase. No payments are
              collected now.
            </p>
          </div>
        </div>
        <p className="mt-8 text-sm text-zinc-600">
          Planned membership after the free period: $4.99 monthly or $34.99
          annually. Separate CAD and USD billing prices are not yet approved and
          will be confirmed before any paid enrollment.
        </p>
      </section>
      <section
        id="seller-terms"
        className="container-page border-t border-zinc-200 py-12"
      >
        <h2 className="text-2xl font-semibold">Seller application terms</h2>
        <p className="mt-4 max-w-3xl leading-7 text-zinc-600">
          By submitting, you confirm you are authorized to represent this
          business and that your application is accurate. Melon may review your
          information, request clarification, approve, reject or suspend access.
          Certifications are self-reported until separately verified. Applying
          does not create a paid subscription or guarantee marketplace
          admission. Separate commercial seller terms must be accepted before
          selling begins.
        </p>
        <Link
          className="mt-4 inline-block text-melon-700 underline"
          href="/privacy"
        >
          Privacy Policy
        </Link>
      </section>
    </main>
  );
}
