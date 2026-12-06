"use client";
import { useEffect, useState } from "react";
import Shop from "../shop/Shop";
import {
  browseSchema,
  type BrowseData,
  type PublicListing,
} from "../../../lib/marketplace/catalog/browse";
import { api } from "./Fields";
import { useCountry } from "../useCountry";
export default function DemoPublic() {
  const saved = useCountry(),
    params = new URLSearchParams(location.search),
    parts = location.pathname.split("/"),
    kind = parts[2],
    slug = parts[3];
  const raw = Object.fromEntries(params);
  delete raw.view;
  if (!raw.country) raw.country = saved || "CA";
  if (kind === "category") raw.category = slug;
  if (kind === "brand") raw.brand = slug;
  const parsed = browseSchema.safeParse(raw),
    query = parsed.success ? parsed.data : browseSchema.parse({});
  const queryKey = JSON.stringify(query);
  const [data, setData] = useState<BrowseData | null>(null),
    [entry, setEntry] = useState<PublicListing | undefined>(),
    [error, setError] = useState("");
  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const q = JSON.parse(queryKey);
        let d = await api(`/api/marketplace/browse?${new URLSearchParams(q)}`);
        let e;
        if (["product", "brand"].includes(kind)) {
          e = (
            await api(
              `/api/marketplace/catalog?slug=${encodeURIComponent(slug)}&country=${q.country}`,
            )
          ).entry;
          if (kind === "product")
            d = await api(
              `/api/marketplace/browse?${new URLSearchParams({ ...q, category: e.payload.category })}`,
            );
        }
        if (active) {
          setData(d);
          setEntry(e);
        }
      } catch (e) {
        if (active)
          setError(
            e instanceof Error ? e.message : "Could not load marketplace.",
          );
      }
    })();
    return () => {
      active = false;
    };
  }, [queryKey, kind, slug]);
  if (error)
    return (
      <main className="container-page py-20">
        <h1 className="text-2xl">Listing unavailable</h1>
        <p role="alert">{error}</p>
        <a href="/marketplace" className="underline">
          Back to marketplace
        </a>
      </main>
    );
  return data ? (
    <Shop
      data={data}
      query={
        data.categories.find((c) => c.id === query.category)?.parent_id
          ? {
              ...query,
              category: data.categories.find((c) => c.id === query.category)!
                .parent_id!,
              subcategory: query.category,
            }
          : query
      }
      entry={entry}
      demo
    />
  ) : (
    <main className="container-page py-20" role="status">
      Loading marketplace...
    </main>
  );
}
