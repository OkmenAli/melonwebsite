import { randomUUID } from "node:crypto";
import {
  sellerMutation,
  sellerUser,
} from "../../../../lib/marketplace/seller-server";
import { createMarketplaceAdminClient } from "../../../../lib/marketplace/supabase/admin";
import {
  failure,
  noCache,
  requireAdmin,
} from "../../../../lib/waitlist/server";
import { WaitlistError } from "../../../../lib/waitlist/core";
import { z } from "zod";
import { maxLogoBytes, sanitizeLogo } from "../../../../lib/marketplace/logo";
export async function GET(request: Request) {
  try {
    const id = new URL(request.url).searchParams.get("application");
    let app;
    const admin = createMarketplaceAdminClient();
    if (id) {
      await requireAdmin();
      if (!z.uuid().safeParse(id).success)
        throw new WaitlistError(400, "Invalid application.");
      const result = await admin
        .from("marketplace_applications")
        .select("logo_path")
        .eq("id", id)
        .single();
      app = result.data;
    } else {
      const { client, user } = await sellerUser(true);
      const result = await client
        .from("marketplace_applications")
        .select("logo_path")
        .eq("user_id", user.id)
        .single();
      app = result.data;
    }
    if (!app?.logo_path) throw new WaitlistError(404, "No logo uploaded.");
    const { data, error } = await admin.storage
      .from("pending-uploads")
      .createSignedUrl(app.logo_path, 60);
    if (error) throw error;
    return new Response(null, {
      status: 307,
      headers: { ...noCache, Location: data.signedUrl },
    });
  } catch (error) {
    return failure(error);
  }
}
export async function POST(request: Request) {
  try {
    const { user } = await sellerUser(true);
    await sellerMutation(request, user.id);
    const version = Number(request.headers.get("x-application-version"));
    if (!Number.isSafeInteger(version) || version < 1)
      throw new WaitlistError(422, "Save your draft before uploading a logo.");
    const reader = request.body?.getReader();
    if (!reader) throw new WaitlistError(400, "Choose an image.");
    const chunks: Uint8Array[] = [];
    let size = 0;
    for (;;) {
      const part = await reader.read();
      if (part.done) break;
      size += part.value.length;
      if (size > maxLogoBytes) {
        await reader.cancel();
        throw new WaitlistError(413, "Choose an image smaller than 4 MB.");
      }
      chunks.push(part.value);
    }
    let bytes: Buffer;
    try {
      bytes = await sanitizeLogo(
        Buffer.concat(chunks),
        request.headers.get("content-type"),
      );
    } catch (error) {
      throw new WaitlistError(
        422,
        error instanceof Error ? error.message : "Invalid image.",
      );
    }
    const admin = createMarketplaceAdminClient();
    const { data: app, error } = await admin
      .from("marketplace_applications")
      .select("id,status,version")
      .eq("user_id", user.id)
      .single();
    if (
      error ||
      !app ||
      !["draft", "additional_information_required"].includes(app.status) ||
      app.version !== version
    )
      throw new WaitlistError(
        409,
        "Save or reload your editable draft before uploading.",
      );
    const path = `seller-logos/${user.id}/${randomUUID()}.png`;
    const upload = await admin.storage
      .from("pending-uploads")
      .upload(path, bytes, { contentType: "image/png", upsert: false });
    if (upload.error) throw upload.error;
    const saved = await admin
      .from("marketplace_applications")
      .update({
        logo_path: path,
        version: version + 1,
        updated_at: new Date().toISOString(),
      })
      .eq("id", app.id)
      .eq("version", version)
      .in("status", ["draft", "additional_information_required"])
      .select("version")
      .maybeSingle();
    if (saved.error || !saved.data)
      throw new WaitlistError(
        409,
        "Application changed while uploading. Reload and try again.",
      );
    return Response.json({ version: saved.data.version }, { headers: noCache });
  } catch (error) {
    return failure(error);
  }
}
