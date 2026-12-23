"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import { RequireAuth } from "@/components/auth/require-auth";
import { useTrackModal } from "@/components/layout/app-shell";
import {
  Badge,
  Button,
  Card,
  EmptyState,
  ErrorAlert,
  FilterChip,
  Input,
  PageHeader,
  Select,
  Skeleton,
  Spinner,
} from "@/components/ui";
import { ITEM_TRACKED_EVENT } from "@/features/items/track-product-sheet";
import {
  requestCheckAllProducts,
  requestProductCheck,
} from "@/lib/api/products";
import { listTrackedItems } from "@/lib/api/tracked-items";
import {
  calcDropPercent,
  formatPrice,
  formatRelativeTime,
  formatVariant,
  scrapeFailureLabel,
  stockLabel,
  uniqloColorHex,
} from "@/lib/format";
import type { TrackedItem } from "@/lib/types";

type FilterKey =
  | "ALL"
  | "IN_STOCK"
  | "OUT_OF_STOCK"
  | "ON_SALE"
  | "PAUSED"
  | "UNHEALTHY";

type SortKey =
  | "NEWEST"
  | "PRICE_ASC"
  | "PRICE_DESC"
  | "DISCOUNT_DESC"
  | "CHECKED_DESC";

function ItemsContent() {
  const { openTrackSheet } = useTrackModal();
  const [items, setItems] = useState<TrackedItem[]>([]);
  const [error, setError] = useState<unknown>(null);
  const [loading, setLoading] = useState(true);

  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState<FilterKey>("ALL");
  const [sort, setSort] = useState<SortKey>("NEWEST");

  const [checkingAll, setCheckingAll] = useState(false);
  const [checkingItemId, setCheckingItemId] = useState<string | null>(null);
  const [bannerHint, setBannerHint] = useState<string | null>(null);

  const reload = useCallback(async () => {
    setError(null);
    try {
      const res = await listTrackedItems({ page: 0, size: 100 });
      setItems(res.content);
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
        const res = await listTrackedItems({ page: 0, size: 100 });
        if (active) setItems(res.content);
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

  const counts = useMemo(() => {
    let inStock = 0;
    let outOfStock = 0;
    let onSale = 0;
    let paused = 0;
    let unhealthy = 0;
    for (const item of items) {
      if (item.lastKnownStockStatus === "IN_STOCK") inStock++;
      if (item.lastKnownStockStatus === "OUT_OF_STOCK") outOfStock++;
      if (calcDropPercent(item.highestPrice, item.lastKnownPrice) != null) {
        onSale++;
      }
      if (item.status === "PAUSED") paused++;
      if (item.healthy === false) unhealthy++;
    }
    return {
      ALL: items.length,
      IN_STOCK: inStock,
      OUT_OF_STOCK: outOfStock,
      ON_SALE: onSale,
      PAUSED: paused,
      UNHEALTHY: unhealthy,
    };
  }, [items]);

  const visibleItems = useMemo(() => {
    const q = search.trim().toLowerCase();

    const filtered = items.filter((item) => {
      if (filter === "IN_STOCK" && item.lastKnownStockStatus !== "IN_STOCK") {
        return false;
      }
      if (
        filter === "OUT_OF_STOCK" &&
        item.lastKnownStockStatus !== "OUT_OF_STOCK"
      ) {
        return false;
      }
      if (
        filter === "ON_SALE" &&
        calcDropPercent(item.highestPrice, item.lastKnownPrice) == null
      ) {
        return false;
      }
      if (filter === "PAUSED" && item.status !== "PAUSED") {
        return false;
      }
      if (filter === "UNHEALTHY" && item.healthy !== false) {
        return false;
      }

      if (!q) return true;
      const haystack = [
        item.productName,
        item.colorName,
        item.colorCode,
        item.sizeName,
        item.sizeCode,
        item.url,
      ]
        .filter(Boolean)
        .join(" ")
        .toLowerCase();
      return haystack.includes(q);
    });

    return [...filtered].sort((a, b) => {
      switch (sort) {
        case "PRICE_ASC":
          return (
            (a.lastKnownPrice ?? Number.POSITIVE_INFINITY) -
            (b.lastKnownPrice ?? Number.POSITIVE_INFINITY)
          );
        case "PRICE_DESC":
          return (b.lastKnownPrice ?? -1) - (a.lastKnownPrice ?? -1);
        case "DISCOUNT_DESC": {
          const da = calcDropPercent(a.highestPrice, a.lastKnownPrice) ?? 0;
          const db = calcDropPercent(b.highestPrice, b.lastKnownPrice) ?? 0;
          return db - da;
        }
        case "CHECKED_DESC": {
          const ta = a.lastCheckedAt ? new Date(a.lastCheckedAt).getTime() : 0;
          const tb = b.lastCheckedAt ? new Date(b.lastCheckedAt).getTime() : 0;
          return tb - ta;
        }
        case "NEWEST":
        default:
          return (
            new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
          );
      }
    });
  }, [items, filter, search, sort]);

  async function onRefreshAll() {
    setCheckingAll(true);
    setError(null);
    setBannerHint(null);
    try {
      const res = await requestCheckAllProducts();
      setBannerHint(
        res.checked === 0
          ? "All active SKUs were already checked recently."
          : `Refreshed ${res.checked} SKU${res.checked === 1 ? "" : "s"}.`,
      );
      await reload();
    } catch (err) {
      setError(err);
    } finally {
      setCheckingAll(false);
    }
  }

  async function onQuickRefresh(
    e: React.MouseEvent,
    item: TrackedItem,
  ) {
    e.preventDefault();
    e.stopPropagation();
    if (checkingItemId) return;
    setCheckingItemId(item.id);
    setError(null);
    setBannerHint(null);
    try {
      await requestProductCheck(item.productId);
      await reload();
      setBannerHint(
        `Updated ${item.productName || "product"} (${formatVariant(item) || "SKU"}).`,
      );
    } catch (err) {
      setError(err);
    } finally {
      setCheckingItemId(null);
    }
  }

  return (
    <>
      <PageHeader
        title="Watchlist"
        description="Track specific Uniqlo color & size SKUs with live stock and markdown history."
        actions={
          <>
            <Button
              variant="secondary"
              size="sm"
              onClick={onRefreshAll}
              disabled={checkingAll || loading || items.length === 0}
            >
              {checkingAll ? (
                <>
                  <Spinner /> Refreshing…
                </>
              ) : (
                <>
                  <IconRefresh />
                  Refresh all
                </>
              )}
            </Button>
            <Button size="sm" onClick={openTrackSheet}>
              + Track SKU
            </Button>
          </>
        }
      />

      {/* Search + Sort bar */}
      {items.length > 0 && (
        <div className="mb-4 flex flex-col gap-2.5 sm:flex-row sm:items-center">
          <div className="relative flex-1">
            <span
              className="pointer-events-none absolute inset-y-0 left-3.5 flex items-center text-[var(--muted)]"
              aria-hidden
            >
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <circle cx="11" cy="11" r="8" />
                <path d="m21 21-4.3-4.3" />
              </svg>
            </span>
            <Input
              type="search"
              placeholder="Search name, color, size…"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="pl-10 pr-9"
            />
            {search && (
              <button
                type="button"
                aria-label="Clear search"
                onClick={() => setSearch("")}
                className="absolute inset-y-0 right-2.5 flex cursor-pointer items-center px-1 text-[var(--muted)] hover:text-[var(--foreground)]"
              >
                ×
              </button>
            )}
          </div>

          <div className="w-full sm:w-52">
            <Select
              aria-label="Sort items"
              value={sort}
              onChange={(e) => setSort(e.target.value as SortKey)}
            >
              <option value="NEWEST">Sort: Newest added</option>
              <option value="DISCOUNT_DESC">Sort: Biggest markdown</option>
              <option value="PRICE_ASC">Sort: Price (Low → High)</option>
              <option value="PRICE_DESC">Sort: Price (High → Low)</option>
              <option value="CHECKED_DESC">Sort: Recently checked</option>
            </Select>
          </div>
        </div>
      )}

      {/* Horizontal filter chips (touch-scrollable on mobile) */}
      {items.length > 0 && (
        <div className="no-scrollbar -mx-4 mb-5 flex items-center gap-2 overflow-x-auto px-4 sm:mx-0 sm:flex-wrap sm:px-0">
          {(
            [
              { key: "ALL", label: "All" },
              { key: "IN_STOCK", label: "In stock" },
              { key: "OUT_OF_STOCK", label: "Sold out" },
              { key: "ON_SALE", label: "Markdown" },
              { key: "PAUSED", label: "Paused" },
              { key: "UNHEALTHY", label: "Issues" },
            ] as const
          ).map(({ key, label }) => (
            <FilterChip
              key={key}
              active={filter === key}
              count={counts[key]}
              onClick={() => setFilter(key)}
            >
              {label}
            </FilterChip>
          ))}
        </div>
      )}

      <ErrorAlert error={error} />
      {bannerHint && (
        <div className="mb-4 flex items-center justify-between gap-2 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3.5 py-2.5 text-xs font-medium text-[var(--muted)]">
          <span>{bannerHint}</span>
          <button
            type="button"
            onClick={() => setBannerHint(null)}
            className="cursor-pointer px-1 text-sm hover:text-[var(--foreground)]"
          >
            ×
          </button>
        </div>
      )}

      {loading && items.length === 0 ? (
        <div className="grid gap-3 md:grid-cols-2">
          <Skeleton className="h-32" />
          <Skeleton className="h-32" />
          <Skeleton className="h-32" />
          <Skeleton className="h-32" />
        </div>
      ) : items.length === 0 ? (
        <Card className="p-0">
          <EmptyState
            title="Your watchlist is empty"
            description="Paste any Uniqlo product link, tap your color & size, and PriceWatch will watch for markdowns or restocks."
            action={
              <Button onClick={openTrackSheet}>+ Track your first SKU</Button>
            }
          />
        </Card>
      ) : visibleItems.length === 0 ? (
        <Card className="p-0">
          <EmptyState
            title="No matching items"
            description="Try clearing your search or switching filters."
            action={
              <Button
                variant="secondary"
                size="sm"
                onClick={() => {
                  setSearch("");
                  setFilter("ALL");
                }}
              >
                Reset filters
              </Button>
            }
          />
        </Card>
      ) : (
        <div className="grid gap-3 md:grid-cols-2">
          {visibleItems.map((item) => {
            const variant = formatVariant(item);
            const unhealthy = item.healthy === false;
            const dropPct = calcDropPercent(
              item.highestPrice,
              item.lastKnownPrice,
            );
            const atLowest =
              item.lastKnownPrice != null &&
              item.lowestPrice != null &&
              item.highestPrice != null &&
              item.highestPrice > item.lowestPrice &&
              item.lastKnownPrice <= item.lowestPrice;
            const swatch = uniqloColorHex(item.colorCode, item.colorName);
            const isRefreshingThis = checkingItemId === item.id;

            return (
              <Link
                key={item.id}
                href={`/items/detail?id=${item.id}`}
                className="group block"
              >
                <Card
                  className={
                    unhealthy
                      ? "h-full border-[var(--danger)]/40 transition-all hover:border-[var(--danger)] hover:shadow-[var(--shadow-md)]"
                      : "h-full transition-all hover:border-[var(--border-strong)] hover:shadow-[var(--shadow-md)]"
                  }
                >
                  <div className="flex gap-3.5 sm:gap-4">
                    {/* Thumbnail */}
                    <div className="relative shrink-0">
                      {item.thumbnailUrl ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                          src={item.thumbnailUrl}
                          alt=""
                          className="size-20 rounded-xl border border-[var(--border)] bg-[var(--surface-muted)] object-cover sm:size-22"
                        />
                      ) : (
                        <div className="flex size-20 items-center justify-center rounded-xl bg-[var(--surface-muted)] text-[0.65rem] font-bold text-[var(--muted)] sm:size-22">
                          {item.site}
                        </div>
                      )}
                      {dropPct != null && (
                        <span className="absolute -top-1.5 -left-1.5 rounded-lg bg-[var(--success)] px-1.5 py-0.5 text-[0.65rem] font-bold text-white shadow-xs">
                          -{dropPct}%
                        </span>
                      )}
                    </div>

                    {/* Details */}
                    <div className="flex min-w-0 flex-1 flex-col justify-between">
                      <div>
                        <div className="flex items-start justify-between gap-2">
                          <p className="line-clamp-2 text-sm font-semibold leading-snug group-hover:text-[var(--accent)]">
                            {item.productName || item.url}
                          </p>
                          <button
                            type="button"
                            title="Refresh price now"
                            aria-label="Refresh price now"
                            disabled={isRefreshingThis}
                            onClick={(e) => void onQuickRefresh(e, item)}
                            className="inline-flex size-8 shrink-0 cursor-pointer items-center justify-center rounded-lg border border-[var(--border)] bg-[var(--surface)] text-[var(--muted)] transition-colors hover:bg-[var(--surface-muted)] hover:text-[var(--foreground)]"
                          >
                            {isRefreshingThis ? (
                              <Spinner className="size-3.5" />
                            ) : (
                              <IconRefresh />
                            )}
                          </button>
                        </div>

                        {/* Variant + Status pills */}
                        <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                          {variant && (
                            <span className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--surface-muted)] px-2 py-0.5 text-xs font-medium text-[var(--foreground)]">
                              <span
                                className="size-2.5 rounded-full border border-black/15"
                                style={{ backgroundColor: swatch }}
                                aria-hidden
                              />
                              {variant}
                            </span>
                          )}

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

                          {item.status === "PAUSED" && (
                            <Badge tone="warn">Paused</Badge>
                          )}
                          {unhealthy && <Badge tone="danger">Issue</Badge>}
                          {atLowest && <Badge tone="success">Lowest</Badge>}
                        </div>
                      </div>

                      {/* Bottom row: Price + Last checked */}
                      <div className="mt-3 flex items-baseline justify-between gap-2 border-t border-[var(--border)]/70 pt-2.5">
                        <div className="flex items-baseline gap-2">
                          <span className="text-base font-bold tabular-nums sm:text-lg">
                            {formatPrice(item.lastKnownPrice)}
                          </span>
                          {dropPct != null && item.highestPrice != null && (
                            <span className="text-xs tabular-nums text-[var(--muted)] line-through">
                              {formatPrice(item.highestPrice)}
                            </span>
                          )}
                        </div>
                        <span className="shrink-0 text-[0.7rem] text-[var(--muted)]">
                          {formatRelativeTime(item.lastCheckedAt)}
                        </span>
                      </div>

                      {unhealthy && (
                        <p className="mt-1.5 truncate text-xs font-medium text-[var(--danger)]">
                          {scrapeFailureLabel(item.lastFailureReason)}
                        </p>
                      )}
                    </div>
                  </div>
                </Card>
              </Link>
            );
          })}
        </div>
      )}
    </>
  );
}

function IconRefresh() {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d="M3 12a9 9 0 0 1 9-9 9.75 9.75 0 0 1 6.74 2.74L21 8" />
      <path d="M21 3v5h-5" />
      <path d="M21 12a9 9 0 0 1-9 9 9.75 9.75 0 0 1-6.74-2.74L3 16" />
      <path d="M8 16H3v5" />
    </svg>
  );
}

export default function ItemsPage() {
  return (
    <RequireAuth>
      <ItemsContent />
    </RequireAuth>
  );
}
