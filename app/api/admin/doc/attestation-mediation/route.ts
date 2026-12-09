import { isAdmin } from "@/lib/auth";
import { getMediationCertificate } from "@/lib/store";

export async function GET(request: Request) {
  const headers = { "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff" };
  if (!(await isAdmin())) return new Response(null, { status: 401, headers });

  const disposition = new URL(request.url).searchParams.get("download") === "1" ? "attachment" : "inline";
  return new Response(await getMediationCertificate(), {
    headers: {
      ...headers,
      "Content-Type": "application/pdf",
      "Content-Disposition": `${disposition}; filename="attestation-mediation-2026-12-09.pdf"`,
    },
  });
}
