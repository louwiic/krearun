import { getCartShippingPolicies } from "@/lib/store";

export async function GET(request: Request) {
  const ids = [...new Set(new URL(request.url).searchParams.getAll("id"))];
  if (!ids.length || ids.length > 100 || ids.some(id => !/^[a-z0-9]{15}$/.test(id)))
    return Response.json({ error: "Références invalides." }, { status: 400 });
  return Response.json(await getCartShippingPolicies(ids), { headers: { "Cache-Control": "no-store" } });
}
