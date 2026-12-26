export const machines = ["A1 mini", "A1", "Snapmaker U1"] as const;
export type Part = {
  name: string; color: string; machine: string; units: number; capacity: number; minutes: number;
};
export type Run = { part: number; quantity: number; status: "todo" | "running" | "done"; start: number | null };
export type Lot = {
  id: string; productId: string; name: string; quantity: number; note: string;
  parts: Part[]; runs: Run[]; ready: number; version: number;
};

export function buildRuns(quantity: number, parts: Part[]) {
  const within = (value: number, max: number) => Number.isInteger(value) && value >= 1 && value <= max;
  if (!within(quantity, 999) || !Array.isArray(parts) || !parts.length || parts.length > 50)
    throw new Error("Vérifiez la quantité et le nombre de pièces.");
  const runs: Run[] = [];
  parts.forEach((p, index) => {
    if (!p || typeof p.name !== "string" || !p.name.trim() || p.name.length > 100 ||
      typeof p.color !== "string" || p.color.length > 80 || !machines.some(m => m === p.machine) ||
      !within(p.units, 999) || !within(p.capacity, 999) || !within(p.minutes, 10080))
      throw new Error("Vérifiez le nom, la machine et les quantités de chaque pièce.");
    const total = quantity * p.units;
    if (runs.length + Math.ceil(total / p.capacity) > 500)
      throw new Error("Ce lot dépasse 500 plateaux. Répartissez-le sur plusieurs lots.");
    for (let left = total; left > 0; left -= p.capacity)
      runs.push({ part: index, quantity: Math.min(left, p.capacity), status: "todo", start: null });
  });
  return runs;
}

export function assemblable(lot: Lot) {
  const counts = lot.parts.map(() => 0);
  for (const run of lot.runs) if (run.status === "done") counts[run.part] += run.quantity;
  return Math.min(...counts.map((n, i) => Math.floor(n / lot.parts[i].units)));
}

export function remainingMinutes(run: Run, part: Part, now: number) {
  if (run.status === "done") return 0;
  const elapsed = run.start === null ? 0 : Math.max(0, now - run.start) / 60000;
  return Math.max(0, part.minutes - elapsed);
}
