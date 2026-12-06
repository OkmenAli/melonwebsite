import { z } from "zod";
import { browseMarket, marketQuery } from "../../../../lib/marketplace/catalog/public-server";
import { failure, noCache } from "../../../../lib/waitlist/server";
import { WaitlistError } from "../../../../lib/waitlist/core";
import { limitPublicCatalog } from "../../../../lib/marketplace/public-rate";
export async function GET(request: Request) {
  try {
    await limitPublicCatalog(request, "browse");
    const query = await marketQuery(Object.fromEntries(new URL(request.url).searchParams));
    return Response.json(await browseMarket(query), { headers: noCache });
  } catch (e) {
    return failure(e instanceof z.ZodError ? new WaitlistError(422, "Check your search filters.") : e);
  }
}
