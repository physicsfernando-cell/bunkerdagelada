import type { CoverageEvaluationResult } from "@/lib/geo";

export interface ValidatedCustomerAddress {
  cep: string;
  street: string;
  number: string;
  complement: string;
  neighborhood: string;
  city: string;
  uf: string;
  reference: string;
  lat: number;
  lng: number;
  geocodeSource: "gps" | "exact" | "street" | "neighborhood";
  coverage: CoverageEvaluationResult;
}

export interface CartItem {
  productId: string;
  quantity: number;
}
