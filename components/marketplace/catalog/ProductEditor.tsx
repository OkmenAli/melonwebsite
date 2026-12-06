"use client";
import { useState } from "react";
import {
  type Product,
  type Category,
  minorUnits,
} from "../../../lib/marketplace/catalog/model";
import { primary, control } from "../AuthForm";
import { Field, Select, Check, Images } from "./Fields";
import PublicView from "./PublicView";
const steps = [
  "Basic information",
  "Images",
  "Product details",
  "Pricing & availability",
  "Shipping",
  "Review",
];
export default function ProductEditor({
  value,
  onChange,
  categories,
  approved,
  onSave,
  busy,
}: {
  value: Product;
  onChange: (v: Product) => void;
  categories: Category[];
  approved: string[];
  onSave: (submit: boolean) => void;
  busy: boolean;
}) {
  const [step, setStep] = useState(0),
    [country, setCountry] = useState("CA");
  const update = <K extends keyof Product>(key: K, v: Product[K]) =>
    onChange({ ...value, [key]: v });
  const field = (key: keyof Product, label: string, multiline = false) => (
    <Field
      key={key}
      label={label}
      value={String(value[key])}
      onChange={(v) => update(key, v as never)}
      multiline={multiline}
    />
  );
  const food = categories.find((c) => c.id === value.category)?.food;
  return (
    <div>
      <nav
        aria-label="Product steps"
        className="mb-8 flex flex-wrap gap-x-6 gap-y-3 border-b border-zinc-200 pb-5"
      >
        {steps.map((s, i) => (
          <button
            key={s}
            type="button"
            aria-current={i === step ? "step" : undefined}
            className={`text-sm ${i === step ? "font-semibold text-melon-700" : "text-zinc-500"}`}
            onClick={() => setStep(i)}
          >
            {i + 1}. {s}
          </button>
        ))}
      </nav>
      <h3 className="mb-6 text-xl font-semibold">{steps[step]}</h3>
      {step === 0 && (
        <div className="grid gap-5 sm:grid-cols-2">
          {field("name", "Product name *")}
          {field("brand", "Brand *")}
          <Select
            label="Category *"
            value={value.category}
            onChange={(v) =>
              onChange({ ...value, category: v, subcategory: "" })
            }
          >
            <option value="">Choose category</option>
            {categories
              .filter((c) => !c.parent_id && c.active)
              .map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
          </Select>
          <Select
            label="Subcategory"
            value={value.subcategory}
            onChange={(v) => update("subcategory", v)}
          >
            <option value="">None</option>
            {categories
              .filter((c) => c.parent_id === value.category && c.active)
              .map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
          </Select>
          <div className="sm:col-span-2">
            {field("description", "Description *", true)}
          </div>
          {field("size", "Size / net quantity *")}
          {field("barcode", "Barcode / UPC")}
          {field("sku", "SKU")}
        </div>
      )}
      {step === 1 && (
        <Images max={3} ids={value.images} onChange={(v) => update("images", v)} />
      )}
      {step === 2 && (
        <div className="space-y-6">
          {food ? (
            <div className="grid gap-5 sm:grid-cols-2">
              {field("ingredients", "Ingredients *", true)}
              {field(
                "allergens",
                "Allergens (enter none if applicable) *",
                true,
              )}
              {field("nutrition", "Nutrition facts *", true)}
              {field("serving", "Serving size *")}
              {field("storage", "Storage instructions", true)}
              {field("origin", "Country of origin")}
            </div>
          ) : (
            <p className="text-zinc-500">
              Nutrition information is not required for this category.
            </p>
          )}
          <fieldset>
            <legend className="mb-4 font-medium">
              Seller-reported dietary suitability & certifications
            </legend>
            <div className="grid gap-4 sm:grid-cols-2">
              {[
                "Halal",
                "Kosher",
                "Organic",
                "Non-GMO",
                "Gluten-free",
                "Vegan",
                "Vegetarian",
              ].map((c) => (
                <Check
                  key={c}
                  label={c}
                  checked={value.claims.includes(
                    c as Product["claims"][number],
                  )}
                  onChange={(v) =>
                    update(
                      "claims",
                      v
                        ? [...value.claims, c as Product["claims"][number]]
                        : value.claims.filter((x) => x !== c),
                    )
                  }
                />
              ))}
            </div>
            <p className="mt-4 text-sm text-zinc-500">
              These claims will be labeled as seller-reported, not
              Melon-verified.
            </p>
          </fieldset>
        </div>
      )}
      {step === 3 && (
        <div className="space-y-8">
          <Check label="Coming Soon" checked={!!value.comingSoon} onChange={(v) => update("comingSoon", v)} />
          {value.comingSoon && (
            <div className="space-y-4">
              <Check label="Hide price" checked={!!value.hidePrice} onChange={(v) => update("hidePrice", v)} />
              <Check label="Blur product images" checked={!!value.blurImages} onChange={(v) => update("blurImages", v)} />
            </div>
          )}
          {["CA", "US"].map((c) => {
            const m = value.markets.find((x) => x.country === c),
              allowed = approved.includes(c);
            return (
              <fieldset key={c} className="border-b border-zinc-200 pb-7">
                <legend className="mb-4 font-semibold">
                  {c === "CA" ? "Canada · CAD" : "United States · USD"}
                </legend>
                {!allowed ? (
                  <p className="text-sm text-zinc-500">
                    Business approval is required to serve this country.
                  </p>
                ) : (
                  <>
                    <Check
                      label={`Available in ${c === "CA" ? "Canada" : "the United States"}`}
                      checked={!!m?.available}
                      onChange={(v) =>
                        update(
                          "markets",
                          m
                            ? value.markets.map((x) =>
                                x.country === c ? { ...x, available: v } : x,
                              )
                            : [
                                ...value.markets,
                                {
                                  country: c as "CA" | "US",
                                  currency: c === "CA" ? "CAD" : "USD",
                                  price_minor: 0,
                                  compare_at_minor: null,
                                  inventory: 0,
                                  available: v,
                                },
                              ],
                        )
                      }
                    />
                    {m && (
                      <div className="mt-5 grid gap-5 sm:grid-cols-3">
                        {(["price_minor", "compare_at_minor"] as const).map(
                          (key) => (
                            <label key={key} className="text-sm font-medium">
                              {key === "price_minor"
                                ? (value.comingSoon && value.hidePrice ? "Price (optional, hidden)" : "Price *")
                                : "Compare-at price"}
                              <input
                                aria-label={`${c} ${key === "price_minor" ? "price" : "compare-at price"}`}
                                key={`${c}-${key}`}
                                className={`${control} mt-2`}
                                inputMode="decimal"
                                defaultValue={
                                  m[key] === null
                                    ? ""
                                    : (m[key]! / 100).toFixed(2)
                                }
                                onBlur={(e) => {
                                  try {
                                    const amount =
                                      !e.target.value &&
                                      key === "compare_at_minor"
                                        ? null
                                        : minorUnits(e.target.value);
                                    update(
                                      "markets",
                                      value.markets.map((x) =>
                                        x.country === c
                                          ? { ...x, [key]: amount }
                                          : x,
                                      ),
                                    );
                                    e.target.setCustomValidity("");
                                  } catch {
                                    e.target.setCustomValidity(
                                      "Enter a valid price with up to two decimal places.",
                                    );
                                    e.target.reportValidity();
                                  }
                                }}
                              />
                            </label>
                          ),
                        )}
                        <Field
                          label={`${c} inventory quantity`}
                          value={String(m.inventory)}
                          type="number"
                          onChange={(v) =>
                            update(
                              "markets",
                              value.markets.map((x) =>
                                x.country === c
                                  ? { ...x, inventory: Number(v) }
                                  : x,
                              ),
                            )
                          }
                        />
                      </div>
                    )}
                  </>
                )}
              </fieldset>
            );
          })}
        </div>
      )}
      {step === 4 && (
        <div className="grid gap-5 sm:grid-cols-2">
          {field("weight", "Product weight (include unit)")}
          {field("dimensions", "Package dimensions (include unit)")}
          {field("shippingOrigin", "Shipping origin")}
          <p className="self-end pb-3 text-sm text-zinc-500">
            Countries served:{" "}
            {value.markets
              .filter((m) => m.available)
              .map((m) => m.country)
              .join(", ") || "Choose availability in step 4"}
          </p>
          {(
            [
              ["refrigerated", "Refrigerated shipping"],
              ["frozen", "Frozen shipping"],
              ["shelfStable", "Shelf stable"],
              ["pickup", "Local pickup available"],
            ] as const
          ).map(([key, label]) => (
            <Check
              key={key}
              label={label}
              checked={value[key]}
              onChange={(v) => update(key, v)}
            />
          ))}
        </div>
      )}
      {step === 5 && (
        <>
          <Select label="Preview market" value={country} onChange={setCountry}>
            <option value="CA">Canada</option>
            <option value="US">United States</option>
          </Select>
          <div className="mt-6">
            <PublicView
              kind="product"
              payload={value}
              country={country}
              preview
            />
          </div>
          <dl className="mt-6 space-y-3 text-sm">
            {[
              ["SKU", value.sku],
              ["Barcode", value.barcode],
              ["Weight", value.weight],
              ["Dimensions", value.dimensions],
              ["Shipping origin", value.shippingOrigin],
              [
                "Shipping requirements",
                [
                  value.refrigerated && "Refrigerated",
                  value.frozen && "Frozen",
                  value.shelfStable && "Shelf stable",
                  value.pickup && "Local pickup",
                ]
                  .filter(Boolean)
                  .join(", "),
              ],
            ].map(([k, v]) => (
              <div key={k}>
                <dt className="font-medium">{k}</dt>
                <dd>{v || "Not provided"}</dd>
              </div>
            ))}
          </dl>
        </>
      )}
      <div className="mt-9 flex flex-wrap items-center gap-5 border-t border-zinc-200 pt-6">
        <button
          className="text-melon-700 underline"
          disabled={busy}
          onClick={() => onSave(false)}
        >
          Save draft
        </button>
        {step > 0 && (
          <button onClick={() => setStep(step - 1)} className="px-3 py-3">
            Back
          </button>
        )}
        {step < 5 ? (
          <button className={primary} onClick={() => setStep(step + 1)}>
            Continue
          </button>
        ) : (
          <button
            disabled={busy}
            className={primary}
            onClick={() => onSave(true)}
          >
            {busy ? "Saving..." : "Submit for approval"}
          </button>
        )}
      </div>
    </div>
  );
}
