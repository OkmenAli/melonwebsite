import { z } from "zod";
import {
  applicationSchema,
  sellerTermsVersion,
  validateSubmission,
} from "../../../../lib/marketplace/phase1";
import {
  sellerMutation,
  sellerUser,
} from "../../../../lib/marketplace/seller-server";
import { createMarketplaceAdminClient } from "../../../../lib/marketplace/supabase/admin";
import { body, failure, noCache } from "../../../../lib/waitlist/server";
import { WaitlistError } from "../../../../lib/waitlist/core";
export async function GET() {
  try {
    const { client, user } = await sellerUser(true);
    const { data, error } = await client
      .from("marketplace_applications")
      .select("*")
      .eq("user_id", user.id)
      .maybeSingle();
    if (error) throw error;
    return Response.json(
      {
        application: data,
        name: user.user_metadata.full_name ?? "",
        email: user.email,
      },
      { headers: noCache },
    );
  } catch (error) {
    return failure(error);
  }
}
export async function POST(request: Request) {
  try {
    const { user } = await sellerUser(true);
    await sellerMutation(request, user.id);
    const parsed = z
      .object({
        details: applicationSchema,
        version: z.number().int().positive(),
        submit: z.boolean(),
        terms: z.boolean(),
      })
      .strict()
      .safeParse(await body(request));
    if (!parsed.success)
      throw new WaitlistError(
        422,
        "Check the application fields and use full HTTPS links.",
      );
    const v = parsed.data;
    if (v.submit) {
      const message = validateSubmission(v.details);
      if (message || !v.terms)
        throw new WaitlistError(
          422,
          message ?? "Accept the seller terms and privacy policy.",
        );
    }
    const { data, error } = await createMarketplaceAdminClient().rpc(
      "marketplace_save_application",
      {
        p_user: user.id,
        p_name: String(
          user.user_metadata.full_name ||
            v.details.representativeName ||
            "Seller",
        ).slice(0, 160),
        p_details: v.details,
        p_version: v.version,
        p_submit: v.submit,
        p_terms: v.submit ? sellerTermsVersion : null,
      },
    );
    if (error) {
      if (error.code === "40001")
        throw new WaitlistError(
          409,
          "This application changed. Reload before editing.",
        );
      throw error;
    }
    const application = Array.isArray(data) ? data[0] : data;
    if (!application || !Number.isInteger(application.version)) throw new Error('Invalid saved application response');
    return Response.json({ application }, { headers: noCache });
  } catch (error) {
    return failure(error);
  }
}
