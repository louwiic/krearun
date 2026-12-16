import sharp from "sharp";
import { boundedFormData } from "@/lib/custom-holder-http";
import { backgroundMaterials, framePalettes, framePhotoLimit, frameShapes } from "@/lib/dog-frame";
import { sendDogFrameQuote } from "@/lib/email";
import { getSettings } from "@/lib/store";

const attempts = new Map<string, { count: number; until: number }>();
const invalid = (error: string, status = 400) => Response.json({ error }, { status });

export async function POST(request: Request) {
  const now = Date.now();
  for (const [key, entry] of attempts) if (entry.until <= now) attempts.delete(key);
  const ip = request.headers.get("x-forwarded-for")?.split(",")[0].trim() || "unknown";
  const entry = attempts.get(ip) ?? { count: 0, until: now + 3600000 };
  if (entry.count >= 8) return invalid("Trop de demandes. Réessayez dans une heure.", 429);
  attempts.set(ip, { ...entry, count: entry.count + 1 });

  let form: FormData;
  try {
    form = await boundedFormData(request, 6 * framePhotoLimit + 65536, "Photos trop volumineuses.");
  } catch {
    return invalid("Vérifiez la taille des photos puis réessayez.");
  }
  const value = (key: string) => String(form.get(key) ?? "").trim();
  const email = value("email");
  const shape = value("shape");
  const frame = value("frame");
  const background = value("background");
  const frameMaterial = value("frameMaterial");
  const backgroundMaterial = value("backgroundMaterial");
  const size = value("size");
  const quantity = Number(value("quantity"));
  const validColor = (material: string, color: string) => Object.hasOwn(framePalettes, material) && Object.hasOwn(framePalettes[material], color);
  if (!["130","180"].includes(size) || !Number.isInteger(quantity) || quantity < 1 || quantity > 99 || value("petName").length > 60) return invalid("Vérifiez la taille, le nom et la quantité.");
  if (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ||
      !Object.hasOwn(frameShapes, shape) || !validColor(frameMaterial, frame) || !backgroundMaterials.includes(backgroundMaterial) || !validColor(backgroundMaterial, background)) {
    return invalid("Vérifiez votre adresse e-mail et les options du cadre.");
  }
  const files = form.getAll("photos");
  if (!files.length || files.length > 6) return invalid("Choisissez entre une et six photos.");
  const photos: Buffer[] = [];
  try {
    for (const file of files) {
      if (!(file instanceof File) || !file.size || file.size > framePhotoLimit) return invalid("Chaque photo doit peser au plus 5 Mo.");
      const photo = sharp(Buffer.from(await file.arrayBuffer()), { limitInputPixels: 60000000 });
      const { format } = await photo.metadata();
      if (!["jpeg", "png", "webp"].includes(format ?? "")) return invalid("Utilisez des photos JPG, PNG ou WebP.");
      photos.push(await photo.rotate().resize(1800, 1800, { fit: "inside", withoutEnlargement: true }).flatten({ background: "white" }).jpeg({ quality: 85 }).toBuffer());
    }
  } catch {
    return invalid("Une photo est illisible. Essayez une autre image.");
  }
  const details = [`Contact : ${email}`, `Forme : ${frameShapes[shape]}`, `Taille : ${size} mm`, `Quantité : ${quantity}`, `Nom du chien : ${value("petName")}`, `Cadre : ${frameMaterial} · ${frame}`, `Fond : ${backgroundMaterial} · ${background}`, value("note").slice(0, 1200)].join("\n");
  try {
    const settings = await getSettings();
    if (await sendDogFrameQuote(settings.contact_email, email, details, photos)) return Response.json({ ok: true });
  } catch { console.error("[Cadre chien] Échec de transmission du devis"); }
  return invalid("L’envoi a échoué. Vos choix sont conservés sur cette page, vous pouvez réessayer.", 503);
}
