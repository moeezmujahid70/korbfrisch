export type Locale = "de" | "en";
export type Category = "meat" | "groceries" | "masalas" | "meal_boxes";
export type PaymentMethod = "cash" | "bank_transfer";
export const LEGAL_KINDS = ["imprint", "privacy", "terms", "returns"] as const;
export type LegalKind = (typeof LEGAL_KINDS)[number];
export type LegalText = { text_de: string; text_en: string };
export type PackUnit = "g" | "ml";

export type ProductOption = {
  id: number;
  name_de: string | null;
  name_en: string | null;
  explanation_de: string | null;
  explanation_en: string | null;
  pieces: string | null;
  serves: string | null;
  pack_amount: number;
  pack_unit: PackUnit;
  pack_approx: boolean;
  price_cents: number;
  price_per_kg_cents: number;
  available: boolean;
  is_default: boolean;
};

export type Product = {
  id: number;
  slug: string;
  category: Category;
  name_de: string;
  name_en: string;
  description_de: string;
  description_en: string;
  origin_de: string | null;
  origin_en: string | null;
  ingredients_de: string | null;
  ingredients_en: string | null;
  allergens_de: string | null;
  allergens_en: string | null;
  storage_de: string | null;
  storage_en: string | null;
  producer_de: string | null;
  producer_en: string | null;
  nutrition_de: string | null;
  nutrition_en: string | null;
  image_key: string | null;
  available: boolean;
  /** Ids of matching products, best first. */
  goes_with: number[];
  options: ProductOption[];
};

export type DeliveryDay = { id: number; date: string; deadline_at: string };

export type ShopSettings = {
  min_order_cents: number;
  delivery_fee_cents: number;
  /** Goods of this value are delivered free. Null when switched off. */
  free_delivery_from_cents: number | null;
  notice: LegalText | null;
  whatsapp_number: string;
  demo_mode: boolean;
  /** Customers can log in. Needs the email service. */
  accounts: boolean;
};

/** Only what is known. Everything else stays hidden in the shop. */
export type ShopInfo = {
  phone: string | null;
  email: string | null;
  /** The name in https://t.me/name. */
  telegram: string | null;
  halal: {
    text_de: string;
    text_en: string;
    valid_until: string | null;
    certificate_key: string | null;
  } | null;
  /** Published legal pages. */
  legal: LegalKind[];
};

export type Catalogue = {
  products: Product[];
  delivery_days: DeliveryDay[];
  settings: ShopSettings;
  info: ShopInfo;
};

export type OrderItem = {
  name_de: string;
  name_en: string;
  option_name_de: string | null;
  option_name_en: string | null;
  pack_amount: number;
  pack_unit: PackUnit;
  unit_price_cents: number;
  quantity: number;
};

export type Order = {
  public_code: string;
  number: string;
  source: "website" | "website_whatsapp" | "whatsapp_chat" | "telegram_chat";
  status: "new" | "confirmed" | "packed" | "delivered" | "cancelled";
  delivery_date: string;
  payment_method: PaymentMethod;
  items: OrderItem[];
  delivery_fee_cents: number;
  coupon_code: string | null;
  /** Already taken off the totals. */
  estimated_discount_cents: number;
  final_discount_cents: number | null;
  estimated_total_cents: number;
  final_total_cents: number | null;
};

export type OrderRequest = {
  client_token: string;
  source: "website" | "website_whatsapp";
  locale: Locale;
  name: string;
  phone: string;
  email: string;
  address: string;
  room: string;
  note: string;
  delivery_day_id: number;
  payment_method: PaymentMethod;
  items: { option_id: number; quantity: number }[];
  coupon: string | null;
  expected_total_cents: number;
  website: string;
};
