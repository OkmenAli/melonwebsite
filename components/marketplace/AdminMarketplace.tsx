"use client";
import { useEffect, useState, type FormEvent } from "react";
import { AdminDashboard } from "../waitlist/Admin";
import {
  canTransition,
  statuses,
  type ApplicationInput,
} from "../../lib/marketplace/phase1";
import { control, primary } from "./AuthForm";
import AdminCatalog, { catalogTabs } from "./catalog/AdminCatalog";
type Row = {
  id: string;
  version: number;
  status: string;
  country: string;
  details: ApplicationInput;
  created_at: string;
  review_message: string;
  logo_path: string | null;
};
type Setting = {
  country: string;
  currency: string;
  monthly_minor: number | null;
  annual_minor: number | null;
  commission_bps: number;
  free_months: number;
  launch_at: string | null;
};
type Data = {
  applications: Row[];
  settings: Setting[];
  total: number;
  page: number;
  totals?: Record<string, number>;
};
const tabs = [
  "Overview",
  "Business applications",
  "Approved businesses",
  "Customer waitlist",
  "Marketplace settings",
  ...catalogTabs,
];
export default function AdminMarketplace({ enabled }: { enabled: boolean }) {
  const [tab, setTab] = useState("Customer waitlist");
  const [data, setData] = useState<Data | null>(null);
  const [query, setQuery] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [revision, setRevision] = useState(0);
  const [selected, setSelected] = useState<Row | null>(null);
  const [message, setMessage] = useState("");
  useEffect(() => {
    if (tab === "Customer waitlist" || catalogTabs.includes(tab) || !enabled)
      return;
    const c = new AbortController();
    const p = new URLSearchParams(query);
    if (tab === "Approved businesses") p.set("status", "approved");
    fetch(`/api/admin/marketplace?${p}`, {
      signal: c.signal,
      cache: "no-store",
    })
      .then(async (r) => {
        const v = await r.json();
        if (!r.ok) throw new Error(v.error);
        setData(v);
      })
      .catch((e) => {
        if (e.name !== "AbortError") setError(e.message);
      })
      .finally(() => {
        if (!c.signal.aborted) setBusy(false);
      });
    return () => c.abort();
  }, [tab, query, revision, enabled]);
  async function mutate(value: unknown) {
    setBusy(true);
    setError("");
    setMessage("");
    try {
      const r = await fetch("/api/admin/marketplace", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(value),
      });
      const v = await r.json();
      if (!r.ok) throw new Error(v.error);
      setSelected(null);
      setMessage("Changes saved.");
      setRevision((n) => n + 1);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Unable to save.");
    } finally {
      setBusy(false);
    }
  }
  function filter(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setBusy(true);
    setError("");
    setQuery(
      new URLSearchParams(
        Object.fromEntries(new FormData(e.currentTarget)) as Record<
          string,
          string
        >,
      ).toString(),
    );
  }
  return (
    <>
      <nav
        aria-label="Marketplace administration"
        className="mb-8 flex flex-wrap gap-5 border-b border-zinc-200 pb-4"
      >
        {tabs.map((t) => (
          <button
            key={t}
            aria-current={t === tab ? "page" : undefined}
            className={
              t === tab ? "font-semibold text-melon-700" : "text-zinc-600"
            }
            onClick={() => {
              if (t !== tab) {
                setBusy(enabled && t !== "Customer waitlist");
                setError("");
                setData(null);
              }
              setTab(t);
              setQuery("");
              setSelected(null);
              setMessage("");
            }}
          >
            {t}
          </button>
        ))}
      </nav>
      {enabled && catalogTabs.includes(tab) ? (
        <AdminCatalog key={tab} tab={tab} />
      ) : tab === "Customer waitlist" ? (
        <AdminDashboard />
      ) : !enabled ? (
        <p role="status">
          Seller administration will be available after the Phase 1 migration
          and launch checks are approved.
        </p>
      ) : (
        <>
          <h1 className="text-3xl font-semibold">{tab}</h1>
          {tab === "Overview" && (
            <>
              <dl className="mt-8 grid grid-cols-2 gap-6 border-y border-zinc-200 py-6 sm:grid-cols-4">
                {Object.entries(data?.totals ?? {}).map(([label, count]) => (
                  <div key={label}>
                    <dt className="text-sm capitalize text-zinc-600">
                      {label.replaceAll("_", " ")}
                    </dt>
                    <dd className="mt-2 text-2xl font-semibold">{count}</dd>
                  </div>
                ))}
              </dl>
              <AdminCatalog tab="Overview" />
            </>
          )}
          {error && (
            <p role="alert" className="my-5 text-red-700">
              {error}
            </p>
          )}
          {message && (
            <p role="status" className="my-5 text-melon-700">
              {message}
            </p>
          )}
          {busy && (
            <p role="status" className="my-5">
              Loading...
            </p>
          )}
          {tab === "Marketplace settings" ? (
            <div className="mt-8 grid gap-10 md:grid-cols-2">
              {data?.settings.map((s) => (
                <form
                  key={`${s.country}-${revision}`}
                  onSubmit={(e) => {
                    e.preventDefault();
                    const f = new FormData(e.currentTarget);
                    const amount = (key: string) =>
                      f.get(key) === ""
                        ? null
                        : Math.round(Number(f.get(key)) * 100);
                    void mutate({
                      action: "settings",
                      settings: {
                        country: s.country,
                        monthly_minor: amount("monthly"),
                        annual_minor: amount("annual"),
                        commission_bps: Math.round(
                          Number(f.get("commission")) * 100,
                        ),
                        free_months: Number(f.get("months")),
                        launch_at: f.get("launch")
                          ? new Date(
                              `${String(f.get("launch"))}Z`,
                            ).toISOString()
                          : null,
                      },
                    });
                  }}
                  className="space-y-4"
                >
                  <h2 className="text-xl font-semibold">
                    {s.country === "CA" ? "Canada" : "United States"} /{" "}
                    {s.currency}
                  </h2>
                  <p className="text-sm text-zinc-600">
                    Draft prices only. Saving does not enable billing or approve
                    prices.
                  </p>
                  {[
                    [
                      "monthly",
                      "Monthly membership",
                      s.monthly_minor === null ? "" : s.monthly_minor / 100,
                    ],
                    [
                      "annual",
                      "Annual membership",
                      s.annual_minor === null ? "" : s.annual_minor / 100,
                    ],
                    [
                      "commission",
                      "Sales commission (%)",
                      s.commission_bps / 100,
                    ],
                    ["months", "Free membership (months)", s.free_months],
                  ].map(([key, label, value]) => (
                    <label className="block" key={key}>
                      {label}
                      <input
                        name={String(key)}
                        type="number"
                        min="0"
                        max={
                          key === "commission"
                            ? 100
                            : key === "months"
                              ? 36
                              : 100000
                        }
                        step={key === "months" ? 1 : 0.01}
                        defaultValue={value}
                        className={control}
                        required={key === "commission" || key === "months"}
                      />
                    </label>
                  ))}
                  <label className="block">
                    Commercial launch date (UTC, optional)
                    <input
                      type="datetime-local"
                      name="launch"
                      defaultValue={s.launch_at?.slice(0, 16) ?? ""}
                      className={control}
                    />
                  </label>
                  <button disabled={busy} className={primary}>
                    Save {s.currency} settings
                  </button>
                </form>
              ))}
            </div>
          ) : (
            <>
              <form
                onSubmit={filter}
                className="my-6 flex flex-wrap items-end gap-4"
              >
                <label>
                  Country
                  <select name="country" className={control}>
                    <option value="">All countries</option>
                    <option value="CA">Canada</option>
                    <option value="US">United States</option>
                  </select>
                </label>
                {tab === "Approved businesses" && (
                  <label>
                    Countries served
                    <select name="served" className={control}>
                      <option value="">All approved markets</option>
                      <option value="CA">Canada</option>
                      <option value="US">United States</option>
                      <option value="both">Both</option>
                    </select>
                  </label>
                )}
                {tab !== "Approved businesses" && (
                  <label>
                    Status
                    <select name="status" className={control}>
                      <option value="">All statuses</option>
                      {statuses.map((s) => (
                        <option key={s} value={s}>
                          {s.replaceAll("_", " ")}
                        </option>
                      ))}
                    </select>
                  </label>
                )}
                <label>
                  Business name
                  <input
                    type="search"
                    name="q"
                    maxLength={160}
                    className={control}
                  />
                </label>
                <button className={primary} disabled={busy}>
                  Apply filters
                </button>
              </form>
              <p className="mb-5">{data?.total ?? 0} matching businesses</p>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead>
                    <tr>
                      {["Business", "Country", "Status", "Applied", ""].map(
                        (v, i) => (
                          <th key={i} className="border-b px-3 py-3">
                            {v}
                          </th>
                        ),
                      )}
                    </tr>
                  </thead>
                  <tbody>
                    {data?.applications.map((a) => (
                      <tr key={a.id}>
                        <td className="border-b px-3 py-4">
                          {a.details.businessName || "Incomplete draft"}
                        </td>
                        <td className="border-b px-3 py-4">{a.country}</td>
                        <td className="border-b px-3 py-4">
                          {a.status.replaceAll("_", " ")}
                        </td>
                        <td className="border-b px-3 py-4">
                          {new Date(a.created_at).toLocaleDateString()}
                        </td>
                        <td className="border-b px-3 py-4">
                          <button
                            className="text-melon-700 underline"
                            onClick={() => setSelected(a)}
                          >
                            Review
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              {data && (
                <div className="my-5 flex gap-5">
                  <button
                    disabled={data.page <= 1 || busy}
                    onClick={() => {
                      const p = new URLSearchParams(query);
                      p.set("page", String(data.page - 1));
                      setQuery(p.toString());
                    }}
                  >
                    Previous
                  </button>
                  <span>Page {data.page}</span>
                  <button
                    disabled={data.page * 30 >= data.total || busy}
                    onClick={() => {
                      const p = new URLSearchParams(query);
                      p.set("page", String(data.page + 1));
                      setQuery(p.toString());
                    }}
                  >
                    Next
                  </button>
                </div>
              )}
              {selected && (
                <section
                  className="mt-10 border-t border-zinc-300 pt-6"
                  aria-label="Application review"
                >
                  <h2 className="text-2xl font-semibold">
                    {selected.details.businessName}
                  </h2>
                  {selected.logo_path && (
                    <a
                      className="mt-4 inline-block text-melon-700 underline"
                      href={`/api/seller/logo?application=${selected.id}`}
                      target="_blank"
                      rel="noreferrer"
                    >
                      View private business logo
                    </a>
                  )}
                  <dl className="my-6 grid gap-4 sm:grid-cols-2">
                    {Object.entries(selected.details).map(([key, value]) => (
                      <div key={key}>
                        <dt className="text-sm capitalize text-zinc-500">
                          {key.replace(/([A-Z])/g, " $1")}
                        </dt>
                        <dd className="break-words whitespace-pre-wrap">
                          {Array.isArray(value)
                            ? value.join(", ")
                            : String(value || "-")}
                        </dd>
                      </div>
                    ))}
                  </dl>
                  <p className="text-sm text-zinc-600">
                    Certifications are self-reported, not verified by Melon.
                  </p>
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      const f = new FormData(e.currentTarget);
                      void mutate({
                        action: "review",
                        id: selected.id,
                        version: selected.version,
                        status: f.get("status"),
                        note: f.get("note"),
                      });
                    }}
                    className="mt-6 max-w-xl space-y-4"
                  >
                    <label className="block">
                      Decision
                      <select name="status" required className={control}>
                        <option value="">Choose a decision</option>
                        {statuses
                          .filter((s) => canTransition(selected.status, s))
                          .map((s) => (
                            <option key={s} value={s}>
                              {s.replaceAll("_", " ")}
                            </option>
                          ))}
                      </select>
                    </label>
                    <label className="block">
                      Message to the seller
                      <textarea
                        name="note"
                        maxLength={2000}
                        rows={4}
                        className={control}
                      />
                    </label>
                    <button
                      disabled={
                        busy ||
                        !statuses.some((s) => canTransition(selected.status, s))
                      }
                      className={primary}
                    >
                      Save decision
                    </button>
                    <button
                      type="button"
                      className="ml-5"
                      onClick={() => setSelected(null)}
                    >
                      Close review
                    </button>
                  </form>
                </section>
              )}
            </>
          )}
        </>
      )}
    </>
  );
}
