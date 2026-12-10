import { getStripe } from "@/lib/stripe";
import { promotionDetails, shippingCoupon } from "@/lib/promotion-details";

export async function GET(request: Request) {
  const code = new URL(request.url).searchParams.get("code") || "";
  if (!/^[a-z0-9-]{3,50}$/i.test(code)) return Response.json(null);
  const { data } = await getStripe().promotionCodes.list({ code, active: true, limit: 1, expand: ["data.promotion.coupon"] });
  const promotion = data[0];
  const coupon = promotion && shippingCoupon(promotion);
  if (!coupon || !promotionDetails(promotion).usable) return Response.json(null);
  return Response.json({ code: promotion.code.toUpperCase(), percent: coupon.percent_off, amount: coupon.amount_off,
    minimum: promotion.restrictions.minimum_amount ?? 0, expiresAt: promotionDetails(promotion).expiresAt }, { headers: { "Cache-Control": "no-store" } });
}
