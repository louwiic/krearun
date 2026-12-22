import { miniatureCartItem } from "@/lib/miniature-product";
import sharp from "sharp";
import { boundedFormData } from "@/lib/custom-holder-http";
import { submitMiniature } from "@/lib/miniature-requests";

export async function POST(request: Request) {
  const limit = 5 * 1024 * 1024;
  let form;
  try { form = await boundedFormData(request, limit + 65536, "La photo doit peser moins de 5 Mo."); }
  catch { return Response.json({error:"Envoi impossible. Vérifiez le fichier (5 Mo maximum)."}, {status:400}); }
  const email = String(form.get("email") || "").trim();
  const model = String(form.get("model") || "").trim();
  const note = String(form.get("note") || "").trim();
  const file = form.get("photo");
  if (!(file instanceof File) || !file.size || file.size > limit || !model || model.length > 120 || note.length > 1000 || email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))
    return Response.json({error:"Vérifiez votre photo, le modèle et votre adresse e-mail."},{status:400});
  let photo;
  try {
    const source = sharp(Buffer.from(await file.arrayBuffer()), {limitInputPixels: 40000000});
    if (!["jpeg","png","webp"].includes((await source.metadata()).format || "")) throw Error();
    photo = await source.rotate().resize({width:2400,height:2400,fit:"inside",withoutEnlargement:true}).webp({quality:92}).toBuffer();
  } catch { return Response.json({error:"Choisissez une photo JPG, PNG ou WebP lisible."},{status:400}); }
  const { token, id } = submitMiniature(email,model,note,photo);
  return Response.json({token,item:miniatureCartItem(id,model)},{status:201});
}
