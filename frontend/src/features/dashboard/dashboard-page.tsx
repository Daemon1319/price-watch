"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { RequireAuth } from "@/components/auth/require-auth";
import { useTrackModal } from "@/components/layout/app-shell";
import {
  Badge,
  Button,
  Card,
  EmptyState,
  ErrorAlert,
  PageHeader,
  Skeleton,
  Spinner,
  StatCard,
} from "@/components/ui";
import { ITEM_TRACKED_EVENT } from "@/features/items/track-product-sheet";
import { getDashboardSummary } from "@/lib/api/dashboard";
import { requestCheckAllProducts } from "@/lib/api/products";
import { listTrackedItems } from "@/lib/api/tracked-items";
import {
  calcDropPercent,
  formatPrice,
  formatRelativeTime,
  formatVariant,
  stockLabel,
} from "@/lib/format";
import type { DashboardSummary, TrackedItem } from "@/lib/types";

function DashboardContent() {
  const { openTrackSheet } = useTrackModal();
  const [data, setData] = useState<DashboardSummary | null>(null);
  const [recentItems, setRecentItems] = useState<TrackedItem[]>([]);
  const [error, setError] = useState<unknown>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [refreshHint, setRefreshHint] = useState<string | null>(null);

  const reload = useCallback(async () => {
    setError(null);
    try {
      const [summary, itemsPage] = await Promise.all([
        getDashboardSummary(),
        listTrackedItems({ page: 0, size: 6 }),
      ]);
      setData(summary);
      setRecentItems(itemsPage.content);
    } catch (err) {
      setError(err);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const [summary, itemsPage] = await Promise.all([
          getDashboardSummary(),
          listTrackedItems({ page: 0, size: 6 }),
        ]);
        if (active) {
          setData(summary);
          setRecentItems(itemsPage.content);
        }
      } catch (err) {
        if (active) setError(err);
      } finally {
        if (active) setLoading(false);
      }
    })();

    const onTracked = () => {
      void reload();
    };
    window.addEventListener(ITEM_TRACKED_EVENT, onTracked);
    return () => {
      active = false;
      window.removeEventListener(ITEM_TRACKED_EVENT, onTracked);
    };
  }, [reload]);

  async function onRefreshAll() {
    setRefreshing(true);
    setError(null);
    setRefreshHint(null);
    try {
      const res = await requestCheckAllProducts();
      await reload();
      setRefreshHint(
        res.checked === 0
          ? "All active SKUs were already checked recently."
          : `Refreshed ${res.checked} active SKU${res.checked === 1 ? "" : "s"}.`,
      );
    } catch (err) {
      setError(err);
    } finally {
      setRefreshing(false);
    }
  }

  return (
    <>
      <PageHeader
        title="Overview"
        description="Live snapshot of your tracked Uniqlo SKUs, stock availability, and 7-day markdowns."
        actions={
          <>
            {data && data.totalTrackedItems > 0 && (
              <Button
                variant="secondary"
                size="sm"
                onClick={onRefreshAll}
                disabled={refreshing}
              >
                {refreshing ? (
                  <>
                    <Spinner /> Refreshing…
                  </>
                ) : (
                  "Refresh prices"
                )}
              </Button>
            )}
            <Button size="sm" onClick={openTrackSheet}>
              + Track SKU
            </Button>
          </>
        }
      />

      <ErrorAlert error={error} />
      {refreshHint && (
        <div className="mb-4 flex items-center justify-between rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3.5 py-2.5 text-xs font-medium text-[var(--muted)]">
          <span>{refreshHint}</span>
          <button
            type="button"
            onClick={() => setRefreshHint(null)}
            className="cursor-pointer px-1 text-sm hover:text-[var(--foreground)]"
          >
            ×
          </button>
        </div>
      )}

      {loading && !data ? (
        <div className="space-y-6">
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <Skeleton className="h-26" />
            <Skeleton className="h-26" />
            <Skeleton className="h-26" />
            <Skeleton className="h-26" />
          </div>
          <div className="grid gap-6 lg:grid-cols-2">
            <Skeleton className="h-72" />
            <Skeleton className="h-72" />
          </div>
        </div>
      ) : data ? (
        <div className="space-y-6">
          {/* 2x2 mobile / 4-col desktop KPI grid */}
          <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
            <StatCard
              label="Watching"
              value={data.totalTrackedItems}
              hint={
                data.pausedCount
                  ? `${data.pausedCount} paused`
                  : "Active watchlist"
              }
              accent="accent"
              icon={
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M20.59 13.41l-7.17 7.17a2 2 0 0 1-2.83 0L2 12V2h10l8.59 8.59a2 2 0 0 1 0 2.82z" />
                  <line x1="7" y1="7" x2="7.01" y2="7" />
                </svg>
              }
            />
            <StatCard
              label="In Stock"
              value={data.inStockCount ?? 0}
              hint="Available to buy now"
              accent="success"
              icon={
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <polyline points="20 6 9 17 4 12" />
                </svg>
              }
            />
            <StatCard
              label="7-Day Drops"
              value={data.recentPriceDrops.length}
              hint="Markdown alerts"
              accent="success"
              icon={
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <polyline points="23 18 13.5 8.5 8.5 13.5 1 6" />
                  <polyline points="17 18 23 18 23 12" />
                </svg>
              }
            />
            <StatCard
              label="Issues"
              value={data.unhealthyCount}
              hint={
                data.unhealthyCount > 0
                  ? "Check Watchlist → Issues"
                  : "All scrapers healthy"
              }
              accent={data.unhealthyCount > 0 ? "warn" : "default"}
              icon={
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <circle cx="12" cy="12" r="10" />
                  <line x1="12" y1="8" x2="12" y2="12" />
                  <line x1="12" y1="16" x2="12.01" y2="16" />
                </svg>
              }
            />
          </div>

          <div className="grid gap-6 lg:grid-cols-2">
            {/* Recent Price Drops */}
            <Card className="flex flex-col overflow-hidden p-0 sm:p-0">
              <div className="flex items-center justify-between gap-2 border-b border-[var(--border)] px-4 py-3.5 sm:px-5">
                <div>
                  <h2 className="font-semibold">Recent markdowns</h2>
                  <p className="text-xs text-[var(--muted)]">
                    Price drops detected in the last 7 days
                  </p>
                </div>
                {data.recentPriceDrops.length > 0 && (
                  <Badge tone="success">
                    {data.recentPriceDrops.length} new
                  </Badge>
                )}
              </div>

              {data.recentPriceDrops.length === 0 ? (
                <EmptyState
                  title="No markdowns this week"
                  description="When any watched Uniqlo SKU drops in price, it appears here and triggers an email alert."
                  action={
                    data.totalTrackedItems === 0 ? (
                      <Button size="sm" onClick={openTrackSheet}>
                        + Track a product
                      </Button>
                    ) : undefined
                  }
                />
              ) : (
                <ul className="divide-y divide-[var(--border)]">
                  {data.recentPriceDrops.map((drop) => {
                    const pct = calcDropPercent(drop.oldPrice, drop.newPrice);
                    const variant = formatVariant({
                      colorName: drop.colorName,
                      sizeName: drop.sizeName,
                    });
                    return (
                      <li key={`${drop.trackedItemId}-${drop.changedAt}`}>
                        <Link
                          href={`/items/detail?id=${drop.trackedItemId}`}
                          className="flex items-center gap-3.5 px-4 py-3.5 transition-colors hover:bg-[var(--surface-muted)]/60 sm:px-5"
                        >
                          {drop.thumbnailUrl ? (
                            // eslint-disable-next-line @next/next/no-img-element
                            <img
                              src={drop.thumbnailUrl}
                              alt=""
                              className="size-12 shrink-0 rounded-xl border border-[var(--border)] bg-[var(--surface-muted)] object-cover"
                            />
                          ) : (
                            <div className="flex size-12 shrink-0 items-center justify-center rounded-xl bg-[var(--success-soft)] text-xs font-bold text-[var(--success)]">
                              ↓
                            </div>
                          )}
                          <div className="min-w-0 flex-1">
                            <p className="truncate text-sm font-semibold">
                              {drop.productName || "Product"}
                            </p>
                            <p className="mt-0.5 truncate text-xs text-[var(--muted)]">
                              {variant ? `${variant} · ` : ""}
                              {formatRelativeTime(drop.changedAt)}
                            </p>
                          </div>
                          <div className="shrink-0 text-right">
                            <div className="flex items-center justify-end gap-1.5">
                              <span className="text-sm font-bold tabular-nums text-[var(--success)]">
                                {formatPrice(drop.newPrice)}
                              </span>
                              {pct != null && (
                                <Badge tone="success">-{pct}%</Badge>
                              )}
                            </div>
                            <p className="text-xs tabular-nums text-[var(--muted)] line-through">
                              {formatPrice(drop.oldPrice)}
                            </p>
                          </div>
                        </Link>
                      </li>
                    );
                  })}
                </ul>
              )}
            </Card>

            {/* Watchlist Snapshot */}
            <Card className="flex flex-col overflow-hidden p-0 sm:p-0">
              <div className="flex items-center justify-between gap-2 border-b border-[var(--border)] px-4 py-3.5 sm:px-5">
                <div>
                  <h2 className="font-semibold">Watchlist snapshot</h2>
                  <p className="text-xs text-[var(--muted)]">
                    Latest SKUs you’re monitoring
                  </p>
                </div>
                <Link
                  href="/items"
                  className="text-xs font-semibold text-[var(--accent)] hover:underline"
                >
                  View all →
                </Link>
              </div>

              {recentItems.length === 0 ? (
                <EmptyState
                  title="Nothing watched yet"
                  description="Add a Uniqlo product link to start tracking its price and stock."
                  action={
                    <Button size="sm" onClick={openTrackSheet}>
                      + Track SKU
                    </Button>
                  }
                />
              ) : (
                <ul className="divide-y divide-[var(--border)]">
                  {recentItems.map((item) => {
                    const variant = formatVariant(item);
                    const dropPct = calcDropPercent(
                      item.highestPrice,
                      item.lastKnownPrice,
                    );
                    return (
                      <li key={item.id}>
                        <Link
                          href={`/items/detail?id=${item.id}`}
                          className="flex items-center gap-3.5 px-4 py-3 transition-colors hover:bg-[var(--surface-muted)]/60 sm:px-5"
                        >
                          {item.thumbnailUrl ? (
                            // eslint-disable-next-line @next/next/no-img-element
                            <img
                              src={item.thumbnailUrl}
                              alt=""
                              className="size-12 shrink-0 rounded-xl border border-[var(--border)] bg-[var(--surface-muted)] object-cover"
                            />
                          ) : (
                            <div className="flex size-12 shrink-0 items-center justify-center rounded-xl bg-[var(--surface-muted)] text-[0.65rem] font-bold text-[var(--muted)]">
                              {item.site}
                            </div>
                          )}
                          <div className="min-w-0 flex-1">
                            <p className="truncate text-sm font-semibold">
                              {item.productName || item.url}
                            </p>
                            <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-xs text-[var(--muted)]">
                              {variant && <span>{variant}</span>}
                              <span>·</span>
                              <span
                                className={
                                  item.lastKnownStockStatus === "IN_STOCK"
                                    ? "font-medium text-[var(--success)]"
                                    : item.lastKnownStockStatus === "OUT_OF_STOCK"
                                      ? "font-medium text-[var(--danger)]"
                                      : ""
                                }
                              >
                                {stockLabel(item.lastKnownStockStatus)}
                              </span>
                            </div>
                          </div>
                          <div className="shrink-0 text-right">
                            <p className="text-sm font-bold tabular-nums">
                              {formatPrice(item.lastKnownPrice)}
                            </p>
                            {dropPct != null ? (
                              <span className="text-[0.7rem] font-semibold text-[var(--success)]">
                                -{dropPct}% off peak
                              </span>
                            ) : (
                              <span className="text-[0.7rem] text-[var(--muted)]">
                                {formatRelativeTime(item.lastCheckedAt)}
                              </span>
                            )}
                          </div>
                        </Link>
                      </li>
                    );
                  })}
                </ul>
              )}
            </Card>
          </div>
        </div>
      ) : null}
    </>
  );
}

export default function HomePage() {
  return (
    <RequireAuth>
      <DashboardContent />
    </RequireAuth>
  );
}
