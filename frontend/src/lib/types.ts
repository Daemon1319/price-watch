export type Site = "UNIQLO";

export type StockStatus = "IN_STOCK" | "OUT_OF_STOCK" | "UNKNOWN";

export type TrackedItemStatus = "ACTIVE" | "PAUSED";

export type ScrapeFailureReason =
  | "NETWORK"
  | "HTTP_4XX"
  | "HTTP_5XX"
  | "VARIANT_MISSING"
  | "PRODUCT_UNAVAILABLE"
  | "PARSE"
  | "UNKNOWN";

export interface AuthUser {
  id: string;
  email: string;
}

export interface ProblemDetail {
  type?: string;
  title?: string;
  status?: number;
  detail?: string;
  instance?: string;
  fieldErrors?: Record<string, string>;
  timestamp?: string;
}

export interface PageResponse<T> {
  content: T[];
  page: number;
  size: number;
  totalElements: number;
}

export interface TrackedItem {
  id: string;
  productId: string;
  productName: string | null;
  url: string;
  site: Site;
  lastKnownPrice: number | null;
  lowestPrice?: number | null;
  highestPrice?: number | null;
  lastKnownStockStatus: StockStatus | null;
  thumbnailUrl: string | null;
  colorCode: string | null;
  colorName: string | null;
  sizeCode: string | null;
  sizeName: string | null;
  priceThreshold: number | null;
  notifyOnRestockOnly: boolean;
  status: TrackedItemStatus;
  createdAt: string;
  lastCheckedAt?: string | null;
  healthy?: boolean;
  lastFailureReason?: ScrapeFailureReason | null;
  lastFailureDetail?: string | null;
}

export interface CreateTrackedItemRequest {
  url: string;
  colorCode?: string | null;
  sizeCode?: string | null;
  priceThreshold?: number | null;
  notifyOnRestockOnly: boolean;
}

export interface UpdateTrackedItemRequest {
  priceThreshold?: number | null;
  clearPriceThreshold?: boolean;
  notifyOnRestockOnly?: boolean;
  status?: TrackedItemStatus;
}

export interface Product {
  id: string;
  name: string | null;
  url: string;
  site: Site;
  lastKnownPrice: number | null;
  lastKnownStockStatus: StockStatus | null;
  thumbnailUrl: string | null;
  colorCode: string | null;
  colorName: string | null;
  sizeCode: string | null;
  sizeName: string | null;
  lastCheckedAt: string | null;
  healthy: boolean;
  lastFailureReason?: ScrapeFailureReason | null;
  lastFailureDetail?: string | null;
}

export interface ProductVariantsResponse {
  productName: string | null;
  productId: string | null;
  baseUrl: string;
  colors: ColorOption[];
  sizes: SizeOption[];
  variants: ProductVariantOption[];
}

export interface ColorOption {
  code: string;
  name: string | null;
  displayCode: string | null;
}

export interface SizeOption {
  code: string;
  name: string | null;
  displayCode: string | null;
}

export interface ProductVariantOption {
  colorCode: string;
  colorName: string | null;
  sizeCode: string;
  sizeName: string | null;
  price: number | null;
  stockStatus: StockStatus | null;
  thumbnailUrl: string | null;
}

export interface PriceHistoryPoint {
  price: number | null;
  stockStatus: StockStatus | null;
  recordedAt: string;
}

export interface DashboardSummary {
  totalTrackedItems: number;
  inStockCount?: number;
  pausedCount?: number;
  recentPriceDrops: PriceDropEntry[];
  unhealthyCount: number;
}

export interface PriceDropEntry {
  trackedItemId: string;
  productName: string | null;
  thumbnailUrl?: string | null;
  colorName?: string | null;
  sizeName?: string | null;
  oldPrice: number;
  newPrice: number;
  changedAt: string;
}
