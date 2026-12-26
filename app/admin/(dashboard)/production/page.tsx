import { redirect } from "next/navigation";
import { isAdmin } from "@/lib/auth";
import { getProducts } from "@/lib/store";
import { KEYCHAIN_PRODUCT } from "@/lib/name-keychain";
import { listLots } from "@/lib/production-store";
import Board from "./Board";

export const dynamic = "force-dynamic";
export default async function ProductionPage() {
  if (!await isAdmin()) redirect("/admin/login");
  const catalog = await getProducts({includeInactive:true});
  if (!catalog.some(p => p.id === KEYCHAIN_PRODUCT.id)) catalog.push(KEYCHAIN_PRODUCT);
  const products = catalog.map(({id,name}) => ({id,name})).sort((a,b) => a.name.localeCompare(b.name,"fr"));
  return <Board products={products} lots={listLots()} />;
}
