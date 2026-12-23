"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import {
  FormEvent,
  Suspense,
  useCallback,
  useEffect,
  useMemo,
  useState,
} from "react";
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { RequireAuth } from "@/components/auth/require-auth";
import {
  Badge,
  Button,
  Card,
  Checkbox,
  ErrorAlert,
  Input,
  Label,
  Skeleton,
  Spinner,
  TextLink,
} from "@/components/ui";
import {
  getPriceHistory,
  reenableChecks,
  requestProductCheck,
} from "@/lib/api/products";
import {
  deleteTrackedItem,
  getTrackedItem,
  updateTrackedItem,
} from "@/lib/api/tracked-items";
import {
  calcDropPercent,
  cn,
  formatDateTime,
  formatPrice,
  formatRelativeTime,
  formatVariant,
  scrapeFailureLabel,
  stockLabel,
  uniqloColorHex,
} from "@/lib/format";
import { useRetryCooldown } from "@/lib/hooks/use-retry-cooldown";
import type {
  PriceHistoryPoint,
  TrackedItem,
  TrackedItemStatus,
} from "@/lib/types";

function ItemDetailContent() {
  const searchParams = useSearchParams();
  const id = searchParams.get("id") || "";
  const router = useRouter();

  const [item, setItem] = useState<TrackedItem | null>(null);
  const [history, setHistory] = useState<PriceHistoryPoint[]>([]);
  const [error, setError] = useState<unknown>(null);
  const [loading, setLoading] = useState(Boolean(id));

  const [threshold, setThreshold] = useState("");
  const [restockOnly, setRestockOnly] = useState(false);
  const [status, setStatus] = useState<TrackedItemStatus>("ACTIVE");
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<unknown>(null);
  const [saveOk, setSaveOk] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [reenabling, setReenabling] = useState(false);
  const [checking, setChecking] = useState(false);
  const [checkHint, setCheckHint] = useState<string | null>(null);

  const saveCooldown = useRetryCooldown(saveError);
  const saveBlocked = saving || saveCooldown > 0;

  const applyLoadedItem = useCallback((data: TrackedItem) => {
    setItem(data);
    setThreshold(
      data.priceThreshold != null ? String(data.priceThreshold) : "",
    );
    setRestockOnly(data.notifyOnRestockOnly);
    setStatus(data.status);
  }, []);

  const reload = useCallback(async () => {
    if (!id) return;
    setError(null);
    try {
      const data = await getTrackedItem(id);
      applyLoadedItem(data);
      try {
        const h = await getPriceHistory(data.productId, { size: 100 });
        setHistory([...h.content].reverse());
      } catch {
        setHistory([]);
      }
    } catch (err) {
      setError(err);
    } finally {
      setLoading(false);
    }
  }, [id, applyLoadedItem]);

  useEffect(() => {
    if (!id) return;
    let active = true;
    (async () => {
      try {
        const data = await getTrackedItem(id);
        if (!active) return;
        applyLoadedItem(data);
        try {
          const h = await getPriceHistory(data.productId, { size: 100 });
          if (active) setHistory([...h.content].reverse());
        } catch {
          if (active) setHistory([]);
        }
      } catch (err) {
        if (active) setError(err);
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [id, applyLoadedItem]);

  const lastCheckedAt = item?.lastCheckedAt ?? null;
  const chartData = useMemo(() => {
    const pts = history
      .filter((h) => h.price != null)
      .map((h) => ({
        t: new Date(h.recordedAt).getTime(),
        label: formatDateTime(h.recordedAt),
        price: Number(h.price),
      }));
    if (pts.length === 1 && lastCheckedAt) {
      const checkedTs = new Date(lastCheckedAt).getTime();
      if (checkedTs > pts[0].t + 1000) {
        return [
          pts[0],
          {
            t: checkedTs,
            label: formatDateTime(lastCheckedAt),
            price: pts[0].price,
          },
        ];
      }
    }
    return pts;
  }, [history, lastCheckedAt]);

  async function onSave(e: FormEvent) {
    e.preventDefault();
    if (saveBlocked) return;
    if (saveError != null) setSaveError(null);
    setSaveOk(false);
    setSaving(true);
    try {
      const trimmed = threshold.trim();
      const clearPriceThreshold = trimmed === "";
      const priceThreshold = clearPriceThreshold ? null : Number(trimmed);
      if (
        priceThreshold != null &&
        (Number.isNaN(priceThreshold) || priceThreshold < 0)
      ) {
        throw new Error("Minimum drop amount must be 0 or greater.");
      }
      const updated = await updateTrackedItem(id, {
        priceThreshold,
        clearPriceThreshold,
        notifyOnRestockOnly: restockOnly,
        status,
      });
      applyLoadedItem(updated);
      setSaveOk(true);
    } catch (err) {
      setSaveError(err);
      setSaveOk(false);
    } finally {
      setSaving(false);
    }
  }

  function markFormDirty() {
    if (saveOk) setSaveOk(false);
  }

  async function onDelete() {
    if (!confirm("Stop tracking this SKU? This cannot be undone.")) return;
    setDeleting(true);
    try {
      await deleteTrackedItem(id);
      router.replace("/items");
    } catch (err) {
      setSaveError(err);
      setDeleting(false);
    }
  }

  async function onReenable() {
    if (!item) return;
    setReenabling(true);
    setError(null);
    try {
      const p = await reenableChecks(item.productId);
      setItem((prev) =>
        prev
          ? {
              ...prev,
              healthy: p.healthy,
              lastFailureReason: p.lastFailureReason,
              lastFailureDetail: p.lastFailureDetail,
              lastCheckedAt: p.lastCheckedAt,
            }
          : prev,
      );
      setCheckHint("Checks re-enabled. Tap Refresh now to test a fresh scrape.");
    } catch (err) {
      setError(err);
    } finally {
      setReenabling(false);
    }
  }

  async function onCheckNow() {
    if (!item) return;
    setChecking(true);
    setError(null);
    setCheckHint(null);
    try {
      await requestProductCheck(item.productId);
      await reload();
      setCheckHint("Latest price and stock fetched from Uniqlo.");
    } catch (err) {
      setError(err);
    } finally {
      setChecking(false);
    }
  }

  const effectiveError = !id ? new Error("Missing tracked item ID.") : error;

  if (loading && !item) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-8 w-32" />
        <Skeleton className="h-52" />
        <div className="grid gap-4 lg:grid-cols-2">
          <Skeleton className="h-64" />
          <Skeleton className="h-64" />
        </div>
      </div>
    );
  }

  if (effectiveError && !item) {
    return (
      <div className="space-y-4">
        <ErrorAlert error={effectiveError} />
        <Link href="/items">
          <Button variant="secondary">← Back to Watchlist</Button>
        </Link>
      </div>
    );
  }

  if (!item) return null;

  const unhealthy = item.healthy === false;
  const variant = formatVariant(item);
  const swatch = uniqloColorHex(item.colorCode, item.colorName);
  const dropPct = calcDropPercent(item.highestPrice, item.lastKnownPrice);
  const atLowest =
    item.lastKnownPrice != null &&
    item.lowestPrice != null &&
    item.highestPrice != null &&
    item.highestPrice > item.lowestPrice &&
    item.lastKnownPrice <= item.lowestPrice;

  return (
    <div className="space-y-5">
      {/* Top breadcrumb + actions */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Link
          href="/items"
          className="inline-flex items-center gap-1.5 rounded-xl px-2.5 py-1.5 text-sm font-medium text-[var(--muted)] transition-colors hover:bg-[var(--surface-muted)] hover:text-[var(--foreground)]"
        >
          ← Watchlist
        </Link>
        <div className="flex items-center gap-2">
          <Button
            variant="secondary"
            size="sm"
            onClick={onCheckNow}
            disabled={checking}
          >
            {checking ? (
              <>
                <Spinner /> Refreshing…
              </>
            ) : (
              "Refresh now"
            )}
          </Button>
          <a
            href={item.url}
            target="_blank"
            rel="noreferrer"
            className="inline-flex min-h-9 items-center gap-1.5 rounded-xl bg-[var(--accent)] px-3.5 text-xs font-semibold text-white shadow-xs transition-colors hover:bg-[var(--accent-hover)]"
          >
            Open Uniqlo ↗
          </a>
        </div>
      </div>

      <ErrorAlert error={error} />
      {checkHint && (
        <div className="flex items-center justify-between rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3.5 py-2.5 text-xs font-medium text-[var(--muted)]">
          <span>{checkHint}</span>
          <button
            type="button"
            onClick={() => setCheckHint(null)}
            className="cursor-pointer px-1 text-sm hover:text-[var(--foreground)]"
          >
            ×
          </button>
        </div>
      )}

      {/* Hero SKU Card */}
      <Card
        className={
          unhealthy ? "border-[var(--danger)]/40" : undefined
        }
      >
        <div className="flex flex-col gap-5 sm:flex-row sm:items-start">
          {item.thumbnailUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={item.thumbnailUrl}
              alt=""
              className="mx-auto size-32 shrink-0 rounded-2xl border border-[var(--border)] bg-[var(--surface-muted)] object-cover sm:mx-0 sm:size-36"
            />
          ) : (
            <div className="mx-auto flex size-32 shrink-0 items-center justify-center rounded-2xl bg-[var(--surface-muted)] text-xs font-bold text-[var(--muted)] sm:mx-0 sm:size-36">
              {item.site}
            </div>
          )}

          <div className="min-w-0 flex-1 space-y-4">
            <div>
              <div className="mb-2 flex flex-wrap items-center gap-1.5">
                <Badge
                  dot
                  tone={
                    item.lastKnownStockStatus === "IN_STOCK"
                      ? "success"
                      : item.lastKnownStockStatus === "OUT_OF_STOCK"
                        ? "danger"
                        : "neutral"
                  }
                >
                  {stockLabel(item.lastKnownStockStatus)}
                </Badge>
                <Badge tone={item.status === "ACTIVE" ? "info" : "warn"}>
                  {item.status === "ACTIVE" ? "Watching" : "Paused"}
                </Badge>
                {unhealthy && <Badge tone="danger">Scraper issue</Badge>}
                {dropPct != null && (
                  <Badge tone="success">-{dropPct}% off peak</Badge>
                )}
                {atLowest && <Badge tone="success">All-time low</Badge>}
              </div>

              <h1 className="text-xl font-bold tracking-tight sm:text-2xl">
                {item.productName || "Tracked Uniqlo SKU"}
              </h1>

              <div className="mt-2 flex flex-wrap items-center gap-3 text-xs text-[var(--muted)]">
                {variant && (
                  <span className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--surface-muted)] px-2.5 py-1 font-semibold text-[var(--foreground)]">
                    <span
                      className="size-3 rounded-full border border-black/15"
                      style={{ backgroundColor: swatch }}
                      aria-hidden
                    />
                    {variant}
                  </span>
                )}
                <span>Checked {formatRelativeTime(item.lastCheckedAt)}</span>
                <span>·</span>
                <span>Added {formatDateTime(item.createdAt)}</span>
              </div>
            </div>

            {/* 3-Col Price Comparison Strip */}
            <div className="grid grid-cols-3 gap-2.5 rounded-2xl border border-[var(--border)] bg-[var(--surface-muted)]/35 p-3 sm:gap-4 sm:p-3.5">
              <div>
                <p className="text-[0.68rem] font-semibold uppercase tracking-wider text-[var(--muted)]">
                  Current
                </p>
                <p className="mt-0.5 text-lg font-bold tabular-nums sm:text-2xl">
                  {formatPrice(item.lastKnownPrice)}
                </p>
              </div>
              <div>
                <p className="text-[0.68rem] font-semibold uppercase tracking-wider text-[var(--muted)]">
                  Lowest seen
                </p>
                <p className="mt-0.5 text-lg font-bold tabular-nums text-[var(--success)] sm:text-2xl">
                  {formatPrice(item.lowestPrice ?? item.lastKnownPrice)}
                </p>
              </div>
              <div>
                <p className="text-[0.68rem] font-semibold uppercase tracking-wider text-[var(--muted)]">
                  Highest seen
                </p>
                <p className="mt-0.5 text-lg font-bold tabular-nums text-[var(--muted)] sm:text-2xl">
                  {formatPrice(item.highestPrice ?? item.lastKnownPrice)}
                </p>
              </div>
            </div>
          </div>
        </div>

        {unhealthy && (
          <div className="mt-5 flex flex-col gap-3 rounded-2xl border border-[var(--danger)]/30 bg-[var(--danger-soft)] p-4 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <p className="text-sm font-semibold text-[var(--danger)]">
                {scrapeFailureLabel(item.lastFailureReason)}
              </p>
              {item.lastFailureDetail && (
                <p className="mt-0.5 text-xs text-[var(--muted)]">
                  {item.lastFailureDetail}
                </p>
              )}
            </div>
            <Button
              size="sm"
              onClick={onReenable}
              disabled={reenabling}
              className="shrink-0"
            >
              {reenabling ? (
                <>
                  <Spinner /> Re-enabling…
                </>
              ) : (
                "Re-enable checks"
              )}
            </Button>
          </div>
        )}
      </Card>

      {/* Chart + Alert Preferences */}
      <div className="grid gap-5 lg:grid-cols-5">
        {/* Price History Chart (3 cols) */}
        <Card className="lg:col-span-3">
          <div className="mb-4 flex items-center justify-between gap-2">
            <div>
              <h2 className="font-semibold">Price history</h2>
              <p className="text-xs text-[var(--muted)]">
                Recorded price steps ({history.length}{" "}
                {history.length === 1 ? "snapshot" : "snapshots"})
              </p>
            </div>
            <TextLink href={item.url} external className="text-xs">
              Storefront ↗
            </TextLink>
          </div>

          {chartData.length < 2 ? (
            <div className="flex h-56 flex-col items-center justify-center rounded-2xl bg-[var(--surface-muted)]/40 px-4 text-center">
              <p className="text-sm font-medium">
                Baseline recorded at {formatPrice(item.lastKnownPrice)}
              </p>
              <p className="mt-1 max-w-xs text-xs text-[var(--muted)]">
                Future price or stock changes will plot automatically here.
              </p>
            </div>
          ) : (
            <div className="h-56 w-full min-w-0 sm:h-64">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart
                  data={chartData}
                  margin={{ top: 10, right: 10, left: 0, bottom: 0 }}
                >
                  <defs>
                    <linearGradient id="pwPriceGrad" x1="0" y1="0" x2="0" y2="1">
                      <stop
                        offset="5%"
                        stopColor="var(--accent)"
                        stopOpacity={0.22}
                      />
                      <stop
                        offset="95%"
                        stopColor="var(--accent)"
                        stopOpacity={0}
                      />
                    </linearGradient>
                  </defs>
                  <CartesianGrid
                    strokeDasharray="3 3"
                    stroke="var(--border)"
                    vertical={false}
                  />
                  <XAxis
                    dataKey="t"
                    type="number"
                    domain={["dataMin", "dataMax"]}
                    tickFormatter={(v) =>
                      new Date(v).toLocaleDateString(undefined, {
                        month: "short",
                        day: "numeric",
                      })
                    }
                    tick={{ fontSize: 11, fill: "var(--muted)" }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <YAxis
                    tick={{ fontSize: 11, fill: "var(--muted)" }}
                    domain={["auto", "auto"]}
                    width={52}
                    axisLine={false}
                    tickLine={false}
                    tickFormatter={(v) => `₱${v}`}
                  />
                  <Tooltip
                    contentStyle={{
                      borderRadius: 12,
                      border: "1px solid var(--border)",
                      background: "var(--surface-elevated)",
                      color: "var(--foreground)",
                      fontSize: 12,
                    }}
                    labelFormatter={(_, payload) =>
                      payload?.[0]?.payload?.label ?? ""
                    }
                    formatter={(value) => [
                      formatPrice(Number(value)),
                      "Price",
                    ]}
                  />
                  <Area
                    type="stepAfter"
                    dataKey="price"
                    stroke="var(--accent)"
                    strokeWidth={2.5}
                    fill="url(#pwPriceGrad)"
                    dot={{ r: 3, fill: "var(--accent)" }}
                    activeDot={{ r: 5 }}
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          )}

          {/* Compact History Log */}
          {history.length > 0 && (
            <div className="mt-5 border-t border-[var(--border)] pt-4">
              <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-[var(--muted)]">
                Recent snapshots
              </p>
              <div className="max-h-48 overflow-y-auto rounded-xl border border-[var(--border)]">
                <table className="w-full text-left text-xs">
                  <thead className="sticky top-0 bg-[var(--surface-muted)] text-[var(--muted)]">
                    <tr>
                      <th className="px-3 py-2 font-semibold">Date</th>
                      <th className="px-3 py-2 font-semibold">Price</th>
                      <th className="px-3 py-2 font-semibold">Stock</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--border)]">
                    {[...history].reverse().map((row, i) => (
                      <tr key={`${row.recordedAt}-${i}`}>
                        <td className="whitespace-nowrap px-3 py-2 text-[var(--muted)]">
                          {formatDateTime(row.recordedAt)}
                        </td>
                        <td className="px-3 py-2 font-semibold tabular-nums">
                          {formatPrice(row.price)}
                        </td>
                        <td className="px-3 py-2">
                          <span
                            className={
                              row.stockStatus === "IN_STOCK"
                                ? "font-medium text-[var(--success)]"
                                : row.stockStatus === "OUT_OF_STOCK"
                                  ? "font-medium text-[var(--danger)]"
                                  : "text-[var(--muted)]"
                            }
                          >
                            {stockLabel(row.stockStatus)}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </Card>

        {/* Alert Preferences (2 cols) */}
        <Card className="lg:col-span-2">
          <h2 className="mb-1 font-semibold">Alert preferences</h2>
          <p className="mb-4 text-xs text-[var(--muted)]">
            Customize email alerts or pause checks for this SKU.
          </p>

          <form onSubmit={onSave} className="space-y-4">
            {/* Status pill toggle */}
            <div>
              <Label>Tracking status</Label>
              <div className="grid grid-cols-2 gap-2">
                {(["ACTIVE", "PAUSED"] as const).map((opt) => (
                  <button
                    key={opt}
                    type="button"
                    onClick={() => {
                      setStatus(opt);
                      markFormDirty();
                    }}
                    className={cn(
                      "min-h-10 cursor-pointer rounded-xl border text-xs font-semibold transition-all",
                      status === opt
                        ? "border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--foreground)] ring-2 ring-[var(--ring)]"
                        : "border-[var(--border)] bg-[var(--surface)] text-[var(--muted)] hover:text-[var(--foreground)]",
                    )}
                  >
                    {opt === "ACTIVE" ? "● Active" : "❚❚ Paused"}
                  </button>
                ))}
              </div>
            </div>

            {/* Minimum price drop */}
            <div>
              <div className="mb-1.5 flex items-center justify-between gap-2">
                <Label htmlFor="detail-threshold" className="mb-0">
                  Min. price drop (PHP)
                </Label>
                {threshold !== "" && (
                  <button
                    type="button"
                    onClick={() => {
                      setThreshold("");
                      markFormDirty();
                    }}
                    className="cursor-pointer text-xs font-semibold text-[var(--accent)] hover:underline"
                  >
                    Clear (any drop)
                  </button>
                )}
              </div>
              <Input
                id="detail-threshold"
                type="number"
                min={0}
                step="1"
                inputMode="numeric"
                placeholder="No minimum — alert on any drop"
                value={threshold}
                onChange={(e) => {
                  setThreshold(e.target.value);
                  markFormDirty();
                }}
              />
              <div className="mt-2 flex flex-wrap gap-1.5">
                {[
                  { label: "Any drop", val: "" },
                  { label: "₱200+", val: "200" },
                  { label: "₱500+", val: "500" },
                ].map((preset) => (
                  <button
                    key={preset.label}
                    type="button"
                    onClick={() => {
                      setThreshold(preset.val);
                      markFormDirty();
                    }}
                    className={cn(
                      "cursor-pointer rounded-lg px-2.5 py-1 text-xs font-semibold transition-colors",
                      threshold === preset.val
                        ? "bg-[var(--foreground)] text-[var(--background)]"
                        : "bg-[var(--surface-muted)] text-[var(--muted)] hover:text-[var(--foreground)]",
                    )}
                  >
                    {preset.label}
                  </button>
                ))}
              </div>
            </div>

            <Checkbox
              label="Restock alert only"
              hint="Ignore price drops and only email when back in stock"
              checked={restockOnly}
              onChange={(e) => {
                setRestockOnly(e.target.checked);
                markFormDirty();
              }}
            />

            <ErrorAlert error={saveError} />

            <div className="flex flex-col gap-2 pt-2">
              <Button
                type="submit"
                disabled={saveBlocked}
                className="w-full"
              >
                {saving ? (
                  <>
                    <Spinner /> Saving…
                  </>
                ) : saveCooldown > 0 ? (
                  `Try again in ${saveCooldown}s`
                ) : saveOk ? (
                  "✓ Saved preferences"
                ) : (
                  "Save preferences"
                )}
              </Button>
              <Button
                type="button"
                variant="ghost"
                disabled={deleting}
                onClick={onDelete}
                className="w-full text-[var(--danger)] hover:bg-[var(--danger-soft)] hover:text-[var(--danger)]"
              >
                {deleting ? "Removing…" : "Stop tracking this SKU"}
              </Button>
            </div>
          </form>
        </Card>
      </div>
    </div>
  );
}

export default function ItemDetailPage() {
  return (
    <RequireAuth>
      <Suspense
        fallback={
          <div className="space-y-4">
            <Skeleton className="h-8 w-32" />
            <Skeleton className="h-52" />
          </div>
        }
      >
        <ItemDetailContent />
      </Suspense>
    </RequireAuth>
  );
}
