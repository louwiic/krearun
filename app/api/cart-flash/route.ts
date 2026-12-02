import { NextRequest, NextResponse } from "next/server";
import { CART_FLASH_COOKIE, cartFlashDeadline, createCartFlashCookie } from "@/lib/cart-flash-cookie";
import { activeCartFlashOffer, type CartFlashClaim } from "@/lib/cart-flash-offer";
import { getSettings } from "@/lib/store";

export async function POST(request: NextRequest) {
  const headers = { "Cache-Control": "private, no-store" };
  const eligibility = await request.json().catch(() => null);
  const settings = await getSettings();
  const serverTime = Date.now();
  const offer = activeCartFlashOffer(settings.cart_flash_offer_json, serverTime);
  if (!process.env.AUTH_SECRET || !offer || eligibility?.[offer.target] !== true) {
    return NextResponse.json(null, { headers });
  }

  const stored = cartFlashDeadline(request.cookies.get(CART_FLASH_COOKIE)?.value, offer.id);
  const deadline = Math.min(stored ?? serverTime + offer.seconds * 1000, offer.endsAt);
  const claim: CartFlashClaim = { id: offer.id, target: offer.target, percent: offer.percent, deadline, serverTime };
  const response = NextResponse.json(claim, { headers });

  // Keep the original deadline through the campaign, including after the timer expires.
  if (stored === undefined) {
    response.cookies.set(CART_FLASH_COOKIE, createCartFlashCookie(offer.id, deadline), {
      httpOnly: true, secure: process.env.NODE_ENV === "production" && process.env.LOCAL_PREVIEW !== "1", sameSite: "lax",
      path: "/api", expires: new Date(offer.endsAt),
    });
  }
  return response;
}
