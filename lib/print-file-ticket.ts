import { SignJWT, jwtVerify } from "jose";

const audience = "product-print-file";
function key() {
  if (!process.env.AUTH_SECRET) throw new Error("Clé de signature indisponible.");
  return new TextEncoder().encode(process.env.AUTH_SECRET);
}

export async function issuePrintFileTicket(id: string) {
  return new SignJWT({}).setProtectedHeader({ alg: "HS256" }).setAudience(audience)
    .setSubject(id).setIssuedAt().setExpirationTime("5m").sign(key());
}

export async function readPrintFileTicket(ticket: string) {
  try {
    const { payload } = await jwtVerify(ticket, key(), { algorithms: ["HS256"], audience, requiredClaims: ["exp"] });
    return typeof payload.sub === "string" && /^[a-z0-9]{15}$/.test(payload.sub) ? payload.sub : null;
  } catch {
    return null;
  }
}
