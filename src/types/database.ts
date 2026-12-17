export type ProductCategory =
  | "cervejas"
  | "destilados"
  | "combos"
  | "energeticos_sem_alcool"
  | "gelo_conveniencia";

export type OrderStatus =
  | "aguardando_pagamento"
  | "pago"
  | "em_separacao"
  | "saiu_para_entrega"
  | "entregue"
  | "cancelado";

export type PaymentStatus =
  | "pending"
  | "approved"
  | "rejected"
  | "cancelled"
  | "expired"
  | "refunded";

export interface DeliveryTier {
  max_km: number;
  fee_cents: number;
  eta_min: number;
  eta_max: number;
}

export type LatLngTuple = [number, number];

export interface StoreSettings {
  id: number;
  store_name: string;
  is_open: boolean;
  origin_lat: number;
  origin_lng: number;
  min_order_cents: number;
  max_distance_km: number;
  urban_tortuosity_factor: number;
  delivery_tiers: DeliveryTier[];
  coverage_polygon: LatLngTuple[];
  pix_expiration_minutes: number;
  whatsapp_support: string;
  updated_at: string;
}

export interface Product {
  id: string;
  name: string;
  slug: string;
  description: string | null;
  category: ProductCategory;
  price_cents: number;
  ifood_price_cents?: number | null;
  image_url: string | null;
  volume_label: string | null;
  stock_quantity: number;
  is_active: boolean;
  is_order_bump: boolean;
  sort_order: number;
  created_at: string;
  updated_at: string;
}

export interface Order {
  id: string;
  order_number: number;
  tracking_token: string;
  customer_name: string;
  customer_phone: string;
  customer_cpf: string | null;
  address_cep: string;
  address_street: string;
  address_number: string;
  address_complement: string | null;
  address_neighborhood: string;
  address_city: string;
  address_reference: string | null;
  delivery_lat: number;
  delivery_lng: number;
  distance_km: number;
  estimated_minutes_min: number;
  estimated_minutes_max: number;
  subtotal_cents: number;
  delivery_fee_cents: number;
  total_cents: number;
  status: OrderStatus;
  payment_status: PaymentStatus;
  payment_provider: string;
  mp_payment_id: string | null;
  pix_qr_code: string | null;
  pix_qr_code_base64: string | null;
  pix_expires_at: string | null;
  paid_at: string | null;
  accepted_at: string | null;
  dispatched_at: string | null;
  delivered_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface OrderItem {
  id: string;
  order_id: string;
  product_id: string | null;
  product_name_snapshot: string;
  unit_price_cents_snapshot: number;
  quantity: number;
  total_cents: number;
}

export interface OrderWithItems extends Order {
  order_items: OrderItem[];
}

export interface OrderRealtimeSignal {
  order_id: string;
  order_number: number;
  status: OrderStatus;
  payment_status: PaymentStatus;
  updated_at: string;
}

