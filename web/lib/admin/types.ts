import type {
  Category,
  DeliveryDay,
  LegalKind,
  LegalText,
  Locale,
  Order,
  OrderItem,
  PaymentMethod,
  Product,
  ProductOption,
} from "@/lib/api";
import type { Coupon, CouponKind, CouponReason } from "@/lib/coupon";

export type OrderStatus = Order["status"];
export type OrderSource = Order["source"];

export const STATUSES: OrderStatus[] = ["new", "confirmed", "packed", "delivered", "cancelled"];
export const SOURCES: OrderSource[] = [
  "website",
  "website_whatsapp",
  "whatsapp_chat",
  "telegram_chat",
];

export type OrderRow = {
  id: number;
  number: string;
  name: string;
  source: OrderSource;
  status: OrderStatus;
  paid: boolean;
  delivery_date: string;
  /** The final total if there is one, otherwise the estimate. */
  total_cents: number;
  is_final: boolean;
  created_at: string;
};

export type AdminItem = OrderItem & {
  id: number;
  category: Category;
  final_weight_g: number | null;
  final_price_cents: number | null;
};

export type AdminOrder = OrderRow & {
  public_code: string;
  locale: Locale;
  phone: string;
  email: string | null;
  address: string;
  room: string | null;
  note: string | null;
  payment_method: PaymentMethod;
  delivery_fee_cents: number;
  coupon_code: string | null;
  coupon_kind: CouponKind | null;
  coupon_value: number | null;
  /** Already taken off the totals. */
  estimated_discount_cents: number;
  final_discount_cents: number | null;
  estimated_total_cents: number;
  items: AdminItem[];
};

export type CustomerRow = {
  id: number;
  name: string | null;
  email: string;
  phone: string | null;
  created_at: string;
  /** Without cancelled orders, like the total. */
  orders: number;
  total_cents: number;
};

export type CustomerPage = {
  customers: CustomerRow[];
  next: number | null;
  /** Customers can log in. Needs the email service. */
  accounts: boolean;
};

export type CustomerDetail = CustomerRow & {
  address: string | null;
  room: string | null;
  payment_method: PaymentMethod | null;
  recent: OrderRow[];
};

/** Why a coupon would not work for a customer. The founder can use it anyway. */
export type CouponProblem = CouponReason | "paused";

export type AdminCoupon = Coupon & {
  id: number;
  starts_on: string;
  /** Null means no limit. */
  max_uses: number | null;
  max_uses_per_phone: number | null;
  note: string | null;
  state: "active" | "planned" | "ended" | "used_up" | "paused";
  /** Without cancelled orders. */
  uses: number;
  discount_cents: number;
  sales_cents: number;
};

export type OrderPage = { orders: OrderRow[]; next: number | null };

export type AlertProblem = {
  /** Both empty for an alert about a message. */
  order_id: number | null;
  number: string | null;
  kind: "telegram" | "alert_email" | "confirmation_email";
};

export type Today = {
  alerts: { ready: boolean; problems: AlertProblem[] };
  new_orders: OrderRow[];
  /** Confirmed or packed for a day that has passed. */
  overdue: OrderRow[];
  deliveries: OrderRow[];
  unpaid: { count: number; total_cents: number; orders: OrderRow[] };
  next_day: DeliveryDay | null;
  open_days: number;
  /** The shop hides the halal page then. */
  halal_expired: boolean;
  open_messages: number;
  /** Nearest day from today on that has orders. */
  butcher_day: { id: number; date: string } | null;
};

export type OrderOptions = {
  products: Product[];
  delivery_days: (DeliveryDay & { orderable: boolean; full: boolean })[];
  min_order_cents: number;
  delivery_fee_cents: number;
  free_delivery_from_cents: number | null;
};

export type AdminOption = ProductOption & { hidden: boolean };
export type AdminProduct = Omit<Product, "options"> & {
  hidden: boolean;
  /** Goes up with every edit. */
  version: number;
  options: AdminOption[];
};

export type AdminDay = DeliveryDay & {
  /** Berlin time in the form a date field uses, like 2027-03-28T18:00. */
  deadline: string;
  is_open: boolean;
  orderable: boolean;
  /** Without cancelled orders. */
  orders: number;
  /** Has as many orders as the founder can deliver. The shop does not offer it then. */
  full: boolean;
};

/** Null switches a rule off. */
export type AdminSettings = {
  min_order_cents: number;
  delivery_fee_cents: number;
  free_delivery_from_cents: number | null;
  max_orders_per_day: number | null;
  notice_de: string | null;
  notice_en: string | null;
  notice_until: string | null;
};

export type AdminMessage = {
  id: number;
  name: string;
  /** Phone number or email address. */
  contact: string;
  text: string;
  done: boolean;
  created_at: string;
};

export type AdminInfo = {
  phone: string | null;
  email: string | null;
  telegram: string | null;
  halal_de: string | null;
  halal_en: string | null;
  halal_valid_until: string | null;
  certificate_key: string | null;
};

export type ButcherLine = {
  name_de: string;
  name_en: string;
  option_name_de: string | null;
  option_name_en: string | null;
  pack_amount: number;
  approx: boolean;
  packs: number;
  total_g: number;
};

export type ButcherList = {
  date: string;
  orders: number;
  /** New orders with meat that still have to be confirmed. */
  waiting: number;
  total_g: number;
  lines: ButcherLine[];
};

type Amount = { orders: number; total_cents: number };

export type Report = {
  from: string;
  to: string;
  statuses: Record<OrderStatus, number>;
  /** Without cancelled orders. */
  sales: Amount & {
    average_cents: number | null;
    final_cents: number;
    estimated_cents: number;
    /** Part of the estimate. */
    unconfirmed_cents: number;
    /** Given with coupons, already taken off. */
    discount_cents: number;
  };
  unpaid: Amount;
  sources: (Amount & { source: OrderSource })[];
  days: (Amount & { date: string })[];
  top: {
    name_de: string;
    name_en: string;
    option_name_de: string | null;
    option_name_en: string | null;
    packs: number;
    total_cents: number;
  }[];
  customers: { total: number; repeat: number };
};

export type Launch = {
  open: boolean;
  opened_at: string | null;
  /** What the API checks itself. */
  points: Record<
    "products" | "legal" | "contact" | "halal" | "alerts" | "delivery_days" | "demo_orders",
    boolean
  >;
  /** What the founder ticks. */
  checks: Record<
    | "food_business"
    | "trade"
    | "residence"
    | "meat_rules"
    | "hygiene"
    | "butcher"
    | "insurance"
    | "tax"
    | "legal_texts"
    | "contract"
    | "nutrition"
    | "prices"
    | "offers",
    boolean
  >;
  /** Visible products with missing details. */
  products: {
    id: number;
    name_de: string;
    name_en: string;
    missing: ("ingredients" | "allergens" | "storage" | "producer" | "origin")[];
  }[];
  legal: Record<LegalKind, boolean>;
};

export type AdminLegal = LegalText & { published: boolean; draft_de: string; draft_en: string };
