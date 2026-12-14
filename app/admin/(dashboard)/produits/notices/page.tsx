import Link from "next/link";
import { getProducts } from "@/lib/store";
import { specialNotices } from "@/lib/notice-target";
export default async function Page() {
  const products = await getProducts({ includeInactive: true });
  return (
    <main className="mx-auto max-w-3xl">
      <h1 className="mb-5 font-display text-3xl">Notices des produits</h1>
      <ul className="space-y-2">
        {[...specialNotices, ...products].map((p) => (
          <li key={p.id}>
            <Link
              className="underline"
              href={"/admin/produits/notices/" + p.id}
            >
              {p.name}
            </Link>
          </li>
        ))}
      </ul>
    </main>
  );
}
