export type CartFlashOffer = {
  id: string;
  enabled: boolean;
  target: "shipping" | "products";
  percent: number;
  seconds: number;
  startsAt: number;
  endsAt: number;
};

export type CartFlashClaim = Pick<CartFlashOffer, "id" | "target" | "percent"> & {
  deadline: number;
  serverTime: number;
};

export function parseCartFlashOffer(raw: string): CartFlashOffer | null {
  try {
    const offer = JSON.parse(raw);
    if (!offer || typeof offer.id !== "string" || !/^[a-z0-9-]{1,60}$/i.test(offer.id) ||
      typeof offer.enabled !== "boolean" || !["shipping", "products"].includes(offer.target) ||
      !Number.isInteger(offer.percent) || offer.percent < 1 || offer.percent > 100 ||
      !Number.isInteger(offer.seconds) || offer.seconds < 1 || offer.seconds > 86400 ||
      !Number.isSafeInteger(offer.startsAt) || !Number.isSafeInteger(offer.endsAt) ||
      offer.startsAt >= offer.endsAt) return null;
    return offer;
  } catch {
    return null;
  }
}

export function activeCartFlashOffer(raw: string, now: number) {
  const offer = parseCartFlashOffer(raw);
  return offer?.enabled && offer.startsAt <= now && now < offer.endsAt ? offer : null;
}

export function flashPrice(cents: number, percent = 0) {
  return Math.round(cents * (100 - percent) / 100);
}

export function reunionOfferDate(timestamp: number) {
  return new Date(timestamp + 4 * 3600000).toISOString().slice(0, 19);
}

export function parseReunionOfferDate(value: string) {
  const local = value.length === 16 ? value + ":00" : value;
  const timestamp = Date.parse(local + "+04:00");
  return Number.isFinite(timestamp) && reunionOfferDate(timestamp) === local ? timestamp : NaN;
}
