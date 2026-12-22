import env from "@next/env";
import { client } from "./crm-pocketbase.mjs";

env.loadEnvConfig(process.cwd());
const { request } = await client();
const schema = await request("/collections/products");
const fields = [
  { name: "shippingPolicy", type: "select", maxSelect: 1, values: ["standard", "free"] },
  { name: "deliveryPriority", type: "select", maxSelect: 1, values: ["high", "low"] },
  { name: "deliveryDays", type: "number", onlyInt: true, min: 0 },
];
const missing = fields.filter(field => !schema.fields.some(existing => existing.name === field.name));
if (missing.length) {
  await request("/collections/products", "PATCH", { fields: [...schema.fields, ...missing] });
}
console.log("Champs de priorité et délai disponibles.");
