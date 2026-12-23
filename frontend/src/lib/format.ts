export function formatPrice(
  value: number | null | undefined,
  currency = "PHP",
): string {
  if (value == null || Number.isNaN(Number(value))) return "—";
  return new Intl.NumberFormat(undefined, {
    style: "currency",
    currency,
    maximumFractionDigits: Number(value) % 1 === 0 ? 0 : 2,
  }).format(Number(value));
}

export function formatDateTime(iso: string | null | undefined): string {
  if (!iso) return "—";
  try {
    return new Intl.DateTimeFormat(undefined, {
      dateStyle: "medium",
      timeStyle: "short",
    }).format(new Date(iso));
  } catch {
    return iso;
  }
}

export function formatRelativeTime(iso: string | null | undefined): string {
  if (!iso) return "Never checked";
  const ts = new Date(iso).getTime();
  if (Number.isNaN(ts)) return "—";
  const diffSec = Math.max(0, Math.floor((Date.now() - ts) / 1000));
  if (diffSec < 45) return "Just now";
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  const diffDay = Math.floor(diffHr / 24);
  if (diffDay < 7) return `${diffDay}d ago`;
  return formatDateTime(iso);
}

export function calcDropPercent(
  high: number | null | undefined,
  current: number | null | undefined,
): number | null {
  if (high == null || current == null || high <= 0 || current >= high) {
    return null;
  }
  const pct = Math.round(((high - current) / high) * 100);
  return pct > 0 ? pct : null;
}

export function stockLabel(status: string | null | undefined): string {
  switch (status) {
    case "IN_STOCK":
      return "In stock";
    case "OUT_OF_STOCK":
      return "Out of stock";
    case "UNKNOWN":
      return "Unknown";
    default:
      return "—";
  }
}

export function scrapeFailureLabel(
  reason: string | null | undefined,
): string {
  switch (reason) {
    case "VARIANT_MISSING":
      return "This color/size is no longer listed on Uniqlo.";
    case "PRODUCT_UNAVAILABLE":
      return "This product is no longer available on Uniqlo.";
    case "NETWORK":
      return "Could not reach Uniqlo (network error).";
    case "HTTP_5XX":
      return "Uniqlo temporarily failed (server error).";
    case "HTTP_4XX":
      return "Uniqlo rejected the request.";
    case "PARSE":
      return "Could not read Uniqlo’s response.";
    case "UNKNOWN":
      return "Last check failed.";
    default:
      return "Checks paused after repeated scrape failures.";
  }
}

export function formatVariant(parts: {
  colorName?: string | null;
  colorCode?: string | null;
  sizeName?: string | null;
  sizeCode?: string | null;
}): string | null {
  const color = parts.colorName?.trim() || parts.colorCode?.trim() || null;
  const size = parts.sizeName?.trim() || parts.sizeCode?.trim() || null;
  if (!color && !size) return null;
  if (color && size) return `${color} / ${size}`;
  return color ?? size;
}

export function colorOptionLabel(code: string, name: string | null | undefined): string {
  const display = code.replace(/^COL/i, "");
  return name?.trim() ? `${display} ${name}` : code;
}

export function sizeOptionLabel(code: string, name: string | null | undefined): string {
  return name?.trim() || code;
}

/** Approximate Uniqlo color dot swatch from Uniqlo color code or name. */
export function uniqloColorHex(
  code: string | null | undefined,
  name: string | null | undefined,
): string {
  const n = (name || "").toUpperCase();
  const c = (code || "").toUpperCase().replace(/^COL/, "");
  if (c === "00" || n.includes("WHITE")) return "#f8fafc";
  if (c === "01" || n.includes("OFF WHITE") || n.includes("NATURAL") || c === "30") return "#f5f0e6";
  if (c === "09" || n === "BLACK") return "#111827";
  if (n.includes("DARK GRAY") || c === "07" || c === "08") return "#374151";
  if (n.includes("GRAY") || n.includes("GREY") || c === "02" || c === "03" || c === "05") return "#9ca3af";
  if (n.includes("NAVY") || c === "69") return "#1e293b";
  if (n.includes("BLUE") || c.startsWith("6")) return "#3b82f6";
  if (n.includes("PINK") || c === "10" || c === "11" || c === "12") return "#f472b6";
  if (n.includes("RED") || n.includes("WINE") || c.startsWith("1")) return "#dc2626";
  if (n.includes("ORANGE") || c.startsWith("2")) return "#f97316";
  if (n.includes("BEIGE") || n.includes("KHAKI") || n.includes("BROWN") || c.startsWith("3")) return "#b48a60";
  if (n.includes("YELLOW") || n.includes("MUSTARD") || c.startsWith("4")) return "#eab308";
  if (n.includes("OLIVE") || n.includes("GREEN") || c.startsWith("5")) return "#15803d";
  if (n.includes("PURPLE") || n.includes("LAVENDER") || c.startsWith("7")) return "#7c3aed";
  return "#64748b";
}

export function cn(...parts: Array<string | false | null | undefined>): string {
  return parts.filter(Boolean).join(" ");
}
