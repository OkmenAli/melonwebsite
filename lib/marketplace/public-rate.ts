import "server-only";
import { clientIp, service } from "../waitlist/server";

export async function limitPublicCatalog(request: Request, kind: "browse" | "media") {
  await service().limit(`public-${kind}:${clientIp(request)}`, kind === "media" ? 180 : 60, 60000);
}
