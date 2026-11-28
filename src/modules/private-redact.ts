/**
 * On-device redaction. Pure, no imports beyond types, so it runs in the
 * browser and in node:test.
 *
 * The store calls redact() on the FINAL cloud prompt (see hybrid-store.tsx
 * cloud path), so no module can send personal data to the cloud by building
 * its prompt differently.
 *
 * Order matters: specific patterns (email, UPI, card) run before generic
 * number patterns (phone, PIN) so a card number is not tagged as a phone.
 */
import type { RedactionReport, RedactionTag } from "@/lib/hybrid/types";

export interface RedactResult {
  text: string;
  fields: RedactionReport["fields"];
  total: number;
}

/** Luhn checksum: separates real card numbers from long order/invoice numbers. */
export function luhnValid(digits: string): boolean {
  let sum = 0;
  let dbl = false;
  for (let i = digits.length - 1; i >= 0; i--) {
    let d = digits.charCodeAt(i) - 48;
    if (dbl) {
      d *= 2;
      if (d > 9) d -= 9;
    }
    sum += d;
    dbl = !dbl;
  }
  return digits.length >= 13 && sum % 10 === 0;
}

const ADDRESS_WORDS =
  "Street|St\\.?|Road|Rd\\.?|Nagar|Lane|Layout|Avenue|Ave\\.?|Colony|Main|Cross|Block|Sector|Salai|Marg|Apartments?|Towers?|Residency|Enclave";

type Rule = { tag: RedactionTag; re: RegExp; keep?: (m: string) => boolean };

const RULES: Rule[] = [
  { tag: "EMAIL", re: /[\w.+-]+@[\w-]+\.[\w.]+/g },
  // UPI VPA: handle@bank (no dot after @, e.g. ravi.k@okaxis, 98400xxxxx@ybl)
  { tag: "UPI", re: /\b[\w.-]{2,}@[a-zA-Z]{2,}\b/g },
  // 13–19 digits with optional space/dash groups, Luhn-checked
  {
    tag: "CARD",
    re: /\b(?:\d[ -]?){12,18}\d\b/g,
    keep: (m) => luhnValid(m.replace(/\D/g, "")),
  },
  {
    tag: "PHONE",
    re: /(?<!\d)(?:\+?\d{1,3}[\s-]?)?(?:\(?\d{2,5}\)?[\s-]?)?\d{3,5}[\s-]?\d{4,5}\b/g,
    keep: (m) => {
      const n = m.replace(/\D/g, "").length;
      return n >= 10 && n <= 12;
    },
  },
  { tag: "DATE", re: /\b\d{4}-\d{2}-\d{2}\b|\b\d{1,2}\/\d{1,2}\/\d{2,4}\b/g },
  // Indian PIN code: 6 digits, first digit 1–9; not a price ("₹125000", "budget 125000", "1,25,000")
  {
    tag: "PIN",
    re: /(?<!\d|\d[,.]|(?:₹|Rs\.?|INR|under|below|budget|upto|up to|max|around)\s?)\b[1-9]\d{5}\b(?!\d|[,.]\d)/gi,
  },
  // Flat/house/door prefixed address up to the end of the clause
  {
    tag: "ADDRESS",
    re: new RegExp(
      `\\b(?:Flat|House|Door|Plot|H\\.?\\s?No\\.?|No\\.)\\s*[\\w/-]+,?[^\\n;]*?\\b(?:${ADDRESS_WORDS})\\b`,
      "gi",
    ),
  },
  // Numbered street address: "14, Gandhi Road", "22B Anna Nagar"
  {
    tag: "ADDRESS",
    re: new RegExp(`\\b\\d{1,5}[A-Za-z]?,?\\s+(?:[A-Z][a-z]+\\s){1,4}(?:${ADDRESS_WORDS})\\b`, "g"),
  },
  { tag: "NAME", re: /\b(?:Mr|Mrs|Ms|Dr|Shri|Smt)\.?\s+[A-Z][a-z]+(?:\s[A-Z][a-z]+)?/g },
];

export function redact(text: string): RedactResult {
  const counts = new Map<RedactionTag, number>();
  let out = text;
  for (const { tag, re, keep } of RULES) {
    out = out.replace(re, (m) => {
      if (keep && !keep(m)) return m;
      counts.set(tag, (counts.get(tag) ?? 0) + 1);
      return `[${tag}]`;
    });
  }
  const fields = [...counts.entries()].map(([tag, count]) => ({ tag, count }));
  return { text: out, fields, total: fields.reduce((n, f) => n + f.count, 0) };
}

/** Human labels for the Inspector / consent dialog. */
export const REDACTION_LABEL: Record<RedactionTag, string> = {
  EMAIL: "Email",
  UPI: "UPI ID",
  CARD: "Card number",
  PHONE: "Phone",
  DATE: "Date",
  PIN: "PIN code",
  ADDRESS: "Address",
  NAME: "Name",
};
