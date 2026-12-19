import OrderItemReadyBadge from "./OrderItemReadyBadge";
import type { OrderItem } from "@/lib/types";
import { orderItemDetails } from "@/lib/order-details";
import { formatPrice } from "@/lib/format";
import { isOrderColorDetail, type OrderColorCatalog } from "@/lib/order-colors";
import OrderColorName from "./OrderColorName";
import Link from "next/link";

export default function OrderItems({
  items,
  compact = false,
  colorCatalog,
}: {
  items: OrderItem[];
  compact?: boolean;
  colorCatalog?: OrderColorCatalog;
}) {
  return (
    <ul className="space-y-4">
      {items.map((item, index) => (
        <li key={`${item.productId}-${index}`} className="min-w-0 break-words">
          <p className="font-semibold">
            {item.quantity} × {item.name}{item.ready === true && <OrderItemReadyBadge />}
          </p>
          <dl className="mt-1 space-y-1 text-xs text-ink-soft">
            {orderItemDetails(item).map((detail) => (
              <div key={detail.label}>
                <dt className="inline font-semibold">{detail.label} : </dt>
                <dd className="inline whitespace-pre-wrap">{isOrderColorDetail(detail.label)
                  ? <OrderColorName name={detail.value} item={item} catalog={colorCatalog} />
                  : detail.value}</dd>
              </div>
            ))}
          </dl>
          {item.holderRequestId&&<Link href={`/admin/personnalisations#${item.holderRequestId}`} className="mt-2 inline-flex text-xs font-bold text-terra">Voir le logo et la personnalisation validée ↗</Link>}
          {!compact && (
            <>
              <p className="mt-2 text-sm">
                Prix unitaire : {formatPrice(item.priceCents)} · Total article :{" "}
                <strong>{formatPrice(item.quantity * item.priceCents)}</strong>
              </p>
              {item.weightGrams !== undefined && (
                <p className="mt-1 text-xs text-ink-soft">
                  Poids unitaire : {item.weightGrams} g
                </p>
              )}
              <p className="mt-1 break-all text-xs text-ink-faint">
                Référence produit : {item.productId || "—"}
                {item.variantId ? ` · Variante : ${item.variantId}` : ""}
              </p>
              {item.image && (
                <div className="mt-3">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={item.image}
                    alt={item.name}
                    className="h-24 w-24 rounded-xl border border-sand object-contain"
                    loading="lazy"
                  />
                </div>
              )}
            </>
          )}
        </li>
      ))}
    </ul>
  );
}
