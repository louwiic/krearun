import { orderImageProducts } from "@/lib/order-images";
import OrdersManager from "@/components/admin/OrdersManager";
import { getOrders, getProducts, getInventoryColors } from "@/lib/store";
import { buildOrderColorCatalog } from "@/lib/order-colors";
import { isAdmin } from "@/lib/auth";
import { redirect } from "next/navigation";
import { orderDateKey } from "@/lib/order-list";

export const dynamic = "force-dynamic";

export default async function AdminCommandesPage({ searchParams }: { searchParams: Promise<{ vue?: string }> }) {
  if (!(await isAdmin())) redirect("/admin/login");
  const [orders, products, colors] = await Promise.all([
    getOrders(), getProducts({ includeInactive: true }), getInventoryColors({ includeInactive: true }),
  ]);
  const followUpOnly = (await searchParams).vue === "relances";
  return <OrdersManager key={String(followUpOnly)} followUpOnly={followUpOnly} imageProducts={orderImageProducts(products)} orders={orders} colorCatalog={buildOrderColorCatalog(products, colors)} today={orderDateKey(new Date())} />;
}
