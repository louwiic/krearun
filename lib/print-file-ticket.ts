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

export async function validPrintFileTicket(ticket: string, id: string) {
  try {
    await jwtVerify(ticket, key(), { algorithms: ["HS256"], audience, subject: id, requiredClaims: ["exp"] });
    return true;
  } catch {
    return false;
  }
}
