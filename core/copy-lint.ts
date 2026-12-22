// Enforces the owner's rules (config rules) on any piece of visible copy: images, video text and captions. Pure.
type Rules = { showPrices: boolean; showDiscounts: boolean; showStock: boolean };

const PRICE = [/[$€£]\s?\d/, /\d\s?(?:usd|ars|eur|mxn|clp|cop|pesos|dólares|dolares|euros)\b/i, /\b(?:usd|ars|eur|mxn|clp|cop)\s?\d/i, /\bprecio\b.{0,12}\d/i];
const DISCOUNT = [/\d{1,3}\s?%\s?(?:off|de descuento|dto|desc)/i, /\b(?:descuento|oferta|promo(?:ción)?|rebaja|liquidaci[oó]n|2x1|3x2)\b/i];
const STOCK = [/[úu]ltimas?\s+(?:unidades?|piezas?|lugares?|cupos?)/i, /\bquedan\s+\d+/i, /\bstock\b/i, /\bagotad[oa]s?\b/i];

/** Problems (Spanish) found in `text` under `rules`; empty when it is fine. */
export function lintCopy(text: string, rules: Rules): string[] {
  const out: string[] = [];
  if (!rules.showPrices && PRICE.some((r) => r.test(text))) out.push(`«${text.slice(0, 40)}»: menciona un precio y tus reglas no lo permiten`);
  if (!rules.showDiscounts && DISCOUNT.some((r) => r.test(text))) out.push(`«${text.slice(0, 40)}»: anuncia un descuento o promoción y tus reglas no lo permiten`);
  if (!rules.showStock && STOCK.some((r) => r.test(text))) out.push(`«${text.slice(0, 40)}»: menciona stock y tus reglas no lo permiten`);
  return out;
}
