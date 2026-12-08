import test from "node:test";
import assert from "node:assert/strict";
import { SHIPPING_PROMO_END, isShippingPromo, shippingPromoSavings, activeCartFlashOffer, flashPrice, parseCartFlashOffer, parseReunionOfferDate, reunionOfferDate } from "../lib/cart-flash-offer.ts";
import { cartFlashDeadline, createCartFlashCookie } from "../lib/cart-flash-cookie.ts";

const startsAt = parseReunionOfferDate("2026-12-02T10:00");
const endsAt = parseReunionOfferDate("2026-12-09T10:00:00");
const shipping = { id: "decembre", enabled: true, target: "shipping", percent: 50, seconds: 60, startsAt, endsAt };
const settings = JSON.stringify(shipping);

test("campaign is active during its scheduled week in Reunion time", () => {
  assert.equal(new Date(startsAt).toISOString(), "2026-12-02T06:00:00.000Z");
  assert.equal(endsAt - startsAt, 7 * 86400000);
  assert.equal(reunionOfferDate(endsAt), "2026-12-09T10:00:00");
  assert.equal(activeCartFlashOffer(settings, startsAt - 1), null);
  assert.deepEqual(activeCartFlashOffer(settings, startsAt), shipping);
  assert.deepEqual(activeCartFlashOffer(settings, endsAt - 1), shipping);
  assert.equal(activeCartFlashOffer(settings, endsAt), null);
  assert.equal(activeCartFlashOffer(JSON.stringify({ ...shipping, enabled: false }), startsAt), null);
});

test("validates the target, percentage and timer and computes integer cent prices", () => {
  assert.equal(parseCartFlashOffer(JSON.stringify({ ...shipping, target: "products" }))?.target, "products");
  for (const patch of [{ percent: 101 }, { percent: 0 }, { seconds: -60 }, { target: "other" }, { endsAt: startsAt }]) {
    assert.equal(parseCartFlashOffer(JSON.stringify({ ...shipping, ...patch })), null);
  }
  assert.equal(parseReunionOfferDate("2026-02-31T10:00"), NaN);
  assert.equal(flashPrice(590, 50), 295);
  assert.equal(flashPrice(589, 50), 295);
  assert.equal(flashPrice(1200, 20), 960);
  assert.equal(flashPrice(0, 50), 0);
});

test("signed browser claim preserves its deadline and rejects tampering or another offer", () => {
  const prior = process.env.AUTH_SECRET;
  process.env.AUTH_SECRET = "only-used-in-this-test";
  try {
    const deadline = startsAt + shipping.seconds * 1000;
    const claim = createCartFlashCookie(shipping.id, deadline);
    assert.equal(cartFlashDeadline(claim, shipping.id), deadline);
    assert.equal(cartFlashDeadline(claim.replace(String(deadline), String(deadline + 60000)), shipping.id), undefined);
    assert.equal(cartFlashDeadline(claim, "new-campaign"), undefined);
    assert.equal(cartFlashDeadline(undefined, shipping.id), undefined);
  } finally {
    if (prior === undefined) delete process.env.AUTH_SECRET;
    else process.env.AUTH_SECRET = prior;
  }
});

test("LIVRAISON50 only halves eligible shipping and uses the campaign end in Reunion", () => {
  assert.equal(isShippingPromo(" livraison50 "), true);
  assert.equal(isShippingPromo("LIVRAISON500"), false);
  assert.equal(shippingPromoSavings(590, true), 295);
  assert.equal(shippingPromoSavings(589, true), 294);
  assert.equal(shippingPromoSavings(590, false), 0);
  assert.equal(shippingPromoSavings(0, true), 0);
  assert.equal(reunionOfferDate(SHIPPING_PROMO_END), "2026-12-09T10:19:00");
});
