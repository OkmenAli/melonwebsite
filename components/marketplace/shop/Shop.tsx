"use client";
/* eslint-disable @next/next/no-img-element -- Media is authorized per request; shared image caching would retain suspended listings. */
import { useEffect } from "react";
import Link from "next/link";
import type { ReactNode } from "react";
import {
  browseHref,
  priceLabel,
  type BrowseQuery,
  type BrowseData,
  type PublicListing,
} from "../../../lib/marketplace/catalog/browse";
import type {
  Product,
  Storefront,
} from "../../../lib/marketplace/catalog/model";
import { selectCountry } from "../useCountry";
import MarketplaceWaitlist from "../../waitlist/MarketplaceWaitlist";
import PublicView from "../catalog/PublicView";

export function ShopHeader({
  query,
}: {
  query: BrowseQuery;
  categories: BrowseData["categories"];
}) {
  useEffect(() => {
    selectCountry(query.country);
  }, [query.country]);
  return (
    <>
      <div className="shop-announcement">
        Independent businesses. Thoughtful choices.{" "}
        <a href="#waitlist">Shopping launches soon</a>
      </div>
      <header className="shop-header">
        <a href="/marketplace" aria-label="Melon Marketplace">
          <img
            src="/images/melon-wordmark.png"
            alt="Melon"
            width="130"
            height="46"
          />
        </a>
        <form action="/marketplace" role="search">
          <input type="hidden" name="country" value={query.country} />
          <input
            name="q"
            defaultValue={query.q}
            placeholder="Search products, brands and ingredients"
            aria-label="Search marketplace"
          />
          <button type="submit">Search</button>
        </form>
        <label className="shop-country">
          <span>Shopping in</span>
          <select
            aria-label="Marketplace country"
            value={query.country}
            onChange={(e) => {
              selectCountry(e.target.value);
              const url = new URL(location.href);
              url.searchParams.set("country", e.target.value);
              url.searchParams.delete("page");
              location.assign(url.pathname + url.search);
            }}
          >
            <option value="CA">Canada · CAD</option>
            <option value="US">United States · USD</option>
          </select>
        </label>
        <a className="shop-seller" href="/sell">
          Sell on Melon
        </a>
      </header>
    </>
  );
}
export function ProductGrid({
  items,
  country,
}: {
  items: PublicListing[];
  country: string;
}) {
  return (
    <div className="shop-grid">
      {items.map((entry) => {
        const p = entry.payload as Product;
        return (
          <a
            className="shop-product"
            aria-label={p.name}
            key={entry.id}
            href={browseHref(
              { country: country as "CA" | "US" },
              `/marketplace/product/${entry.slug}`,
            )}
          >
            <div className="shop-product-photo">
              {p.images[0] ? (
                <img
                  src={`/api/marketplace/media/${p.images[0]}?country=${country}&width=640`}
                  alt={p.name}
                  loading="lazy"
                  width="480"
                  height="480"
                />
              ) : (
                <span>Image coming soon</span>
              )}
            </div>
            <p className="shop-brand">{p.brand}</p>
            <h3>{p.name}</h3>
            <p className="shop-size">{p.size}</p>
            <strong>{priceLabel(p, country)}</strong>
            <p className="shop-stock">
              {p.comingSoon ? "Coming Soon" : entry.in_stock
                ? "Available at launch"
                : "Currently out of stock"}
            </p>
            {p.claims.length > 0 && (
              <p
                className="shop-claims"
                title="Seller-reported; not verified by Melon"
              >
                {p.claims.slice(0, 3).join(" · ")}
              </p>
            )}
          </a>
        );
      })}
    </div>
  );
}
function BusinessGrid({
  items,
  country,
}: {
  items: PublicListing[];
  country: "CA" | "US";
}) {
  return (
    <div className="shop-business-grid">
      {items.map((e) => {
        const s = e.payload as Storefront;
        return (
          <a
            key={e.id}
            href={browseHref({ country }, `/marketplace/brand/${e.slug}`)}
          >
            {s.banner || s.logo ? (
              <img
                loading="lazy"
                src={`/api/marketplace/media/${s.banner || s.logo}?country=${country}&width=640`}
                alt={s.name}
                width="640"
                height="400"
              />
            ) : (
              <div className="shop-business-placeholder">
                {s.name.charAt(0)}
              </div>
            )}
            <p className="shop-brand">{e.business_type}</p>
            <h3>{s.name}</h3>
            <p>{s.publicLocation}</p>
          </a>
        );
      })}
    </div>
  );
}
function Shelf({
  title,
  children,
  href,
}: {
  title: string;
  children: ReactNode;
  href?: string;
}) {
  return (
    <section className="shop-section">
      <div className="shop-section-heading">
        <h2>{title}</h2>
        {href && <a href={href}>View all</a>}
      </div>
      {children}
    </section>
  );
}
export default function Shop({
  data,
  query,
  entry,
}: {
  data: BrowseData;
  query: BrowseQuery;
  entry?: PublicListing;
  demo?: boolean;
}) {
  const isProduct = entry?.kind === "product",
    isStore = entry?.kind === "storefront";
  const browsing = !!(
    query.q ||
    query.brand ||
    query.category ||
    query.claim ||
    query.producer ||
    query.available ||
    query.min ||
    query.max !== 1000000 ||
    query.page > 1 ||
    query.sort !== "relevance"
  );
  const home = !entry && !browsing;
  const ListingHeading = home || isStore ? "h2" : "h1";
  const category = data.categories.find(
    (c) => c.id === (query.subcategory || query.category),
  );
  const section = (name: (typeof data.content.sections)[number]) =>
    data.content.sections.includes(name);
  return (
    <div className="melon-shop">
      <ShopHeader query={query} categories={data.categories} />
      <main>
        {home && section("hero") && (
          <section className="shop-hero">
            <img
              src="/images/seller-market.jpg"
              alt="Fresh produce at an independent food market"
              width="1400"
              height="933"
              fetchPriority="high"
            />
            <div>
              <p>THE MELON MARKETPLACE</p>
              <h1>{data.content.title}</h1>
              <p>{data.content.description}</p>
              <a className="shop-button" href="#browse">
                Explore the marketplace
              </a>
            </div>
          </section>
        )}
        <div className="shop-inner">
          {!data.content.enabled && (
            <p className="shop-empty">
              This marketplace is being prepared. Join the waitlist for updates.
            </p>
          )}
          {isProduct && entry && (
            <section className="shop-detail">
              <a
                className="shop-back"
                href={browseHref({ country: query.country })}
              >
                Marketplace / Products
              </a>
              <PublicView {...entry} country={query.country} />
              <p className="shop-shipping">
                {entry.in_stock
                  ? "Available at launch"
                  : "Currently out of stock"}{" "}
                · Ships within{" "}
                {query.country === "CA" ? "Canada" : "the United States"}.
                Shipping and fulfillment are managed by the seller.
              </p>
              {entry.store_slug && (
                <a
                  className="shop-store-link"
                  href={browseHref(
                    { country: query.country },
                    `/marketplace/brand/${entry.store_slug}`,
                  )}
                >
                  Meet {entry.store_name}
                </a>
              )}
            </section>
          )}
          {isStore && entry && (
            <section className="shop-detail">
              <a
                className="shop-back"
                href={browseHref({ country: query.country })}
              >
                Marketplace / Businesses
              </a>
              <p className="shop-brand">{entry.business_type}</p>
              <PublicView {...entry} country={query.country} />
              {!!entry.business_claims?.length && (
                <p className="shop-claims">
                  {entry.business_claims.join(" · ")} (seller-reported, not
                  verified by Melon)
                </p>
              )}
            </section>
          )}
          {isStore && data.featured.length > 0 && (
            <Shelf title="Featured by this business">
              <ProductGrid items={data.featured} country={query.country} />
            </Shelf>
          )}
          {!!query.q && data.businesses.length > 0 && (
            <Shelf title="Businesses matching your search">
              <BusinessGrid items={data.businesses} country={query.country} />
            </Shelf>
          )}
          {home && section("featured") && data.featured.length > 0 && (
            <Shelf title="Selected for your everyday" href="#browse">
              <ProductGrid items={data.featured} country={query.country} />
            </Shelf>
          )}
          {home && section("businesses") && data.businesses.length > 0 && (
            <Shelf title="Meet the independent makers">
              <BusinessGrid items={data.businesses} country={query.country} />
            </Shelf>
          )}
          {!isProduct && data.products.length > 0 && (
            <section id="browse" className="shop-section">
              <div className="shop-section-heading">
                <div>
                  <p className="shop-eyebrow">
                    {isStore ? "FROM THIS BUSINESS" : "DISCOVER SOMETHING GOOD"}
                  </p>
                  <ListingHeading className="shop-list-title">
                    {isStore
                      ? "Shop the collection"
                      : category?.name ||
                        (query.q
                          ? `Results for “${query.q}”`
                          : "Explore the marketplace")}
                  </ListingHeading>
                </div>
                <span>
                  {data.total} {data.total === 1 ? "product" : "products"}
                </span>
              </div>
              <div className="shop-browse">
                <div>
                  {data.products.length ? (
                    <ProductGrid
                      items={data.products}
                      country={query.country}
                    />
                  ) : (
                    <div className="shop-empty">
                      <h2>
                        {browsing
                          ? "No matching products yet."
                          : "Good things are growing here."}
                      </h2>
                      <p>
                        {browsing
                          ? "Try another search."
                          : "We are welcoming our first independent businesses. Join the waitlist to hear when new products arrive."}
                      </p>
                      <a href="#waitlist">Keep me updated</a>
                    </div>
                  )}
                  <nav
                    className="shop-pagination"
                    aria-label="Product pagination"
                  >
                    {query.page > 1 && (
                      <a
                        href={browseHref(
                          { ...query, page: query.page - 1 },
                          isStore
                            ? `/marketplace/brand/${entry!.slug}`
                            : "/marketplace",
                        )}
                      >
                        Previous
                      </a>
                    )}
                    {data.total > 24 && (
                      <span>
                        Page {query.page} of {Math.ceil(data.total / 24)}
                      </span>
                    )}
                    {query.page * 24 < data.total && (
                      <a
                        href={browseHref(
                          { ...query, page: query.page + 1 },
                          isStore
                            ? `/marketplace/brand/${entry!.slug}`
                            : "/marketplace",
                        )}
                      >
                        Next
                      </a>
                    )}
                  </nav>
                </div>
              </div>
            </section>
          )}
          {((home && section("recent")) || isProduct) &&
            data.recent.filter((p) => p.id !== entry?.id).length > 0 && (
              <Shelf
                title={
                  isProduct ? "More to discover" : "Fresh on the marketplace"
                }
              >
                <ProductGrid
                  items={data.recent.filter((p) => p.id !== entry?.id)}
                  country={query.country}
                />
              </Shelf>
            )}
          {home && section("producers") && data.producers.length > 0 && (
            <Shelf title="Closer to the source">
              <BusinessGrid items={data.producers} country={query.country} />
            </Shelf>
          )}
        </div>
        <section className="shop-sell-band">
          <div>
            <p className="shop-eyebrow">INDEPENDENT BY NATURE</p>
            <h2>Good products deserve to be discovered.</h2>
            <p>
              Bring your business to Melon. Free pre-launch access. No credit
              card required.
            </p>
          </div>
          <a className="shop-button" href="/seller/register">
            Become a Seller
          </a>
        </section>
        <MarketplaceWaitlist sellerRegistration />
      </main>
      <footer className="shop-footer">
        <Link href="/">Melon</Link>
        <span>Know your food. Meet your makers.</span>
        <a href="/our-mission">Our mission</a>
        <a href="/privacy">Privacy</a>
        <a href="/terms">Terms</a>
        <a href="/support">Support</a>
      </footer>
    </div>
  );
}
