import { isAdmin } from "@/lib/auth";
import { miniaturePhoto } from "@/lib/miniature-requests";
export async function GET(_: Request, {params}: {params: Promise<{id:string}>}) {
  if (!await isAdmin()) return new Response(null,{status:403});
  const photo = miniaturePhoto((await params).id);
  return photo ? new Response(Buffer.from(photo),{headers:{"Content-Type":"image/webp","Cache-Control":"private, no-store"}}) : new Response(null,{status:404});
}
