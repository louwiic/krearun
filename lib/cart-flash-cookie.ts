import { createHmac, timingSafeEqual } from "node:crypto";

export const CART_FLASH_COOKIE = "krearun_cart_flash";

function sign(value: string) {
  const secret = process.env.AUTH_SECRET;
  return secret ? createHmac("sha256", secret).update("cart-flash:" + value).digest("base64url") : "";
}

export function createCartFlashCookie(id: string, deadline: number) {
  const value = `${id}.${deadline}`;
  return `${value}.${sign(value)}`;
}

export function cartFlashDeadline(cookie: string | undefined, id: string): number | undefined {
  const [campaign, timestamp, signature, extra] = cookie?.split(".") ?? [];
  if (campaign !== id || !/^\d{13}$/.test(timestamp ?? "") || !signature || extra !== undefined) return;
  const expected = sign(`${campaign}.${timestamp}`);
  const actualBytes = Buffer.from(signature);
  const expectedBytes = Buffer.from(expected);
  if (!expected || expectedBytes.length !== actualBytes.length || !timingSafeEqual(expectedBytes, actualBytes)) return;
  return Number(timestamp);
}
