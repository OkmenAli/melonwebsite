import { z } from "zod";
import { browseMarket, marketQuery } from "../../../../lib/marketplace/catalog/public-server";
import { failure, noCache } from "../../../../lib/waitlist/server";
import { WaitlistError } from "../../../../lib/waitlist/core";
export async function GET(request: Request) {
  try {
    const query = await marketQuery(Object.fromEntries(new URL(request.url).searchParams));
    return Response.json(await browseMarket(query), { headers: noCache });
  } catch (e) {
    return failure(e instanceof z.ZodError ? new WaitlistError(422, "Check your search filters.") : e);
  }
}
