import sharp from "sharp";
import { boundedFormData } from "@/lib/custom-holder-http";
import { dogFrameItem, dogFramePrices, type DogFrameSize, framePhotoLimit, frameShapes } from "@/lib/dog-frame";
import { zipSync } from "fflate";
import { publicColorName } from "@/lib/colors";
import { getInventoryColors, saveDogFrame } from "@/lib/store";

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
  const shape = value("shape");
  const size = value("size") as DogFrameSize;
  const quantity = Number(value("quantity"));
  if (!Object.hasOwn(dogFramePrices,size) || !Object.hasOwn(frameShapes,shape) || !Number.isInteger(quantity) || quantity < 1 || quantity > 99 || value("petName").length > 60) return invalid("Vérifiez la forme, la taille, le nom et la quantité.");
  const inventory = await getInventoryColors();
  const frame = inventory.find(c=>c.id === value("frame") && c.stockGrams>0);
  const background = inventory.find(c=>c.id === value("background") && c.stockGrams>0);
  if (!frame || !background) return invalid("Choisissez des coloris disponibles.");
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
  const configuration = {shape,size,frameId:frame.id,backgroundId:background.id,frame:publicColorName(frame.name),background:publicColorName(background.name),petName:value("petName"),note:value("note").slice(0,1200)};
  try {
    const archive = zipSync(Object.fromEntries(photos.map((photo,i)=>[i===0?"01-face.jpg":`0${i+1}-vue.jpg`,photo])), {level:0});
    const id = await saveDogFrame(configuration, archive);
    return Response.json({item:dogFrameItem(id,configuration)}, {headers:{"Cache-Control":"no-store"}});
  } catch { return invalid("Impossible d’enregistrer vos photos. Réessayez.",503); }
}
