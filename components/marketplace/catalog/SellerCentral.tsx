"use client";
/* eslint-disable @next/next/no-img-element -- Private business logos require authenticated image requests. */
import Link from "next/link";
import { useEffect, useState } from "react";
import {
  type Entry,
  type Product,
  type Storefront,
  type Payload,
  type Category,
  emptyProduct,
  emptyStorefront,
  membershipLabel,
  states,
} from "../../../lib/marketplace/catalog/model";
import { type ApplicationInput } from "../../../lib/marketplace/phase1";
import { primary } from "../AuthForm";
import SellerLogout from "../SellerLogout";
import { api, Field, Select, Check, Images, statusName } from "./Fields";
import ProductEditor from "./ProductEditor";
import PublicView from "./PublicView";
type Data = {
  entries: Entry[];
  categories: Category[];
  business: { id: string; status: string; approved_countries: string[] };
  profile: ApplicationInput;
  membership: {
    free_starts_at: string | null;
    free_expires_at: string | null;
    extension_until: string | null;
  } | null;
  activity: {
    entry_id: string;
    country: string;
    views: number;
    interest: number;
  }[];
};
export const sellerSections = [
  "Overview",
  "Products",
  "Storefront",
  "Business Profile",
  "Orders",
  "Analytics",
  "Membership",
  "Payment Account",
  "Settings",
  "Help & Support",
];
export default function SellerCentral({ demo = false }: { demo?: boolean }) {
  const [now] = useState(() => Date.now());
  const [section, setSection] = useState("Overview"),
    [data, setData] = useState<Data | null>(null),
    [error, setError] = useState(""),
    [message, setMessage] = useState(""),
    [busy, setBusy] = useState(false),
    [editing, setEditing] = useState<Entry | null>(null),
    [product, setProduct] = useState<Product | null>(null),
    [store, setStore] = useState<Storefront>(emptyStorefront),
    [profile, setProfile] = useState<
      (ApplicationInput & { logo: string | null }) | null
    >(null),
    [preview, setPreview] = useState(false),
    [search, setSearch] = useState(""),
    [filter, setFilter] = useState("");
  async function load() {
    const d = await api("/api/seller/catalog");
    setData(d);
    setStore(
      d.entries.find((e: Entry) => e.kind === "storefront")?.draft ?? {
        ...emptyStorefront,
        name: d.profile.businessName,
        description: d.profile.description,
      },
    );
    setProfile(
      d.entries.find((e: Entry) => e.kind === "profile")?.draft ?? {
        ...d.profile,
        logo: null,
      },
    );
  }
  useEffect(() => {
    let active = true;
    api("/api/seller/catalog")
      .then((d) => {
        if (!active) return;
        setData(d);
        setStore(
          d.entries.find((e: Entry) => e.kind === "storefront")?.draft ?? {
            ...emptyStorefront,
            name: d.profile.businessName,
            description: d.profile.description,
          },
        );
        setProfile(
          d.entries.find((e: Entry) => e.kind === "profile")?.draft ?? {
            ...d.profile,
            logo: null,
          },
        );
        const s = new URLSearchParams(location.search).get("section");
        if (s && sellerSections.includes(s)) setSection(s);
      })
      .catch((e) => {
        if (active) setError(e.message);
      });
    return () => {
      active = false;
    };
  }, []);
  function navigate(s: string) {
    setSection(s);
    setProduct(null);
    setEditing(null);
    setPreview(false);
    setMessage("");
    setError("");
    const u = new URL(location.href);
    u.searchParams.set("section", s);
    history.replaceState(null, "", u);
  }
  async function save(
    kind: Entry["kind"],
    payload: Payload,
    submit = false,
    action?: string,
    record?: Entry,
  ) {
    setBusy(true);
    setError("");
    setMessage("");
    try {
      const current =
        record ??
        (kind === "product"
          ? editing
          : data?.entries.find((e) => e.kind === kind));
      const v = await api("/api/seller/catalog", {
        action: action ?? (submit ? "submit" : "save"),
        id: current?.id,
        kind,
        version: current?.version ?? 0,
        payload,
      });
      await load();
      if (kind === "product" && v.entry) {
        setEditing(v.entry);
        setProduct(v.entry.draft);
      }
      setMessage(
        submit
          ? "Submitted for review. Your previous published version stays unchanged."
          : "Changes saved.",
      );
      if (action === "archive") {
        setProduct(null);
        setEditing(null);
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : "Unable to save.");
    } finally {
      setBusy(false);
    }
  }
  if (!data)
    return (
      <div>
        <h1 className="text-3xl font-semibold">Seller Central</h1>
        <p role={error ? "alert" : "status"} className="mt-6">
          {error || "Loading your business..."}
        </p>
      </div>
    );
  const products = data.entries.filter((e) => e.kind === "product"),
    storefront = data.entries.find((e) => e.kind === "storefront");
  const stats = [
    ["Total products", products.length],
    [
      "Approved products",
      products.filter((e) => ["approved", "published"].includes(e.status))
        .length,
    ],
    [
      "Pending review",
      products.filter((e) => e.status === "pending_review").length,
    ],
    ["Draft products", products.filter((e) => e.status === "draft").length],
    [
      "Storefront views",
      data.activity
        .filter((a) => a.entry_id === storefront?.id)
        .reduce((n, a) => n + Number(a.views), 0),
    ],
    [
      "Product views",
      data.activity
        .filter((a) => products.some((p) => p.id === a.entry_id))
        .reduce((n, a) => n + Number(a.views), 0),
    ],
    [
      "Customer interest",
      data.activity.reduce((n, a) => n + Number(a.interest), 0),
    ],
  ];
  const record =
    section === "Storefront"
      ? storefront
      : data.entries.find((e) => e.kind === "profile");
  const savedMessage = (
    <>
      {error && (
        <p role="alert" className="mb-5 text-red-700">
          {error}
        </p>
      )}
      {message && (
        <p role="status" className="mb-5 text-melon-700">
          {message}
        </p>
      )}
    </>
  );
  return (
    <div className="min-w-0 [overflow-wrap:anywhere]">
      <header className="flex flex-wrap items-start justify-between gap-5 border-b border-zinc-200 pb-7">
        <div>
          <p className="text-sm font-medium text-melon-700">Seller Central</p>
          {profile?.logo && (
            <img
              src={`/api/marketplace/media/${profile.logo}`}
              alt="Business logo"
              className="mt-4 h-16 w-16 object-contain"
            />
          )}
          <h1 className="mt-2 text-3xl font-semibold">
            {profile?.businessName || data.profile.businessName}
          </h1>
          <p className="mt-2 text-sm capitalize text-zinc-500">
            {data.business.status} business ·{" "}
            {data.business.approved_countries.join(" / ")}
          </p>
        </div>
        <SellerLogout />
      </header>
      <div className="mt-8 grid items-start gap-8 lg:grid-cols-[180px_minmax(0,1fr)]">
        <nav
          aria-label="Seller dashboard"
          className="flex flex-wrap gap-2 lg:flex-col"
        >
          {sellerSections.map((s) => (
            <button
              key={s}
              className={`rounded px-3 py-2 text-left text-sm ${s === section ? "bg-green-50 font-semibold text-melon-700" : "text-zinc-600 hover:bg-zinc-50"}`}
              aria-current={s === section ? "page" : undefined}
              onClick={() => navigate(s)}
            >
              {s}
            </button>
          ))}
        </nav>
        <main className="min-w-0">
          {savedMessage}
          <div className="mb-7 flex flex-wrap items-center justify-between gap-4">
            <h2 className="text-2xl font-semibold">{section}</h2>
            {section === "Products" && !product && (
              <button
                className={primary}
                onClick={() => {
                  setEditing(null);
                  setProduct({
                    ...emptyProduct,
                    brand: data.profile.businessName,
                  });
                }}
              >
                Add a product
              </button>
            )}
          </div>
          {section === "Overview" && (
            <>
              <div className="grid grid-cols-2 gap-x-6 gap-y-8 border-b border-zinc-200 pb-8 sm:grid-cols-4">
                {stats.map(([label, n]) => (
                  <div key={label}>
                    <p className="text-sm text-zinc-500">{label}</p>
                    <p className="mt-2 text-3xl font-semibold">{n}</p>
                  </div>
                ))}
              </div>
              <p className="mt-7 text-sm">
                Storefront:{" "}
                {storefront?.visible
                  ? "Published"
                  : storefront
                    ? statusName(storefront.status)
                    : "Not created"}
              </p>
              <div className="mt-6 flex flex-wrap gap-5">
                <button
                  className={primary}
                  onClick={() => {
                    navigate("Products");
                    setProduct({
                      ...emptyProduct,
                      brand: data.profile.businessName,
                    });
                  }}
                >
                  Add a product
                </button>
                <button
                  className="text-melon-700 underline"
                  onClick={() => navigate("Storefront")}
                >
                  Customize storefront
                </button>
                <button
                  className="text-melon-700 underline"
                  onClick={() => navigate("Business Profile")}
                >
                  Edit business profile
                </button>
                {storefront && (
                  <button
                    className="text-melon-700 underline"
                    onClick={() => {
                      navigate("Storefront");
                      setPreview(true);
                    }}
                  >
                    Preview public storefront
                  </button>
                )}
              </div>
              <h3 className="mt-10 font-semibold">Getting started</h3>
              <ul className="mt-4 space-y-3 text-sm text-zinc-600">
                {[
                  [true, "Business approved"],
                  [!!storefront, "Customize your storefront"],
                  [products.length > 0, "Add your first product"],
                  [
                    products.some((p) => p.visible),
                    "Publish an approved product",
                  ],
                  [!!storefront?.visible, "Publish your storefront"],
                ].map(([done, label]) => (
                  <li key={String(label)}>
                    {done ? "✓" : "○"} {label}
                  </li>
                ))}
              </ul>
            </>
          )}
          {section === "Products" &&
            (product ? (
              <>
                <button
                  className="mb-6 text-sm text-melon-700 underline"
                  onClick={() => {
                    setProduct(null);
                    setEditing(null);
                  }}
                >
                  Back to products
                </button>
                {editing && (
                  <p className="mb-5 text-sm capitalize">
                    {statusName(editing.status)}
                    {editing.visible ? " · Previous version is live" : ""}
                    {editing.note && ` · ${editing.note}`}
                  </p>
                )}
                <ProductEditor
                  value={product}
                  onChange={setProduct}
                  categories={data.categories}
                  approved={data.business.approved_countries}
                  onSave={(submit) => void save("product", product, submit)}
                  busy={busy}
                />
              </>
            ) : (
              <>
                <div className="mb-6 grid gap-4 sm:grid-cols-2">
                  <Field
                    label="Search products"
                    value={search}
                    onChange={setSearch}
                  />
                  <Select label="Status" value={filter} onChange={setFilter}>
                    <option value="">All statuses</option>
                    {states.map((s) => (
                      <option key={s} value={s}>
                        {statusName(s)}
                      </option>
                    ))}
                  </Select>
                </div>
                {!products.length ? (
                  <p className="py-10 text-zinc-500">
                    No products yet. Add your first product to get started.
                  </p>
                ) : (
                  <div className="divide-y divide-zinc-200">
                    {products
                      .filter(
                        (e) =>
                          (!filter || e.status === filter) &&
                          (e.draft as Product).name
                            .toLowerCase()
                            .includes(search.toLowerCase()),
                      )
                      .map((e) => (
                        <div
                          key={e.id}
                          className="flex flex-wrap items-center justify-between gap-4 py-5"
                        >
                          <div>
                            <h3 className="font-semibold">
                              {(e.draft as Product).name || "Untitled product"}
                            </h3>
                            <p className="mt-1 text-sm capitalize text-zinc-500">
                              {statusName(e.status)}
                              {e.visible ? " · Live version available" : ""}
                            </p>
                          </div>
                          <div className="flex flex-wrap gap-5 text-sm text-melon-700">
                            <button
                              onClick={() => {
                                setEditing(e);
                                setProduct(e.draft as Product);
                              }}
                            >
                              Edit / preview
                            </button>
                            <button
                              disabled={busy}
                              onClick={() =>
                                void save(
                                  "product",
                                  {
                                    ...(e.draft as Product),
                                    name: `${(e.draft as Product).name} (copy)`,
                                  },
                                  false,
                                  "duplicate",
                                  e,
                                )
                              }
                            >
                              Duplicate
                            </button>
                            <button
                              disabled={busy}
                              onClick={() =>
                                void save(
                                  "product",
                                  e.draft,
                                  false,
                                  "archive",
                                  e,
                                )
                              }
                            >
                              Archive
                            </button>
                            {e.visible && (
                              <a
                                href={`/marketplace/product/${e.slug}?country=${data.business.approved_countries[0]}`}
                                target="_blank"
                                rel="noreferrer"
                              >
                                Public page
                              </a>
                            )}
                          </div>
                        </div>
                      ))}
                  </div>
                )}
              </>
            ))}
          {section === "Storefront" && (
            <>
              <p className="mb-5 text-sm text-zinc-500">
                {record
                  ? `${statusName(record.status)} · ${record.note}`
                  : "Create your storefront for review."}
              </p>
              <div className="mb-6 flex flex-wrap gap-5">
                <button
                  className="text-melon-700 underline"
                  onClick={() => setPreview(!preview)}
                >
                  {preview ? "Edit storefront" : "Preview storefront"}
                </button>
                {storefront?.visible && (
                  <a
                    className="text-melon-700 underline"
                    target="_blank"
                    rel="noreferrer"
                    href={`/marketplace/brand/${storefront.slug}`}
                  >
                    Open published storefront
                  </a>
                )}
              </div>
              {preview ? (
                <>
                  <PublicView kind="storefront" payload={store} preview />
                  <h3 className="mt-10 text-xl font-semibold">Products</h3>
                  <div className="mt-6 grid gap-6 sm:grid-cols-3">
                    {[...new Set([...store.featured, ...store.products])]
                      .map((id) => products.find((p) => p.id === id))
                      .filter((p): p is Entry => !!p)
                      .map((p) => (
                        <button
                          key={p.id}
                          className="text-left"
                          onClick={() => {
                            navigate("Products");
                            setEditing(p);
                            setProduct(p.draft as Product);
                          }}
                        >
                          {(p.draft as Product).images[0] && (
                            <img
                              src={`/api/marketplace/media/${(p.draft as Product).images[0]}`}
                              alt={(p.draft as Product).name}
                              className="mb-4 h-40 w-full object-contain"
                            />
                          )}
                          <span className="font-semibold">
                            {(p.draft as Product).name}
                          </span>
                          <span className="mt-2 block text-xs capitalize text-zinc-500">
                            {statusName(p.status)}
                          </span>
                        </button>
                      ))}
                  </div>
                </>
              ) : (
                <div className="space-y-6">
                  <Field
                    label="Public business name"
                    value={store.name}
                    onChange={(v) => setStore({ ...store, name: v })}
                  />
                  <Field
                    label="Description"
                    value={store.description}
                    onChange={(v) => setStore({ ...store, description: v })}
                    multiline
                  />
                  <Field
                    label="About the business"
                    value={store.about}
                    onChange={(v) => setStore({ ...store, about: v })}
                    multiline
                  />
                  <Field
                    label="Public location (do not enter a private address)"
                    value={store.publicLocation}
                    onChange={(v) => setStore({ ...store, publicLocation: v })}
                  />
                  <Field
                    label="Website"
                    value={store.website}
                    onChange={(v) => setStore({ ...store, website: v })}
                  />
                  <Field
                    label="Social links (one HTTPS link per line)"
                    value={store.social.join("\n")}
                    onChange={(v) =>
                      setStore({ ...store, social: v.split("\n") })
                    }
                    multiline
                  />
                  <h3 className="font-medium">Business logo</h3>
                  <Images
                    max={1}
                    ids={store.logo ? [store.logo] : []}
                    onChange={(v) => setStore({ ...store, logo: v[0] ?? null })}
                  />
                  <h3 className="font-medium">Storefront banner</h3>
                  <Images
                    max={1}
                    ids={store.banner ? [store.banner] : []}
                    onChange={(v) =>
                      setStore({ ...store, banner: v[0] ?? null })
                    }
                  />
                </div>
              )}
              <div className="mt-8 flex flex-wrap gap-5">
                <button
                  className="text-melon-700 underline"
                  disabled={busy}
                  onClick={() => void save("storefront", store)}
                >
                  Save draft
                </button>
                <button
                  className={primary}
                  disabled={busy}
                  onClick={() => void save("storefront", store, true)}
                >
                  Submit storefront for approval
                </button>
              </div>
            </>
          )}
          {section === "Business Profile" && profile && (
            <>
              <p className="mb-6 text-sm leading-6 text-zinc-500">
                Representative, contact details and address are private
                administrative information. Public details are managed
                separately in Storefront. Identity, certifications and countries
                served require review.
              </p>
              <div className="grid gap-5 sm:grid-cols-2">
                {(
                  [
                    ["businessName", "Business name"],
                    ["representativeName", "Representative name (private)"],
                    ["position", "Position (private)"],
                    ["email", "Contact email (private)"],
                    ["phone", "Phone (private)"],
                    ["address", "Business address (private)"],
                    ["address2", "Address line 2 (private)"],
                    ["city", "City (private)"],
                    ["region", "Region (private)"],
                    ["postalCode", "Postal code (private)"],
                    ["website", "Website"],
                    ["social", "Social links"],
                    ["description", "Business description"],
                  ] as const
                ).map(([key, label]) => (
                  <Field
                    key={key}
                    label={label}
                    value={profile[key]}
                    onChange={(v) => setProfile({ ...profile, [key]: v })}
                    multiline={["description", "social"].includes(key)}
                  />
                ))}
                <Select
                  label="Business type"
                  value={profile.businessType}
                  onChange={(v) =>
                    setProfile({
                      ...profile,
                      businessType: v as ApplicationInput["businessType"],
                    })
                  }
                >
                  <option value="Farm">Farm</option>
                  <option value="Small business">Small business</option>
                </Select>
              </div>
              <h3 className="mt-7 mb-4 font-medium">Business logo</h3>
              <Images
                max={1}
                ids={profile.logo ? [profile.logo] : []}
                onChange={(v) => setProfile({ ...profile, logo: v[0] ?? null })}
              />
              <h3 className="mt-7 mb-4 font-medium">
                Countries served (approval required)
              </h3>
              <div className="flex gap-6">
                {(["CA", "US"] as const).map((c) => (
                  <Check
                    key={c}
                    label={c === "CA" ? "Canada" : "United States"}
                    checked={profile.shipsTo.includes(c)}
                    onChange={(v) =>
                      setProfile({
                        ...profile,
                        shipsTo: v
                          ? [...profile.shipsTo, c]
                          : profile.shipsTo.filter((x) => x !== c),
                      })
                    }
                  />
                ))}
              </div>
              <Field
                label="Other certification details"
                value={profile.otherCertification}
                onChange={(v) =>
                  setProfile({ ...profile, otherCertification: v })
                }
              />
              <h3 className="mt-7 mb-4 font-medium">
                Certifications (self-reported)
              </h3>
              <div className="grid gap-4 sm:grid-cols-2">
                {(
                  [
                    "Organic",
                    "Halal",
                    "Kosher",
                    "Non-GMO",
                    "Gluten-free",
                    "Other",
                  ] as ApplicationInput["certifications"]
                ).map((c) => (
                  <Check
                    key={c}
                    label={c}
                    checked={profile.certifications.includes(c)}
                    onChange={(v) =>
                      setProfile({
                        ...profile,
                        certifications: v
                          ? [...profile.certifications, c]
                          : profile.certifications.filter((x) => x !== c),
                      })
                    }
                  />
                ))}
              </div>
              <div className="mt-8 flex gap-5">
                <button
                  className="text-melon-700 underline"
                  disabled={busy}
                  onClick={() => void save("profile", profile)}
                >
                  Save draft
                </button>
                <button
                  className={primary}
                  disabled={busy}
                  onClick={() => void save("profile", profile, true)}
                >
                  Submit profile for review
                </button>
              </div>
            </>
          )}
          {["Orders", "Payment Account"].includes(section) && (
            <div className="border-t border-zinc-200 py-10">
              <p className="text-melon-700">Coming soon</p>
              <p className="mt-3 text-zinc-600">
                {section === "Orders"
                  ? "Orders will appear here when purchasing opens."
                  : "Payment accounts will be available when commercial purchasing opens."}
              </p>
            </div>
          )}
          {section === "Analytics" && (
            <>
              <p className="mb-7 text-sm text-zinc-500">
                Recorded marketplace activity only. No customer identities are
                shared.
              </p>
              {!data.activity.length ? (
                <p className="py-8 text-zinc-500">
                  No activity yet. Views and interest will appear after your
                  listings are published and visited.
                </p>
              ) : (
                <>
                  <div className="grid gap-6 sm:grid-cols-2">
                    {["CA", "US"].map((c) => (
                      <div key={c}>
                        <h3 className="font-semibold">
                          {c === "CA" ? "Canada" : "United States"}
                        </h3>
                        <p className="mt-3">
                          {data.activity
                            .filter((a) => a.country === c)
                            .reduce((n, a) => n + Number(a.views), 0)}{" "}
                          views ·{" "}
                          {data.activity
                            .filter((a) => a.country === c)
                            .reduce((n, a) => n + Number(a.interest), 0)}{" "}
                          interest actions
                        </p>
                      </div>
                    ))}
                  </div>
                  <h3 className="mt-8 mb-4 font-semibold">
                    Most viewed products
                  </h3>
                  {products
                    .map((p) => ({
                      p,
                      views: data.activity
                        .filter((a) => a.entry_id === p.id)
                        .reduce((n, a) => n + Number(a.views), 0),
                    }))
                    .sort((a, b) => b.views - a.views)
                    .map(({ p, views }) => (
                      <p key={p.id} className="border-b border-zinc-200 py-3">
                        {(p.draft as Product).name}: {views} views
                      </p>
                    ))}
                </>
              )}
            </>
          )}
          {section === "Membership" && (
            <div className="max-w-2xl space-y-5 leading-7">
              <p className="font-semibold text-melon-700">
                {membershipLabel(data.membership, now)}
              </p>
              <p>
                Your first three months begin on commercial launch or business
                approval, whichever is later. No credit card, subscription or
                automatic paid enrollment.
              </p>
              {data.membership?.free_starts_at && (
                <p>
                  Free until{" "}
                  {new Date(
                    data.membership.extension_until ??
                      data.membership.free_expires_at!,
                  ).toLocaleDateString("en-CA")}
                  .
                </p>
              )}
              <p>
                Planned pricing: $4.99 monthly or $34.99 annually afterward. Country-specific
                pricing remains subject to approval.
              </p>
              <p>
                Planned commission: 2% on product sales, excluding taxes and shipping. No
                setup fees, no additional listing fees, unlimited products.
              </p>
              <p className="text-sm text-zinc-500">
                No payments are collected during this phase.
              </p>
            </div>
          )}
          {section === "Settings" && (
            <div className="space-y-5">
              <h3 className="font-semibold">Account security</h3>
              <a
                className="text-melon-700 underline"
                href={demo ? "/?view=reset" : "/seller/reset-password"}
              >
                Change password
              </a>
              <p className="text-sm text-zinc-500">
                Business information and country changes are reviewed through
                Business Profile.
              </p>
            </div>
          )}
          {section === "Help & Support" && (
            <div className="max-w-2xl space-y-5 leading-7">
              <p>Need help with your application, products or storefront?</p>
              <a
                href="mailto:support@themelon.app"
                className="text-melon-700 underline"
              >
                Contact Melon support
              </a>
              <p>
                Save a draft at any time. Submit completed listings for review.
                Decisions and correction requests appear beside the listing
                status. Published versions remain visible while edits are
                reviewed.
              </p>
            </div>
          )}
        </main>
      </div>
    </div>
  );
}
