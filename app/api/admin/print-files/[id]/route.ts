import { issuePrintFileTicket, readPrintFileTicket } from "@/lib/print-file-ticket";
import { isAdmin } from "@/lib/auth";
import { downloadProductPrintFile } from "@/lib/store";
import { printFileDisposition } from "@/lib/print-files";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
const headers = { "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff" };

export async function POST(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  if (!await isAdmin()) return new Response(null, { status: 401, headers });
  const { id } = await params;
  if (!/^[a-z0-9]{15}$/.test(id)) return new Response(null, { status: 400, headers });
  return Response.json({ ticket: await issuePrintFileTicket(id) }, { headers });
}

export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id: segment } = await params;
  const signed = segment.endsWith(".3mf");
  const id = signed ? await readPrintFileTicket(segment.slice(0, -4)) : segment;
  if (!id || (!signed && !await isAdmin()))
    return new Response("Accès réservé à l’administration.", { status: 401, headers });
  try {
    const result = await downloadProductPrintFile(id);
    if (!result) return new Response("Fichier introuvable.", { status: 404, headers });
    return new Response(result.response.body, { headers: { ...headers,
      "Content-Type": "application/vnd.ms-package.3dmanufacturing-3dmodel+xml",
      "Content-Disposition": printFileDisposition(result.record.originalName),
      "Content-Length": String(result.record.sizeBytes),
    } });
  } catch { return new Response("Téléchargement indisponible. Réessaie.", { status: 503, headers }); }
}
