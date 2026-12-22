import PayButton from "./PayButton";
import { notFound } from "next/navigation";
import { miniatureProgress, miniatureStatus } from "@/lib/miniature-requests";
export const dynamic = "force-dynamic";
export const metadata = { robots: { index:false, follow:false }, referrer:"no-referrer" as const };
export default async function Progress({params}:{params:Promise<{token:string}>}) {
  const row=miniatureProgress((await params).token);
  if (!row) notFound();
  return <section className="mx-auto max-w-xl px-5 py-16"><h1 className="font-display text-4xl">Votre demande de miniature</h1><p className="my-5 font-bold">{row.model} · {miniatureStatus[row.status]}</p>{row.status==="pending" && <p>L’atelier va examiner votre photo. Conservez ce lien privé pour retrouver sa réponse.</p>}{row.message && <p className="mt-4 whitespace-pre-wrap">{row.message}</p>}{row.orderId ? <p className="mt-4 font-bold">Paiement reçu.</p> : row.status==="approved" && <PayButton id={row.id} model={row.model}/>}</section>;
}
