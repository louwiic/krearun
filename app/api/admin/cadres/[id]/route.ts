import { isAdmin } from "@/lib/auth";
import { downloadDogFramePhotos } from "@/lib/store";
export async function GET(_request: Request, {params}: {params:Promise<{id:string}>}) {
  if (!(await isAdmin())) return new Response(null,{status:404});
  const body = await downloadDogFramePhotos((await params).id);
  if (!body) return new Response(null,{status:404});
  return new Response(body,{headers:{"Content-Type":"application/zip","Content-Disposition":'attachment; filename="photos-cadre.zip"',"Cache-Control":"private, no-store"}});
}
