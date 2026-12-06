export async function GET(request: Request) {
  const value = process.env.VERCEL
    ? request.headers.get("x-vercel-ip-country")
    : null;
  return Response.json(
    { suggested: value === "CA" || value === "US" ? value : null },
    { headers: { "Cache-Control": "private, no-store" } },
  );
}
