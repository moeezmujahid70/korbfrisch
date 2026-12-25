import type {
  Category,
  DeliveryDay,
  Locale,
  Order,
  OrderItem,
  PaymentMethod,
  Product,
  ProductOption,
} from "@/lib/api";

export type OrderStatus = Order["status"];
export type OrderSource = Order["source"];

export const STATUSES: OrderStatus[] = ["new", "confirmed", "packed", "delivered", "cancelled"];
export const SOURCES: OrderSource[] = ["website", "website_whatsapp", "whatsapp_chat"];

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
  estimated_total_cents: number;
  items: AdminItem[];
};

export type OrderPage = { orders: OrderRow[]; next: number | null };

export type Today = {
  new_orders: OrderRow[];
  /** Confirmed or packed for a day that has passed. */
  overdue: OrderRow[];
  deliveries: OrderRow[];
  unpaid: { count: number; total_cents: number; orders: OrderRow[] };
  next_day: DeliveryDay | null;
  open_days: number;
};

export type OrderOptions = {
  products: Product[];
  delivery_days: (DeliveryDay & { orderable: boolean })[];
  min_order_cents: number;
  delivery_fee_cents: number;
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
};

export type AdminSettings = { min_order_cents: number; delivery_fee_cents: number };
