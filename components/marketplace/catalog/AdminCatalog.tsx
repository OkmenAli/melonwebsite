"use client";
import { useEffect, useState } from "react";
import {
  type Entry,
  type Category,
  type Product,
  type Storefront,
} from "../../../lib/marketplace/catalog/model";
import { api, Field, Select, Check, statusName } from "./Fields";
import { primary } from "../AuthForm";
import PublicView from "./PublicView";
import {
  sectionNames,
  type MarketContent,
} from "../../../lib/marketplace/catalog/browse";
type Data = {
  content?: MarketContent[];
  statistics?: {
    entry_id: string;
    country: string;
    views: number;
    interest: number;
  }[];
  entries: Entry[];
  categories: Category[];
  businesses: { id: string; approved_countries: string[] }[];
  memberships: {
    business_id: string;
    free_starts_at: string | null;
    free_expires_at: string | null;
    extension_until: string | null;
  }[];
  events: {
    id: number;
    created_at: string;
    action: string;
    note: string;
    actor: string;
  }[];
};
export const catalogTabs = [
  "Marketplace content",
  "Marketplace statistics",
  "Storefronts",
  "Products",
  "Categories",
  "Memberships",
  "Activity logs",
];
export default function AdminCatalog({ tab }: { tab: string }) {
  const [data, setData] = useState<Data | null>(null),
    [selected, setSelected] = useState<Entry | null>(null),
    [error, setError] = useState(""),
    [message, setMessage] = useState(""),
    [busy, setBusy] = useState(false),
    [query, setQuery] = useState(""),
    [country, setCountry] = useState(""),
    [status, setStatus] = useState(""),
    [decision, setDecision] = useState("approve"),
    [note, setNote] = useState(""),
    [featured, setFeatured] = useState(false),
    [category, setCategory] = useState<Category>({
      id: "",
      name: "",
      parent_id: null,
      food: false,
      active: true,
      sort_order: 0,
    });
  async function load() {
    setData(await api("/api/admin/catalog"));
  }
  useEffect(() => {
    let active = true;
    api("/api/admin/catalog")
      .then((v) => {
        if (active) setData(v);
      })
      .catch((e) => {
        if (active) setError(e.message);
      });
    return () => {
      active = false;
    };
  }, []);
  async function mutate(value: unknown) {
    setBusy(true);
    setError("");
    setMessage("");
    try {
      await api("/api/admin/catalog", value);
      await load();
      setSelected(null);
      setMessage("Changes saved.");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Unable to save.");
    } finally {
      setBusy(false);
    }
  }
  if (!data)
    return <p role={error ? "alert" : "status"}>{error || "Loading..."}</p>;
  return (
    <div className="min-w-0 [overflow-wrap:anywhere]">
      <h1 className="mb-7 text-2xl font-semibold">
        {tab === "Overview" ? "Catalog overview" : tab}
      </h1>
      {tab === "Overview" && (
        <dl className="mb-8 grid grid-cols-2 gap-6 sm:grid-cols-4">
          {[
            [
              "Products",
              data.entries.filter((e) => e.kind === "product").length,
            ],
            [
              "Storefronts",
              data.entries.filter((e) => e.kind === "storefront").length,
            ],
            [
              "Awaiting review",
              data.entries.filter((e) => e.status === "pending_review").length,
            ],
            ["Published", data.entries.filter((e) => e.visible).length],
          ].map(([label, count]) => (
            <div key={label}>
              <dt className="text-sm text-zinc-500">{label}</dt>
              <dd className="mt-2 text-2xl font-semibold">{count}</dd>
            </div>
          ))}
        </dl>
      )}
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
      {tab === "Marketplace content" && (
        <div className="space-y-10">
          {data.content?.map((content) => (
            <form
              key={content.country}
              className="max-w-2xl space-y-5"
              onSubmit={(e) => {
                e.preventDefault();
                const f = new FormData(e.currentTarget);
                void mutate({
                  action: "homepage",
                  content: {
                    country: content.country,
                    enabled: f.has("enabled"),
                    title: f.get("title"),
                    description: f.get("description"),
                    sections: f.getAll("sections"),
                  },
                });
              }}
            >
              <h2 className="text-xl font-semibold">
                {content.country === "CA" ? "Canada" : "United States"}
              </h2>
              <label className="flex gap-3">
                <input
                  type="checkbox"
                  name="enabled"
                  defaultChecked={content.enabled}
                />
                Marketplace visible in this country
              </label>
              <label className="block">
                Homepage headline
                <input
                  className="mt-2 w-full rounded border p-3"
                  name="title"
                  required
                  maxLength={90}
                  defaultValue={content.title}
                />
              </label>
              <label className="block">
                Homepage description
                <textarea
                  className="mt-2 w-full rounded border p-3"
                  name="description"
                  required
                  maxLength={260}
                  defaultValue={content.description}
                />
              </label>
              <fieldset>
                <legend className="mb-3 font-semibold">Visible sections</legend>
                <div className="grid grid-cols-2 gap-3">
                  {sectionNames.map((section) => (
                    <label key={section} className="flex gap-3 capitalize">
                      <input
                        type="checkbox"
                        name="sections"
                        value={section}
                        defaultChecked={content.sections.includes(section)}
                      />
                      {section}
                    </label>
                  ))}
                </div>
              </fieldset>
              <p className="text-sm text-zinc-600">
                Feature products and businesses from their review screens. The
                customer waitlist stays active.
              </p>
              <button disabled={busy} className={primary}>
                Save homepage
              </button>
            </form>
          ))}
        </div>
      )}
      {tab === "Marketplace statistics" && (
        <>
          <p className="mb-6 text-sm text-zinc-600">
            Recorded listing views and launch-interest actions, not sales or
            unique customers. Requests are rate limited.
          </p>
          <div className="overflow-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr>
                  <th className="p-3">Listing</th>
                  <th>Country</th>
                  <th>Views</th>
                  <th>Launch interest</th>
                </tr>
              </thead>
              <tbody>
                {Object.values(
                  (data.statistics ?? []).reduce<
                    Record<
                      string,
                      {
                        entry_id: string;
                        country: string;
                        views: number;
                        interest: number;
                      }
                    >
                  >((sum, r) => {
                    const key = `${r.entry_id}:${r.country}`;
                    const old = sum[key] ?? { ...r, views: 0, interest: 0 };
                    sum[key] = {
                      ...old,
                      views: old.views + Number(r.views),
                      interest: old.interest + Number(r.interest),
                    };
                    return sum;
                  }, {}),
                ).map((r) => (
                  <tr className="border-t" key={`${r.entry_id}:${r.country}`}>
                    <td className="p-3">
                      {(
                        data.entries.find((e) => e.id === r.entry_id)
                          ?.published as Product | undefined
                      )?.name || r.entry_id}
                    </td>
                    <td>{r.country}</td>
                    <td>{r.views}</td>
                    <td>{r.interest}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {!data.statistics?.length && (
            <p className="mt-6">No activity recorded yet.</p>
          )}
        </>
      )}
      {["Products", "Storefronts"].includes(tab) && (
        <>
          <div className="mb-7 grid gap-4 sm:grid-cols-3">
            <Field label="Search listings" value={query} onChange={setQuery} />
            <Select label="Country" value={country} onChange={setCountry}>
              <option value="">All countries</option>
              <option value="CA">Canada</option>
              <option value="US">United States</option>
              <option value="both">Both</option>
            </Select>
            <Select label="Review status" value={status} onChange={setStatus}>
              <option value="">All statuses</option>
              {[
                "draft",
                "pending_review",
                "additional_information_required",
                "approved",
                "rejected",
                "published",
                "archived",
                "suspended",
              ].map((s) => (
                <option key={s} value={s}>
                  {statusName(s)}
                </option>
              ))}
            </Select>
          </div>
          <div className="divide-y divide-zinc-200">
            {data.entries
              .filter(
                (e) =>
                  (tab === "Products"
                    ? e.kind === "product"
                    : e.kind !== "product") &&
                  (!status || e.status === status) &&
                  JSON.stringify(e.draft)
                    .toLowerCase()
                    .includes(query.toLowerCase()) &&
                  (!country ||
                    (e.kind === "product"
                      ? country === "both"
                        ? (e.draft as Product).markets.filter(
                            (m) => m.available,
                          ).length === 2
                        : (e.draft as Product).markets.some(
                            (m) => m.country === country && m.available,
                          )
                      : data.businesses.some(
                          (b) =>
                            b.id === e.business_id &&
                            (country === "both"
                              ? b.approved_countries.length === 2
                              : b.approved_countries.includes(country)),
                        ))),
              )
              .map((e) => (
                <div
                  key={e.id}
                  className="flex flex-wrap justify-between gap-4 py-5"
                >
                  <div>
                    <h2 className="font-semibold">
                      {(e.draft as Product).name ||
                        (e.draft as { businessName: string }).businessName ||
                        e.kind}
                    </h2>
                    <p className="mt-1 text-sm capitalize text-zinc-500">
                      {e.kind} · {statusName(e.status)}
                      {e.visible ? " · Live" : ""}
                    </p>
                  </div>
                  {e.visible && e.kind !== "profile" && (
                    <label className="flex items-center gap-2 text-sm">
                      <input
                        type="checkbox"
                        checked={e.featured}
                        disabled={busy}
                        onChange={(event) =>
                          void mutate({
                            action: "feature",
                            id: e.id,
                            version: e.version,
                            featured: event.target.checked,
                          })
                        }
                      />
                      Featured on marketplace
                    </label>
                  )}
                  <button
                    className="text-melon-700 underline"
                    onClick={() => {
                      setSelected(e);
                      setFeatured(e.featured);
                      setNote("");
                      setDecision("approve");
                    }}
                  >
                    Review {e.kind}
                  </button>
                </div>
              ))}
          </div>
          {selected && (
            <section
              aria-label="Catalog review"
              className="mt-9 border-t-2 border-green-700 pt-8"
            >
              <div className="mb-5 flex justify-between">
                <h2 className="text-xl font-semibold">
                  Review submitted version
                </h2>
                <button
                  onClick={() => setSelected(null)}
                  aria-label="Close review"
                >
                  ×
                </button>
              </div>
              {selected.kind === "profile" ? (
                <dl className="grid gap-4 sm:grid-cols-2">
                  {Object.entries(selected.draft).map(([k, v]) => (
                    <div key={k}>
                      <dt className="text-sm font-semibold">{k}</dt>
                      <dd className="break-words text-sm text-zinc-600">
                        {Array.isArray(v) ? v.join(", ") : String(v ?? "")}
                      </dd>
                    </div>
                  ))}
                </dl>
              ) : (
                <PublicView
                  kind={selected.kind}
                  payload={selected.draft}
                  country={country === "US" ? "US" : "CA"}
                  preview
                />
              )}
              {selected.kind === "product" && (
                <section className="mt-8 border-t border-zinc-200 pt-6">
                  <h3 className="font-semibold">
                    Country pricing and inventory
                  </h3>
                  <div className="mt-4 space-y-3">
                    {(selected.draft as Product).markets.map((m) => (
                      <p key={m.country} className="text-sm">
                        {m.country} / {m.currency}:{" "}
                        {(m.price_minor / 100).toFixed(2)}
                        {m.compare_at_minor !== null
                          ? ` (compare at ${(m.compare_at_minor / 100).toFixed(2)})`
                          : ""}{" "}
                        · {m.inventory} in stock ·{" "}
                        {m.available ? "Available" : "Unavailable"}
                      </p>
                    ))}
                  </div>
                  <h3 className="mt-6 font-semibold">
                    Shipping and internal details
                  </h3>
                  <dl className="mt-4 grid gap-4 text-sm sm:grid-cols-2">
                    {[
                      ["SKU", (selected.draft as Product).sku],
                      ["Barcode", (selected.draft as Product).barcode],
                      ["Weight", (selected.draft as Product).weight],
                      ["Dimensions", (selected.draft as Product).dimensions],
                      [
                        "Shipping origin",
                        (selected.draft as Product).shippingOrigin,
                      ],
                      [
                        "Shipping requirements",
                        [
                          (selected.draft as Product).refrigerated &&
                            "Refrigerated",
                          (selected.draft as Product).frozen && "Frozen",
                          (selected.draft as Product).shelfStable &&
                            "Shelf stable",
                          (selected.draft as Product).pickup && "Local pickup",
                        ]
                          .filter(Boolean)
                          .join(", "),
                      ],
                    ].map(([label, value]) => (
                      <div key={label}>
                        <dt className="font-medium">{label}</dt>
                        <dd className="mt-1 text-zinc-500">
                          {value || "Not provided"}
                        </dd>
                      </div>
                    ))}
                  </dl>
                </section>
              )}
              <div className="mt-8 grid gap-5 sm:grid-cols-2">
                <Select
                  label="Decision"
                  value={decision}
                  onChange={setDecision}
                >
                  <option value="approve">Approve</option>
                  {selected.kind !== "profile" && (
                    <option value="publish">Approve and publish</option>
                  )}
                  <option value="reject">Reject</option>
                  <option value="corrections">Request corrections</option>
                  <option value="suspend">Suspend</option>
                  <option value="unpublish">Unpublish</option>
                </Select>
                <Check
                  label="Feature this listing"
                  checked={featured}
                  onChange={setFeatured}
                />
                <div className="sm:col-span-2">
                  <Field
                    label="Explanation for seller (required for corrections, rejection or suspension)"
                    value={note}
                    onChange={setNote}
                    multiline
                  />
                </div>
              </div>
              <button
                className={`${primary} mt-6`}
                disabled={busy}
                onClick={() =>
                  void mutate({
                    action: "review",
                    id: selected.id,
                    version: selected.version,
                    decision,
                    note,
                    featured,
                  })
                }
              >
                Save review decision
              </button>
            </section>
          )}
        </>
      )}
      {tab === "Categories" && (
        <>
          <div className="mb-8 divide-y divide-zinc-200">
            {data.categories.map((c) => (
              <div key={c.id} className="flex justify-between gap-5 py-3">
                <span>
                  {c.parent_id ? "↳ " : ""}
                  {c.name} {!c.active && "(inactive)"}
                </span>
                <button
                  className="text-melon-700 underline"
                  onClick={() => setCategory(c)}
                >
                  Edit
                </button>
              </div>
            ))}
          </div>
          <h2 className="mb-5 text-xl font-semibold">Category details</h2>
          <div className="grid gap-5 sm:grid-cols-2">
            <Field
              label="Category ID (unique, lowercase and hyphens)"
              value={category.id}
              onChange={(v) => setCategory({ ...category, id: v })}
            />
            <Field
              label="Category name"
              value={category.name}
              onChange={(v) => setCategory({ ...category, name: v })}
            />
            <Select
              label="Parent category"
              value={category.parent_id ?? ""}
              onChange={(v) =>
                setCategory({ ...category, parent_id: v || null })
              }
            >
              <option value="">Top level</option>
              {data.categories
                .filter((c) => !c.parent_id && c.id !== category.id)
                .map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
            </Select>
            <Field
              label="Display order"
              type="number"
              value={String(category.sort_order)}
              onChange={(v) =>
                setCategory({ ...category, sort_order: Number(v) })
              }
            />
            <Check
              label="Food fields required"
              checked={category.food}
              onChange={(v) => setCategory({ ...category, food: v })}
            />
            <Check
              label="Active"
              checked={category.active}
              onChange={(v) => setCategory({ ...category, active: v })}
            />
          </div>
          <button
            className={`${primary} mt-6`}
            disabled={busy}
            onClick={() => void mutate({ action: "category", category })}
          >
            Save category
          </button>
        </>
      )}
      {tab === "Memberships" && (
        <div className="space-y-8">
          {data.memberships.map((m) => (
            <form
              key={m.business_id}
              className="border-b border-zinc-200 pb-7"
              onSubmit={(e) => {
                e.preventDefault();
                const f = new FormData(e.currentTarget);
                void mutate({
                  action: "membership",
                  id: m.business_id,
                  until: new Date(String(f.get("until"))).toISOString(),
                  note: String(f.get("note")),
                });
              }}
            >
              <h2 className="font-semibold">
                {(
                  data.entries.find(
                    (e) =>
                      e.business_id === m.business_id &&
                      e.kind === "storefront",
                  )?.draft as Storefront | undefined
                )?.name || m.business_id}
              </h2>
              <p className="mt-3 text-sm">
                {m.free_starts_at
                  ? `Free until ${new Date(m.extension_until ?? m.free_expires_at!).toLocaleDateString("en-CA")}`
                  : "Pre-launch: no countdown has started."}
              </p>
              {m.free_starts_at && (
                <div className="mt-5 flex flex-wrap items-end gap-4">
                  <label className="text-sm">
                    Extend until (UTC)
                    <input
                      name="until"
                      type="date"
                      required
                      className="ml-3 border border-zinc-200 p-2"
                    />
                  </label>
                  <label className="text-sm">
                    Reason
                    <input
                      name="note"
                      required
                      maxLength={2000}
                      className="ml-3 border border-zinc-200 p-2"
                    />
                  </label>
                  <button className={primary} disabled={busy}>
                    Extend membership
                  </button>
                </div>
              )}
            </form>
          ))}
        </div>
      )}
      {tab === "Activity logs" && (
        <div className="divide-y divide-zinc-200">
          {!data.events.length && (
            <p className="text-zinc-500">No administrative activity yet.</p>
          )}
          {[...data.events]
            .sort((a, b) => b.id - a.id)
            .map((e) => (
              <div key={e.id} className="py-4">
                <p className="font-medium">{statusName(e.action)}</p>
                <p className="mt-1 break-words text-sm text-zinc-500">
                  {new Date(e.created_at).toLocaleString("en-CA")} · {e.actor}
                </p>
                <p className="mt-2 text-sm">{e.note}</p>
              </div>
            ))}
        </div>
      )}
    </div>
  );
}
