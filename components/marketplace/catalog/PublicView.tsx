"use client";
/* eslint-disable @next/next/no-img-element -- Authenticated image URLs must not enter the shared Next image optimizer cache. */
import { useEffect, useState } from "react";
import {
  type Product,
  type Storefront,
  type Payload,
} from "../../../lib/marketplace/catalog/model";
import { primary } from "../AuthForm";
import { api } from "./Fields";
export default function PublicView({
  kind,
  payload,
  slug,
  country = "CA",
  preview = false,
}: {
  kind: "product" | "storefront";
  payload: Payload;
  slug?: string;
  country?: string;
  preview?: boolean;
}) {
  const [main, setMain] = useState(0);
  const p = payload as Product,
    s = payload as Storefront;
  useEffect(() => {
    if (!preview && slug)
      api("/api/marketplace/activity", {
        slug,
        country,
        interest: false,
      }).catch(() => {});
  }, [slug, country, preview]);
  return (
    <article className="min-w-0 [overflow-wrap:anywhere]">
      {preview && (
        <p className="mb-6 text-sm text-zinc-500">
          Private preview. Unapproved changes are not public.
        </p>
      )}
      {kind === "product" ? (
        <>
          <div className="grid gap-10 md:grid-cols-2">
            <div>
              {p.images.length ? (
                <>
                  <img
                    src={`/api/marketplace/media/${p.images[Math.min(main, p.images.length - 1)]}?country=${country}&width=1000`}
                    alt={p.name}
                    className="h-80 w-full object-contain"
                  />
                  <div className="mt-4 flex flex-wrap gap-3">
                    {p.images.map((id, i) => (
                      <button
                        key={id}
                        onClick={() => setMain(i)}
                        aria-label={`View image ${i + 1}`}
                        className="rounded border border-zinc-200 p-1"
                      >
                        <img
                          src={`/api/marketplace/media/${id}?country=${country}&width=160`}
                          alt=""
                          className="h-16 w-16 object-contain"
                        />
                      </button>
                    ))}
                  </div>
                </>
              ) : (
                <div className="flex h-80 items-center justify-center bg-zinc-50 text-zinc-500">
                  No image yet
                </div>
              )}
            </div>
            <div>
              <p className="text-sm text-melon-700">{p.brand}</p>
              <h1 className="mt-3 text-3xl font-semibold">
                {p.name || "Untitled product"}
              </h1>
              <p className="mt-3 text-sm text-zinc-500">{p.size}</p>
              {p.comingSoon && <p className="mt-4 font-medium text-melon-700">Coming Soon</p>}
              {p.comingSoon && p.hidePrice ? <p className="mt-5 text-sm">Price coming soon</p> : p.markets
                .filter((m) => m.country === country && m.available)
                .map((m) => (
                  <p key={m.country} className="mt-5 text-2xl font-semibold">
                    {m.compare_at_minor && (
                      <del className="mr-3 text-base font-normal text-zinc-500">
                        {(m.compare_at_minor / 100).toFixed(2)}
                      </del>
                    )}
                    {new Intl.NumberFormat("en-CA", {
                      style: "currency",
                      currency: m.currency,
                      currencyDisplay: "code",
                    }).format(m.price_minor / 100)}
                  </p>
                ))}
              <p className="mt-6 whitespace-pre-wrap leading-7 text-zinc-600">
                {p.description}
              </p>
              <p className="mt-6 text-sm">Purchasing is coming soon.</p>
              <a
                className={`${primary} mt-4 inline-flex`}
                href="#waitlist"
                onClick={() => {
                  if (!preview && slug)
                    void api("/api/marketplace/activity", {
                      slug,
                      country,
                      interest: true,
                    }).catch(() => {});
                }}
              >
                Join the Waitlist
              </a>
            </div>
          </div>
          <dl className="mt-10 grid gap-7 border-t border-zinc-200 pt-7 sm:grid-cols-2">
            {[
              ["Ingredients", p.ingredients],
              ["Allergens", p.allergens],
              ["Nutrition", p.nutrition],
              ["Serving size", p.serving],
              ["Storage", p.storage],
              ["Country of origin", p.origin],
              ["Seller-reported claims", p.claims.join(", ")],
            ]
              .filter(([, v]) => v)
              .map(([label, value]) => (
                <div key={label}>
                  <dt className="font-semibold">{label}</dt>
                  <dd className="mt-2 whitespace-pre-wrap leading-7 text-zinc-600">
                    {value}
                  </dd>
                </div>
              ))}
          </dl>
          {p.claims.length > 0 && (
            <p className="mt-5 text-sm text-zinc-500">
              Dietary and certification claims are supplied by the seller, not
              verified by Melon.
            </p>
          )}
        </>
      ) : (
        <>
          <div className="border-b border-zinc-200 pb-8">
            {s.banner && (
              <img
                src={`/api/marketplace/media/${s.banner}?country=${country}&width=1400`}
                alt={`${s.name} banner`}
                className="mb-7 max-h-72 w-full object-contain"
              />
            )}
            {s.logo && (
              <img
                src={`/api/marketplace/media/${s.logo}?country=${country}&width=200`}
                alt={`${s.name} logo`}
                className="mb-5 h-24 w-24 object-contain"
              />
            )}
            <h1 className="text-3xl font-semibold">
              {s.name || "Your storefront"}
            </h1>
            <p className="mt-2 text-sm text-zinc-500">{s.publicLocation}</p>
            <p className="mt-5 max-w-3xl whitespace-pre-wrap leading-7">
              {s.description}
            </p>
          </div>
          <h2 className="mt-8 text-xl font-semibold">About the business</h2>
          <p className="mt-4 whitespace-pre-wrap leading-7 text-zinc-600">
            {s.about}
          </p>
          <div className="mt-5 flex flex-wrap gap-5">
            {[s.website, ...s.social]
              .filter((h) => {
                try {
                  return new URL(h).protocol === "https:";
                } catch {
                  return false;
                }
              })
              .map((h) => (
                <a
                  key={h}
                  href={h}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-melon-700 underline"
                >
                  {new URL(h).hostname}
                </a>
              ))}
          </div>
        </>
      )}
    </article>
  );
}
