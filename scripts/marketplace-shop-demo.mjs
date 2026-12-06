import {
  browseSchema,
  defaultContent,
  contentSchema,
} from "../lib/marketplace/catalog/browse.ts";
import {
  signupSchema,
  consentText,
  consentVersion,
  csv,
} from "../lib/waitlist/model.ts";
import { randomUUID } from "node:crypto";
// This module belongs only to the loopback demo. No production imports or secrets.
export function shopDemo() {
  const photos = new Map();
  let records, content, registrations, challenges;
  function reset() {
    registrations = [];
    challenges = new Set();
    content = [defaultContent("CA"), defaultContent("US")];
    records = [];
  }
  reset();
  const visible = (r, c) =>
    content.find((x) => x.country === c)?.enabled &&
    (r.kind === "storefront" ||
      r.payload.markets.some((m) => m.country === c && m.available));
  function samples(c, categories) {
    return records
      .filter((r) => visible(r, c))
      .filter(r=>r.kind!=="product"||!categories||(categories.some(c=>c.id===r.payload.category&&c.active&&!c.parent_id)&&(!r.payload.subcategory||categories.some(c=>c.id===r.payload.subcategory&&c.active&&c.parent_id===r.payload.category))))
      .map((r) => ({
        ...r,
        payload:
          r.kind === "product"
            ? {
                ...r.payload,
                markets: r.payload.markets
                  .filter((m) => m.country === c)
                  .map((m) => ({ ...m, inventory: 0 })),
              }
            : r.payload,
      }));
  }
  function browse(raw, live, categories) {
    const q = browseSchema.parse(raw),
      rows = [...samples(q.country, categories), ...live].filter(
        (r) => content.find((x) => x.country === q.country)?.enabled,
      ),
      products = rows.filter((r) => r.kind === "product");
    const selected = categories.find((c) => c.id === q.category);
    if (selected?.parent_id) {
      q.subcategory = selected.id;
      q.category = selected.parent_id;
    }
    let filtered = products.filter((r) => {
      const p = r.payload,
        price = p.markets[0].price_minor / 100,
        terms = [
          p.name,
          p.brand,
          p.description,
          p.ingredients,
          r.store_name,
          ...categories
            .filter((c) => [p.category, p.subcategory].includes(c.id))
            .map((c) => c.name),
        ]
          .join(" ")
          .toLowerCase();
      return (
        (!q.category || p.category === q.category) &&
        (!q.subcategory || p.subcategory === q.subcategory) &&
        (!q.brand || r.store_slug === q.brand) &&
        (!q.claim || p.claims.includes(q.claim)) &&
        (!q.available || r.in_stock === (q.available === "in_stock")) &&
        (!q.producer ||
          (q.producer === "farm"
            ? ["Farm", "Ranch"].includes(r.business_type)
            : r.business_type === "Small business")) &&
        price >= q.min &&
        price <= q.max &&
        q.q
          .toLowerCase()
          .split(/\s+/)
          .every((t) => terms.includes(t))
      );
    });
    filtered.sort((a, b) =>
      q.sort === "price_asc"
        ? a.payload.markets[0].price_minor - b.payload.markets[0].price_minor
        : q.sort === "price_desc"
          ? b.payload.markets[0].price_minor - a.payload.markets[0].price_minor
          : b.updated_at.localeCompare(a.updated_at),
    );
    return {
      products: filtered.slice((q.page - 1) * 24, q.page * 24),
      total: filtered.length,
      categories: categories.filter((c) => c.active),
      featured: products
        .filter((r) =>
          q.brand
            ? r.store_slug === q.brand &&
              rows
                .find((s) => s.kind === "storefront" && s.slug === q.brand)
                ?.payload.featured.includes(r.id)
            : r.featured,
        )
        .slice(0, 12),
      recent: products
        .filter((r) => !q.category || r.payload.category === q.category)
        .sort((a, b) => b.updated_at.localeCompare(a.updated_at))
        .slice(0, 4),
      businesses: rows
        .filter(
          (r) =>
            r.kind === "storefront" &&
            (q.q
              ? `${r.payload.name} ${r.payload.description}`
                  .toLowerCase()
                  .includes(q.q.toLowerCase())
              : r.featured),
        )
        .slice(0, 4),
      producers: rows
        .filter(
          (r) =>
            r.kind === "storefront" &&
            ["Farm", "Ranch", "Small business"].includes(r.business_type),
        )
        .slice(0, 4),
      claims: [
        ...new Set(
          products
            .filter((r) => !q.category || r.payload.category === q.category)
            .flatMap((r) => r.payload.claims),
        ),
      ].sort(),
      content: content.find((c) => c.country === q.country),
    };
  }
  return {
    reset,
    samples,
    browse,
    photos,
    get content() {
      return content;
    },
    saveContent: (v) => {
      const parsed = contentSchema.parse(v);
      content = content.map((c) => (c.country === parsed.country ? parsed : c));
    },
    async waitlist({ path, req, json, body, res }) {
      if (path === "/api/marketplace-waitlist") {
        if (req.method === "GET") {
          const challenge = randomUUID();
          challenges.add(challenge);
          json({ challenge });
          return true;
        }
        const parsed = signupSchema.safeParse(body);
        if (!parsed.success || !challenges.delete(body.challenge)) {
          json(
            { error: "Check your email, country and consent, then try again." },
            422,
          );
          return true;
        }
        const v = parsed.data;
        let record = registrations.find((r) => r.email === v.email);
        if (!record) {
          record = {
            ...v,
            id: randomUUID(),
            businessName: v.role === "seller" ? v.businessName : "",
            category: v.role === "seller" ? v.category : "",
            businessLink: v.role === "seller" ? v.businessLink : "",
            signupAt: new Date().toISOString(),
            consentAt: new Date().toISOString(),
            consentText,
            consentVersion,
            unsubscribedAt: null,
            token: randomUUID(),
          };
          registrations.push(record);
        }
        json({
          message: record.unsubscribedAt
            ? "This address is unsubscribed; your preference has been preserved."
            : "You're on the list! We'll let you know when Melon Marketplace launches.",
          unsubscribeToken: record.token,
        });
        return true;
      }
      if (path === "/api/marketplace-waitlist/unsubscribe") {
        const r = registrations.find((r) => r.token === body.token);
        if (!r) {
          json({ error: "Invalid preference link." }, 400);
          return true;
        }
        r.unsubscribedAt = new Date().toISOString();
        json({ message: "You have been unsubscribed." });
        return true;
      }
      if (path === "/api/admin/marketplace-waitlist") {
        json({
          records: registrations.map(({ token: _, ...r }) => r),
          total: registrations.length,
          page: 1,
          totals: {
            all: registrations.length,
            buyer: registrations.filter((r) => r.role === "buyer").length,
            seller: registrations.filter((r) => r.role === "seller").length,
          },
        });
        return true;
      }
      if (path === "/api/admin/marketplace-waitlist/export") {
        res.setHeader("Content-Type", "text/csv");
        res.end(csv(registrations));
        return true;
      }
      return false;
    },
  };
}
