"use client";
/* eslint-disable @next/next/no-img-element -- Private upload previews must not enter the shared image optimizer cache. */
import { type ReactNode } from "react";
import { control } from "../AuthForm";
export function Field({
  label,
  value,
  onChange,
  multiline = false,
  type = "text",
  required = false,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  multiline?: boolean;
  type?: string;
  required?: boolean;
}) {
  return (
    <label className="block min-w-0 text-sm font-medium">
      {label}
      {required && " *"}
      {multiline ? (
        <textarea
          className={`${control} mt-2 min-h-28`}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          maxLength={5000}
        />
      ) : (
        <input
          className={`${control} mt-2`}
          value={value}
          type={type}
          onChange={(e) => onChange(e.target.value)}
          required={required}
        />
      )}
    </label>
  );
}
export function Select({
  label,
  value,
  onChange,
  children,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  children: ReactNode;
}) {
  return (
    <label className="block text-sm font-medium">
      {label}
      <select
        aria-label={label}
        className={`${control} mt-2`}
        value={value}
        onChange={(e) => onChange(e.target.value)}
      >
        {children}
      </select>
    </label>
  );
}
export function Check({
  label,
  checked,
  onChange,
}: {
  label: string;
  checked: boolean;
  onChange: (v: boolean) => void;
}) {
  return (
    <label className="flex items-center gap-3 text-sm">
      <input
        type="checkbox"
        checked={checked}
        onChange={(e) => onChange(e.target.checked)}
        className="h-4 w-4 accent-green-700"
      />
      {label}
    </label>
  );
}
export async function api(path: string, value?: unknown) {
  const r = await fetch(
    path,
    value === undefined
      ? { cache: "no-store" }
      : {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(value),
        },
  );
  const v = await r.json();
  if (!r.ok) throw new Error(v.error || "Unable to complete this action.");
  return v;
}
export function statusName(value: string) {
  return value.replaceAll("_", " ");
}
export function Images({
  ids,
  onChange,
  max = 3,
}: {
  ids: string[];
  onChange: (ids: string[]) => void;
  max?: number;
}) {
  return (
    <div className="space-y-4">
      <label className="block text-sm font-medium">
        Upload images ({ids.length}/{max}; PNG, JPEG or WebP, up to 4 MB each)
        <input
          aria-label="Upload images"
          className="mt-3 block max-w-full text-sm"
          type="file"
          accept="image/png,image/jpeg,image/webp"
          multiple={max > 1}
          onChange={async (e) => {
            const input = e.currentTarget;
            const files = Array.from(input.files ?? []);
            try {
              if (ids.length + files.length > max)
                throw new Error(`Choose up to ${max} images.`);
              const next = [...ids];
              for (const file of files) {
                if (file.size > 4194304)
                  throw new Error("Images must be under 4 MB.");
                const r = await fetch("/api/seller/catalog/media", {
                  method: "POST",
                  headers: { "Content-Type": file.type },
                  body: file,
                });
                const v = await r.json();
                if (!r.ok) throw new Error(v.error);
                next.push(v.id);
                onChange([...next]);
              }
              input.value = "";
            } catch (error) {
              input.setCustomValidity(
                error instanceof Error ? error.message : "Upload failed.",
              );
              input.reportValidity();
            }
          }}
          onClick={(e) => e.currentTarget.setCustomValidity("")}
        />
      </label>
      <div className="flex flex-wrap gap-5">
        {ids.map((id, i) => (
          <figure key={id} className="w-32">
            <img
              src={`/api/marketplace/media/${id}`}
              alt={`Product image ${i + 1}`}
              className="h-32 w-32 rounded object-contain bg-zinc-50"
            />
            <figcaption className="mt-2 text-center text-xs">
              {i === 0 ? "Primary image" : `Image ${i + 1}`}
            </figcaption>
            <div className="mt-2 flex justify-center gap-4">
              <button
                type="button"
                disabled={!i}
                title="Move earlier"
                aria-label={`Move image ${i + 1} earlier`}
                onClick={() => {
                  const a = [...ids];
                  [a[i - 1], a[i]] = [a[i], a[i - 1]];
                  onChange(a);
                }}
              >
                ↑
              </button>
              <button
                type="button"
                disabled={i === ids.length - 1}
                title="Move later"
                aria-label={`Move image ${i + 1} later`}
                onClick={() => {
                  const a = [...ids];
                  [a[i + 1], a[i]] = [a[i], a[i + 1]];
                  onChange(a);
                }}
              >
                ↓
              </button>
              <button
                type="button"
                title="Remove image"
                aria-label={`Remove image ${i + 1}`}
                onClick={() => onChange(ids.filter((x) => x !== id))}
              >
                ×
              </button>
            </div>
          </figure>
        ))}
      </div>
    </div>
  );
}
