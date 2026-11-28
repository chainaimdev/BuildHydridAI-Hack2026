/**
 * Demo catalog for HybridCart AI. Bundled with the app so search, matching and
 * ranking work fully offline on the device.
 *
 * Primary range: personal apparel and textiles (incl. fabric sold by the metre
 * for personal tailoring). Secondary: a small electronics range with rich specs
 * for Compare & Explain.
 *
 * All sellers are fictional and labelled "Demo seller". Prices are in INR.
 */
import type { Product, SellerQuote } from "@/lib/hybrid/types";

const APPAREL_SIZES = ["XS", "S", "M", "L", "XL", "XXL"];

/** Three demo quotes around a base price. Deterministic so tests are stable. */
function quotes(id: string, base: number, fee = 49): SellerQuote[] {
  return [
    { sellerId: `${id}-s1`, sellerName: "Demo seller · Kaveri Looms", unitPrice: base, deliveryDays: 4, deliveryFee: fee, rating: 4.6 },
    { sellerId: `${id}-s2`, sellerName: "Demo seller · Marina Threads", unitPrice: Math.round(base * 0.94), deliveryDays: 7, deliveryFee: fee + 30, rating: 4.2 },
    { sellerId: `${id}-s3`, sellerName: "Demo seller · Nilgiri Store", unitPrice: Math.round(base * 1.06), deliveryDays: 2, deliveryFee: 0, rating: 4.8 },
  ];
}

function eQuotes(id: string, base: number): SellerQuote[] {
  return [
    { sellerId: `${id}-e1`, sellerName: "Demo seller · Circuit Bazaar", unitPrice: base, deliveryDays: 3, deliveryFee: 0, rating: 4.5 },
    { sellerId: `${id}-e2`, sellerName: "Demo seller · Volt Corner", unitPrice: Math.round(base * 0.97), deliveryDays: 6, deliveryFee: 99, rating: 4.1 },
    { sellerId: `${id}-e3`, sellerName: "Demo seller · Prism Electronics", unitPrice: Math.round(base * 1.03), deliveryDays: 1, deliveryFee: 0, rating: 4.7 },
  ];
}

type ApparelSeed = Omit<Product, "quotes" | "unit" | "category" | "sizes"> & {
  price: number;
  sizes?: string[];
  category?: Product["category"];
  unit?: Product["unit"];
};

function apparel(p: ApparelSeed): Product {
  const { price, ...rest } = p;
  return {
    category: "apparel",
    unit: "piece",
    sizes: APPAREL_SIZES,
    ...rest,
    quotes: quotes(p.id, price),
  };
}

function fabric(p: Omit<ApparelSeed, "category" | "unit" | "sizes">): Product {
  const { price, ...rest } = p;
  return { ...rest, category: "fabric", unit: "metre", quotes: quotes(p.id, price, 39) };
}

export const CATALOG: Product[] = [
  // ---------------- Apparel ----------------
  apparel({ id: "ap-kurti-cotton-blue", name: "Indigo block-print cotton kurti", type: "kurti", brand: "Aranya", colors: ["blue", "indigo"], material: "cotton", styles: ["ethnic", "casual"], occasions: ["daily", "office"], description: "Straight-cut, knee length, hand block print, breathable for hot weather.", price: 899 }),
  apparel({ id: "ap-kurti-rayon-maroon", name: "Maroon rayon A-line kurti", type: "kurti", brand: "Saanjh", colors: ["maroon", "red"], material: "rayon", styles: ["ethnic", "festive"], occasions: ["festive", "party"], description: "Flared A-line with gold foil yoke; soft drape.", price: 1199 }),
  apparel({ id: "ap-kurti-linen-white", name: "White linen straight kurti", type: "kurti", brand: "Aranya", colors: ["white", "cream"], material: "linen", styles: ["minimal", "office"], occasions: ["office", "daily"], description: "Minimal, crisp linen with side slits and pockets.", price: 1499 }),
  apparel({ id: "ap-kurti-chanderi-green", name: "Bottle-green chanderi kurti", type: "kurti", brand: "Saanjh", colors: ["green"], material: "chanderi", styles: ["ethnic", "festive"], occasions: ["festive", "wedding"], description: "Light sheen chanderi with zari buttis; lined.", price: 1899 }),
  apparel({ id: "ap-saree-kanjivaram-red", name: "Red Kanjivaram silk saree", type: "saree", brand: "Kaveri Heritage", colors: ["red", "gold"], material: "silk", styles: ["ethnic", "festive"], occasions: ["wedding", "festive"], sizes: ["Free size"], description: "Pure mulberry silk, contrast zari border, with blouse piece.", price: 12499 }),
  apparel({ id: "ap-saree-cotton-mustard", name: "Mustard handloom cotton saree", type: "saree", brand: "Aranya", colors: ["yellow", "mustard"], material: "cotton", styles: ["ethnic", "casual"], occasions: ["daily", "office"], sizes: ["Free size"], description: "Lightweight handloom with temple border; easy to drape.", price: 1799 }),
  apparel({ id: "ap-saree-georgette-pink", name: "Blush georgette party saree", type: "saree", brand: "Saanjh", colors: ["pink"], material: "georgette", styles: ["festive", "party"], occasions: ["party", "wedding"], sizes: ["Free size"], description: "Sequin border, flowy georgette, stitched blouse in S–XL.", price: 2999 }),
  apparel({ id: "ap-shirt-oxford-white", name: "White Oxford cotton shirt", type: "shirt", brand: "Northline", colors: ["white"], material: "cotton", styles: ["formal", "office"], occasions: ["office", "interview"], description: "Regular fit, button-down collar, wrinkle-resistant finish.", price: 1299 }),
  apparel({ id: "ap-shirt-linen-sky", name: "Sky-blue linen casual shirt", type: "shirt", brand: "Northline", colors: ["blue", "sky blue"], material: "linen", styles: ["casual", "minimal"], occasions: ["daily", "travel"], description: "Relaxed fit, half sleeves, cool in humid weather.", price: 1599 }),
  apparel({ id: "ap-shirt-check-flannel", name: "Olive check flannel shirt", type: "shirt", brand: "Trailhead", colors: ["green", "olive"], material: "cotton flannel", styles: ["casual"], occasions: ["travel", "daily"], description: "Brushed flannel for cool evenings and hill trips.", price: 1399 }),
  apparel({ id: "ap-kurta-men-cream", name: "Men's cream cotton-silk kurta", type: "kurta", brand: "Kaveri Heritage", colors: ["cream", "white"], material: "cotton silk", styles: ["ethnic", "festive"], occasions: ["festive", "wedding"], description: "Mandarin collar, subtle self-weave, pairs with churidar.", price: 1999 }),
  apparel({ id: "ap-dress-midi-floral", name: "Floral wrap midi dress", type: "dress", brand: "Juniper", colors: ["pink", "multicolor"], material: "viscose", styles: ["casual", "party"], occasions: ["party", "brunch"], description: "Wrap front, flutter sleeves, tie waist.", price: 1699 }),
  apparel({ id: "ap-dress-shirt-navy", name: "Navy shirt dress", type: "dress", brand: "Juniper", colors: ["navy", "blue"], material: "cotton", styles: ["office", "minimal"], occasions: ["office", "daily"], description: "Belted shirt dress with pockets; knee length.", price: 1899 }),
  apparel({ id: "ap-dupatta-phulkari", name: "Phulkari embroidered dupatta", type: "dupatta", brand: "Saanjh", colors: ["orange", "multicolor"], material: "cotton", styles: ["ethnic", "festive"], occasions: ["festive", "wedding"], sizes: ["Free size"], description: "Hand-embroidered phulkari, 2.25 m length.", price: 1299 }),
  apparel({ id: "ap-palazzo-black", name: "Black rayon palazzo pants", type: "palazzo", brand: "Aranya", colors: ["black"], material: "rayon", styles: ["casual", "ethnic"], occasions: ["daily", "office"], description: "Elastic waist, wide leg, pairs with any kurti.", price: 699 }),

  // ---------------- Fabric by the metre (personal tailoring) ----------------
  fabric({ id: "fb-cotton-ajrakh", name: "Ajrakh hand-block cotton fabric", type: "fabric", brand: "Kutch Craft", colors: ["indigo", "red", "blue"], material: "cotton", styles: ["ethnic", "casual"], occasions: ["daily", "office"], description: "Natural-dye Ajrakh, 44\" width. Sold per metre — 2.5 m makes a kurti.", price: 420 }),
  fabric({ id: "fb-linen-natural", name: "Natural linen shirting fabric", type: "fabric", brand: "Northline Mills", colors: ["beige", "cream"], material: "linen", styles: ["minimal", "formal"], occasions: ["office", "daily"], description: "60 lea linen, 58\" width. 1.6 m makes a full-sleeve shirt.", price: 650 }),
  fabric({ id: "fb-silk-raw-gold", name: "Raw silk fabric, antique gold", type: "fabric", brand: "Kaveri Heritage", colors: ["gold", "yellow"], material: "silk", styles: ["festive", "ethnic"], occasions: ["wedding", "festive"], description: "Slubbed raw silk, 44\" width, for blouses and kurtas.", price: 890 }),
  fabric({ id: "fb-chanderi-peach", name: "Peach chanderi with zari buttis", type: "fabric", brand: "Saanjh", colors: ["peach", "pink"], material: "chanderi", styles: ["festive", "ethnic"], occasions: ["festive", "wedding"], description: "Light, translucent chanderi; lining recommended.", price: 560 }),
  fabric({ id: "fb-cotton-poplin-white", name: "White cotton poplin", type: "fabric", brand: "Northline Mills", colors: ["white"], material: "cotton", styles: ["formal", "office", "minimal"], occasions: ["office", "school"], description: "Smooth poplin for shirts and uniforms, 58\" width.", price: 240 }),

  // ---------------- Electronics (Compare & Explain showcase) ----------------
  {
    id: "el-hp-quietwave-700", name: "QuietWave 700 wireless headphones", category: "electronics", type: "headphones", brand: "Aurion",
    colors: ["black", "silver"], styles: ["premium"], occasions: ["travel", "work"], unit: "piece",
    description: "Over-ear headphones with adaptive noise cancellation.",
    specs: [
      { key: "anc", label: "Noise cancellation", value: "Adaptive ANC, 8 mics", plain: "Blocks steady noise like flights and fans very well." },
      { key: "battery", label: "Battery", value: "30 h (ANC on)", plain: "About a week of 4-hour daily use per charge." },
      { key: "codec", label: "Codecs", value: "SBC, AAC, LDAC", plain: "LDAC gives higher-quality sound on most Android phones." },
      { key: "weight", label: "Weight", value: "250 g", plain: "Light for over-ear; comfortable for long sessions." },
      { key: "mic", label: "Call quality", value: "Beamforming mics + wind filter", plain: "Clear voice on calls even outdoors." },
    ],
    pros: ["Excellent noise cancellation", "Long battery", "Clear calls"], cons: ["Premium price", "Not water resistant"],
    quotes: eQuotes("el-hp-quietwave-700", 24990),
  },
  {
    id: "el-hp-pulse-air", name: "Pulse Air true-wireless earbuds", category: "electronics", type: "headphones", brand: "Zentro",
    colors: ["white", "black"], styles: ["budget"], occasions: ["gym", "daily"], unit: "piece",
    description: "Compact earbuds with IPX5 sweat resistance.",
    specs: [
      { key: "anc", label: "Noise cancellation", value: "Basic ANC (25 dB)", plain: "Takes the edge off traffic noise; not flight-grade." },
      { key: "battery", label: "Battery", value: "7 h + 28 h case", plain: "A full working day, with several recharges in the case." },
      { key: "codec", label: "Codecs", value: "SBC, AAC", plain: "Standard Bluetooth quality; fine for most listening." },
      { key: "weight", label: "Weight", value: "4.6 g per bud", plain: "Barely noticeable in the ear." },
      { key: "water", label: "Water resistance", value: "IPX5", plain: "Safe with sweat and light rain; don't submerge." },
    ],
    pros: ["Affordable", "Sweat resistant", "Pocketable"], cons: ["Weaker ANC", "Average call mics"],
    quotes: eQuotes("el-hp-pulse-air", 3499),
  },
  {
    id: "el-hp-studio-neckband", name: "Studio Flex neckband", category: "electronics", type: "headphones", brand: "Aurion",
    colors: ["blue", "black"], styles: ["budget"], occasions: ["calls", "daily"], unit: "piece",
    description: "Neckband with magnetic buds and dual-device pairing.",
    specs: [
      { key: "anc", label: "Noise cancellation", value: "ENC for calls only", plain: "Reduces noise for the person you're calling, not for you." },
      { key: "battery", label: "Battery", value: "40 h", plain: "Charge roughly twice a month with daily use." },
      { key: "codec", label: "Codecs", value: "SBC, AAC", plain: "Standard Bluetooth quality." },
      { key: "weight", label: "Weight", value: "28 g", plain: "Light around the neck." },
      { key: "mic", label: "Call quality", value: "Dual mic ENC", plain: "Good for long work calls." },
    ],
    pros: ["Very long battery", "Hard to lose", "Good for calls"], cons: ["No real ANC", "Neckband style isn't for everyone"],
    quotes: eQuotes("el-hp-studio-neckband", 1999),
  },
  {
    id: "el-ph-nova-8", name: "Nova 8 smartphone (8 GB / 256 GB)", category: "electronics", type: "smartphone", brand: "Zentro",
    colors: ["black", "green"], styles: ["mid-range"], occasions: ["daily"], unit: "piece",
    description: "6.7\" AMOLED, 5000 mAh battery, 50 MP main camera.",
    specs: [
      { key: "display", label: "Display", value: "6.7\" AMOLED, 120 Hz", plain: "Bright, smooth scrolling; great for videos." },
      { key: "battery", label: "Battery", value: "5000 mAh, 67 W", plain: "A full day and more; 0→80% in about 30 min." },
      { key: "camera", label: "Main camera", value: "50 MP, OIS", plain: "Steady, sharp photos; good in daylight, fair at night." },
      { key: "chip", label: "Processor", value: "Mid-range 4 nm", plain: "Smooth for apps and casual games." },
      { key: "storage", label: "Memory", value: "8 GB RAM, 256 GB", plain: "Room for thousands of photos and many apps." },
      { key: "updates", label: "Software updates", value: "3 OS + 4 years security", plain: "Stays safe and current for about 4 years." },
    ],
    pros: ["Big battery", "Smooth display", "Fast charging"], cons: ["Average low-light photos", "Plastic frame"],
    quotes: eQuotes("el-ph-nova-8", 23999),
  },
  {
    id: "el-ph-orbit-pro", name: "Orbit Pro smartphone (12 GB / 256 GB)", category: "electronics", type: "smartphone", brand: "Aurion",
    colors: ["silver", "blue"], styles: ["premium"], occasions: ["daily", "photography"], unit: "piece",
    description: "Flagship camera phone with 3x telephoto and 7 years of updates.",
    specs: [
      { key: "display", label: "Display", value: "6.3\" LTPO OLED, 1–120 Hz", plain: "Very bright outdoors; saves battery when static." },
      { key: "battery", label: "Battery", value: "4600 mAh, 45 W", plain: "A full day for most people; not two." },
      { key: "camera", label: "Main camera", value: "50 MP + 3x tele + ultrawide", plain: "Excellent photos, including zoom and night shots." },
      { key: "chip", label: "Processor", value: "Flagship 3 nm", plain: "Fastest class; handles heavy games and on-device AI." },
      { key: "storage", label: "Memory", value: "12 GB RAM, 256 GB", plain: "Plenty for years of use." },
      { key: "updates", label: "Software updates", value: "7 years OS + security", plain: "Supported until about 2033." },
    ],
    pros: ["Best-in-class camera", "Long software support", "Compact"], cons: ["Expensive", "Slower charging"],
    quotes: eQuotes("el-ph-orbit-pro", 69999),
  },
  {
    id: "el-lt-slate-14", name: "Slate 14 thin laptop (16 GB / 512 GB)", category: "electronics", type: "laptop", brand: "Northbyte",
    colors: ["grey"], styles: ["portable"], occasions: ["work", "study"], unit: "piece",
    description: "1.2 kg ultraportable with an all-day battery.",
    specs: [
      { key: "display", label: "Display", value: "14\" 2.8K OLED", plain: "Very sharp and colourful; good for photos and long reading." },
      { key: "battery", label: "Battery", value: "Up to 15 h", plain: "A full workday plus evening without the charger." },
      { key: "chip", label: "Processor", value: "Efficient 8-core, NPU 45 TOPS", plain: "Smooth for office work; can run on-device AI features." },
      { key: "storage", label: "Memory", value: "16 GB RAM, 512 GB SSD", plain: "Comfortable for many tabs and apps at once." },
      { key: "weight", label: "Weight", value: "1.2 kg", plain: "Easy to carry daily in a backpack." },
    ],
    pros: ["Very light", "All-day battery", "Excellent screen"], cons: ["Few ports", "Not for heavy gaming"],
    quotes: eQuotes("el-lt-slate-14", 82990),
  },
  {
    id: "el-lt-forge-16", name: "Forge 16 performance laptop (32 GB / 1 TB)", category: "electronics", type: "laptop", brand: "Northbyte",
    colors: ["black"], styles: ["performance"], occasions: ["gaming", "creative work"], unit: "piece",
    description: "16\" performance laptop with a dedicated GPU.",
    specs: [
      { key: "display", label: "Display", value: "16\" 2.5K IPS, 165 Hz", plain: "Smooth for games; good, not OLED-level colour." },
      { key: "battery", label: "Battery", value: "Up to 6 h", plain: "Plan to work near a charger." },
      { key: "chip", label: "Processor", value: "14-core + RTX-class GPU", plain: "Handles video editing, 3D and modern games." },
      { key: "storage", label: "Memory", value: "32 GB RAM, 1 TB SSD", plain: "Lots of space for big projects and games." },
      { key: "weight", label: "Weight", value: "2.3 kg", plain: "Heavy to carry every day." },
    ],
    pros: ["Powerful GPU", "Lots of memory", "Fast display"], cons: ["Heavy", "Short battery"],
    quotes: eQuotes("el-lt-forge-16", 134990),
  },
];

export function getProduct(id: string): Product | undefined {
  return CATALOG.find((p) => p.id === id);
}

export const ELECTRONICS = CATALOG.filter((p) => p.category === "electronics");

/** All brands in the catalog (for the profile editor). */
export const BRANDS = [...new Set(CATALOG.map((p) => p.brand))].sort();

export const STYLES = ["ethnic", "casual", "formal", "festive", "office", "minimal", "party"];

export const COLORS = ["black", "white", "cream", "blue", "navy", "green", "red", "maroon", "pink", "yellow", "gold", "grey"];

/** Format INR the Indian way (₹1,24,990). */
export function inr(n: number): string {
  return "₹" + Math.round(n).toLocaleString("en-IN");
}
