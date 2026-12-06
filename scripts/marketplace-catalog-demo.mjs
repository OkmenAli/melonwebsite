import { randomUUID } from "node:crypto";
import { shopDemo } from "./marketplace-shop-demo.mjs";
import {
  parsePayload,
  saveSchema,
  reviewSchema,
  validateProduct,
  seedCategories,
  assetIds,
  publicPayload,
} from "../lib/marketplace/catalog/model.ts";
import {
  emptyApplication,
  validateSubmission,
} from "../lib/marketplace/phase1.ts";
import { sanitizeLogo } from "../lib/marketplace/logo.ts";
// Imported only by the loopback-only standalone demo, never by a production route.
export function catalogDemo() {
  const shop = shopDemo();
  let entries, assets, categories, events, activity, business, profile;
  const reset = () => {
    shop.reset();
    entries = [];
    assets = new Map();
    categories = structuredClone(seedCategories);
    events = [];
    activity = [];
    business = {
      id: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
      status: "approved",
      approved_countries: ["CA", "US"],
    };
    profile = {
      ...emptyApplication,
      businessName: "Demo Farm",
      businessType: "Farm",
      representativeName: "Demo Seller",
      position: "Owner",
      email: "seller@example.com",
      phone: "4165550100",
      address: "123 Example Road",
      city: "Toronto",
      region: "Ontario",
      postalCode: "M5V 1A1",
      description: "Thoughtfully grown food from an independent family farm.",
      shipsTo: ["CA", "US"],
    };
  };
  reset();
  const event = (e, action, note = "") =>
    events.push({
      id: events.length + 1,
      business_id: business.id,
      entry_id: e?.id,
      actor: "Local demo",
      action,
      note,
      created_at: new Date().toISOString(),
    });
  function publicRecord(e, country) {
    if (
      !e ||
      !["CA", "US"].includes(country) ||
      !business.approved_countries.includes(country) ||
      business.status !== "approved" ||
      !shop.content.find((c) => c.country === country)?.enabled
    )
      return null;
    const p = publicPayload(e);
    if (!p) return null;
    if (
      e.kind === "product" &&
      (!p.markets.some((m) => m.country === country && m.available) ||
        !categories.some((c) => c.id === p.category && c.active) ||
        (p.subcategory &&
          !categories.some((c) => c.id === p.subcategory && c.active)))
    )
      return null;
    return {
      id: e.id,
      featured: e.featured,
      updated_at: e.updated_at,
      in_stock:
        e.kind === "product" &&
        p.markets.some(
          (m) => m.country === country && m.available && m.inventory > 0,
        ),
      business_type: profile.businessType,
      store_slug:
        entries.find((s) => s.kind === "storefront" && publicPayload(s))
          ?.slug ?? null,
      store_name:
        entries.find((s) => s.kind === "storefront" && publicPayload(s))
          ?.published?.name ??
        p.brand ??
        "",
      kind: e.kind,
      slug: e.slug,
      payload:
        e.kind === "product"
          ? {
              ...p,
              sku: "",
              shippingOrigin: "",
              weight: "",
              dimensions: "",
              markets: p.markets
                .filter((m) => m.country === country)
                .map((m) => ({ ...m, inventory: 0 })),
            }
          : p,
    };
  }
  function validate(kind, p, submit) {
    if (kind === "profile" && submit) {
      const issue = validateSubmission(p);
      if (issue) throw new Error(issue);
    }
    if (kind === "product")
      validateProduct(p, business.approved_countries, categories, submit);
    if (kind === "storefront" && submit && (!p.name || !p.description))
      throw new Error("Add a storefront name and description.");
    if (assetIds(kind, p).some((id) => !assets.has(id)))
      throw new Error("Use images uploaded by this business.");
    if (
      kind === "storefront" &&
      [...p.products, ...p.featured].some(
        (id) => !entries.some((e) => e.id === id && e.kind === "product"),
      )
    )
      throw new Error("Choose your own products.");
  }
  return {
    reset,
    async handle({ path, url, req, res, json, body, bytes }) {
      if (await shop.waitlist({ path, req, res, json, body })) return true;
      if (path === "/api/marketplace/browse") {
        const country = url.searchParams.get("country") || "CA";
        json(
          shop.browse(
            Object.fromEntries(url.searchParams),
            entries.map((e) => publicRecord(e, country)).filter(Boolean),
            categories,
          ),
        );
        return true;
      }
      if (path === "/api/seller/catalog/media") {
        if (req.method !== "POST") {
          json({ error: "Use POST." }, 405);
          return true;
        }
        const png = await sanitizeLogo(bytes, req.headers["content-type"]);
        const id = randomUUID();
        assets.set(id, png);
        json({ id });
        return true;
      }
      if (path.startsWith("/api/marketplace/media/")) {
        const image =
          assets.get(path.split("/").pop()) ||
          shop.photos.get(path.split("/").pop());
        if (!image) json({ error: "Image unavailable." }, 404);
        else {
          res.setHeader(
            "Content-Type",
            shop.photos.has(path.split("/").pop()) ? "image/jpeg" : "image/png",
          );
          res.end(image);
        }
        return true;
      }
      if (path === "/api/seller/catalog") {
        if (req.method === "GET") {
          json({
            entries,
            categories,
            business,
            profile,
            membership: null,
            activity,
          });
          return true;
        }
        const v = saveSchema.parse(body);
        let e = v.id
          ? entries.find((x) => x.id === v.id && x.kind === v.kind)
          : null;
        if (v.id && (!e || e.version !== v.version))
          throw new Error("This record changed. Reload before saving.");
        if (e?.status === "suspended")
          throw new Error("An administrator suspended this record.");
        if (v.action === "archive") {
          if (!e) throw new Error("Record not found.");
          e.visible = false;
          e.status = "archived";
          e.version++;
          event(e, "archive");
          json({ entry: e });
          return true;
        }
        const p = parsePayload(v.kind, v.payload);
        validate(v.kind, p, v.action === "submit");
        if (!e || v.action === "duplicate") {
          if (v.action === "duplicate" && v.kind !== "product")
            throw new Error("Only products can be duplicated.");
          if (v.kind !== "product" && entries.some((x) => x.kind === v.kind))
            throw new Error("Reload the existing record.");
          const id = randomUUID();
          e = {
            id,
            business_id: business.id,
            kind: v.kind,
            slug: `${v.kind}-${id}`,
            draft: p,
            published: null,
            status: "draft",
            visible: false,
            version: 1,
            note: "",
            featured: false,
            updated_at: new Date().toISOString(),
          };
          entries.unshift(e);
        }
        e.draft = structuredClone(p);
        e.status = v.action === "submit" ? "pending_review" : "draft";
        e.version++;
        event(e, v.action);
        json({ entry: e });
        return true;
      }
      if (path === "/api/admin/catalog") {
        if (req.method === "GET") {
          json({
            entries,
            categories,
            businesses: [business],
            memberships: [
              {
                business_id: business.id,
                free_starts_at: null,
                free_expires_at: null,
                extension_until: null,
              },
            ],
            events,
            content: shop.content,
            statistics: activity,
          });
          return true;
        }
        if (body.action === "feature") {
          const e = entries.find(
            (e) =>
              e.id === body.id &&
              e.version === body.version &&
              e.visible &&
              e.kind !== "profile",
          );
          if (!e || typeof body.featured !== "boolean")
            throw new Error("Refresh the published listing before updating.");
          e.featured = body.featured;
          e.version++;
          event(e, body.featured ? "feature" : "unfeature");
        } else if (body.action === "homepage") {
          shop.saveContent(body.content);
        } else if (body.action === "review") {
          const v = reviewSchema.parse(body),
            e = entries.find((e) => e.id === v.id);
          if (!e || e.version !== v.version)
            throw new Error("Refresh before reviewing.");
          if (["approve", "publish"].includes(v.decision)) {
            if (!["pending_review", "approved"].includes(e.status))
              throw new Error("Review submitted changes first.");
            validate(e.kind, e.draft, true);
            if (e.kind === "profile" && v.decision === "publish")
              throw new Error("Profiles are private.");
            e.published = structuredClone(e.draft);
            if (e.kind === "profile")
              business.approved_countries = [...e.draft.shipsTo];
          }
          e.status = {
            approve: "approved",
            publish: "published",
            reject: "rejected",
            corrections: "additional_information_required",
            suspend: "suspended",
            unpublish: "approved",
          }[v.decision];
          if (v.decision === "publish") e.visible = true;
          if (["suspend", "unpublish"].includes(v.decision)) e.visible = false;
          e.note = v.note;
          e.featured = v.featured;
          e.version++;
          event(e, v.decision, v.note);
        } else if (body.action === "category") {
          const c = body.category;
          if (
            !/^[a-z0-9-]{1,100}$/.test(c.id) ||
            !c.name?.trim() ||
            !Number.isInteger(c.sort_order)
          )
            throw new Error("Check category details.");
          if (
            c.parent_id &&
            (c.parent_id === c.id ||
              !categories.some((x) => x.id === c.parent_id && !x.parent_id) ||
              categories.some((x) => x.parent_id === c.id))
          )
            throw new Error("Choose a top-level parent.");
          categories = [...categories.filter((x) => x.id !== c.id), c].sort(
            (a, b) => a.sort_order - b.sort_order,
          );
          event(null, "category_update", c.id);
        } else throw new Error("Membership countdown has not started.");
        json({ ok: true });
        return true;
      }
      if (path === "/api/marketplace/catalog") {
        const country = url.searchParams.get("country") || "CA";
        const e = entries.find((x) => x.slug === url.searchParams.get("slug")),
          entry =
            publicRecord(e, country) ||
            shop
              .samples(country, categories)
              .find((r) => r.slug === url.searchParams.get("slug"));
        if (!entry) {
          json(
            { error: "This listing is not available in this country." },
            404,
          );
          return true;
        }
        const products =
          e?.kind === "storefront"
            ? [...new Set([...e.published.featured, ...e.published.products])]
                .map((id) =>
                  publicRecord(
                    entries.find((x) => x.id === id),
                    country,
                  ),
                )
                .filter(Boolean)
            : [];
        json({ entry, products });
        return true;
      }
      if (path === "/api/marketplace/activity") {
        if (req.method !== "POST") {
          json({ error: "Use POST." }, 405);
          return true;
        }
        const entry =
          publicRecord(
            entries.find((x) => x.slug === body.slug),
            body.country,
          ) || shop.samples(body.country, categories).find((r) => r.slug === body.slug);
        if (!entry) throw new Error("Listing unavailable.");
        let row = activity.find(
          (x) => x.entry_id === entry.id && x.country === body.country,
        );
        if (!row) {
          row = {
            entry_id: entry.id,
            country: body.country,
            views: 0,
            interest: 0,
          };
          activity.push(row);
        }
        if (body.interest) row.interest++;
        else row.views++;
        json({ ok: true });
        return true;
      }
      return false;
    },
  };
}
