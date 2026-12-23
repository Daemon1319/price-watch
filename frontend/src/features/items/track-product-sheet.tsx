"use client";

import { FormEvent, useEffect, useMemo, useState } from "react";
import {
  Badge,
  Button,
  Checkbox,
  ErrorAlert,
  Input,
  Label,
  ModalSheet,
  Spinner,
} from "@/components/ui";
import { listProductVariants } from "@/lib/api/products";
import { createTrackedItem } from "@/lib/api/tracked-items";
import {
  cn,
  colorOptionLabel,
  formatPrice,
  formatVariant,
  sizeOptionLabel,
  stockLabel,
  uniqloColorHex,
} from "@/lib/format";
import { useRetryCooldown } from "@/lib/hooks/use-retry-cooldown";
import type {
  ProductVariantOption,
  ProductVariantsResponse,
  TrackedItem,
} from "@/lib/types";
import {
  isUniqloProductUrl,
  parseUniqloVariantFromUrl,
} from "@/lib/uniqlo-url";

export const ITEM_TRACKED_EVENT = "pw:item-tracked";

function pickVariantSelection(
  res: ProductVariantsResponse,
  rawUrl: string,
): { colorCode: string; sizeCode: string } {
  const fromUrl = parseUniqloVariantFromUrl(rawUrl);
  const colorCodes = new Set(res.colors.map((c) => c.code));
  const sizeCodes = new Set(res.sizes.map((s) => s.code));

  let color = "";
  if (fromUrl.colorCode && colorCodes.has(fromUrl.colorCode)) {
    color = fromUrl.colorCode;
  } else if (fromUrl.colorDisplayCode) {
    const display = fromUrl.colorDisplayCode;
    const byDisplay = res.colors.find(
      (c) =>
        c.displayCode === display ||
        c.displayCode === display.replace(/^0+/, "") ||
        c.code === `COL${display}`,
    );
    if (byDisplay) color = byDisplay.code;
  } else if (res.colors.length > 0) {
    color = res.colors[0].code;
  }

  let size = "";
  const sizeDisplay = fromUrl.sizeDisplayCode;
  const sizeCandidates = [
    fromUrl.sizeCode,
    sizeDisplay
      ? res.sizes.find(
          (s) =>
            s.displayCode === sizeDisplay ||
            s.displayCode === sizeDisplay.replace(/^0+/, "") ||
            s.displayCode?.padStart(3, "0") === sizeDisplay.padStart(3, "0"),
        )?.code
      : null,
  ].filter(Boolean) as string[];

  for (const candidate of sizeCandidates) {
    const sizeValidForColor =
      !color ||
      res.variants.some(
        (v) => v.colorCode === color && v.sizeCode === candidate,
      );
    if (sizeValidForColor && sizeCodes.has(candidate)) {
      size = candidate;
      break;
    }
  }

  return { colorCode: color, sizeCode: size };
}

export function TrackProductSheet({
  open,
  onClose,
  onCreated,
}: {
  open: boolean;
  onClose: () => void;
  onCreated?: (item: TrackedItem) => void;
}) {
  const [url, setUrl] = useState("");
  const [threshold, setThreshold] = useState("");
  const [restockOnly, setRestockOnly] = useState(false);
  const [creating, setCreating] = useState(false);
  const [createError, setCreateError] = useState<unknown>(null);
  const [clipboardError, setClipboardError] = useState<string | null>(null);

  const [variants, setVariants] = useState<ProductVariantsResponse | null>(null);
  const [variantsLoading, setVariantsLoading] = useState(false);
  const [variantsError, setVariantsError] = useState<unknown>(null);
  const [colorCode, setColorCode] = useState("");
  const [sizeCode, setSizeCode] = useState("");

  const createCooldown = useRetryCooldown(createError);
  const createBlocked = creating || createCooldown > 0;

  function resetAll() {
    setUrl("");
    setThreshold("");
    setRestockOnly(false);
    setCreateError(null);
    setClipboardError(null);
    setVariants(null);
    setVariantsError(null);
    setColorCode("");
    setSizeCode("");
  }

  function resetVariants() {
    setVariants(null);
    setVariantsError(null);
    setColorCode("");
    setSizeCode("");
  }

  async function loadVariantsFor(rawUrl: string) {
    const trimmed = rawUrl.trim();
    if (!trimmed) {
      setVariantsError(new Error("Paste a Uniqlo product URL first."));
      return;
    }
    setVariantsLoading(true);
    setVariantsError(null);
    try {
      const res = await listProductVariants(trimmed);
      setVariants(res);
      const picked = pickVariantSelection(res, trimmed);
      setColorCode(picked.colorCode);
      setSizeCode(picked.sizeCode);
    } catch (err) {
      setVariants(null);
      setColorCode("");
      setSizeCode("");
      setVariantsError(err);
    } finally {
      setVariantsLoading(false);
    }
  }

  useEffect(() => {
    if (!open) return;
    const trimmed = url.trim();
    if (!trimmed || !isUniqloProductUrl(trimmed)) return;
    const handle = window.setTimeout(() => {
      void loadVariantsFor(trimmed);
    }, 320);
    return () => window.clearTimeout(handle);
  }, [url, open]);

  const sizesWithSku = useMemo(() => {
    if (!variants) return [];
    return variants.sizes
      .map((s) => {
        const sku = variants.variants.find(
          (v) => (!colorCode || v.colorCode === colorCode) && v.sizeCode === s.code,
        );
        return { size: s, sku: sku ?? null };
      })
      .filter((entry) => !colorCode || entry.sku !== null);
  }, [variants, colorCode]);

  const previewSku: ProductVariantOption | null = useMemo(() => {
    if (!variants) return null;
    if (colorCode && sizeCode) {
      const exact = variants.variants.find(
        (v) => v.colorCode === colorCode && v.sizeCode === sizeCode,
      );
      if (exact) return exact;
    }
    if (colorCode) {
      const byColor = variants.variants.find((v) => v.colorCode === colorCode);
      if (byColor) return byColor;
    }
    return variants.variants[0] ?? null;
  }, [variants, colorCode, sizeCode]);

  const urlVariant = useMemo(() => parseUniqloVariantFromUrl(url), [url]);
  const finalColor = colorCode || urlVariant.colorCode || "";
  const finalSize = sizeCode || urlVariant.sizeCode || "";
  const canTrack = Boolean(finalColor && finalSize);

  async function onPasteClipboard() {
    setClipboardError(null);
    try {
      const text = await navigator.clipboard.readText();
      if (text && text.trim()) {
        resetVariants();
        setUrl(text.trim());
      }
    } catch {
      setClipboardError("Clipboard permission denied — long-press the field to paste.");
    }
  }

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    if (createBlocked) return;
    setCreateError(null);

    if (!finalColor || !finalSize) {
      setCreateError(
        new Error("Pick both a color and a size before starting tracking."),
      );
      return;
    }

    setCreating(true);
    try {
      const priceThreshold =
        threshold.trim() === "" ? null : Number(threshold);
      if (priceThreshold != null && (Number.isNaN(priceThreshold) || priceThreshold < 0)) {
        throw new Error("Minimum drop amount must be 0 or greater.");
      }
      const created = await createTrackedItem({
        url: url.trim(),
        colorCode: finalColor,
        sizeCode: finalSize,
        priceThreshold,
        notifyOnRestockOnly: restockOnly,
      });
      resetAll();
      window.dispatchEvent(new CustomEvent(ITEM_TRACKED_EVENT, { detail: created }));
      onCreated?.(created);
      onClose();
    } catch (err) {
      setCreateError(err);
    } finally {
      setCreating(false);
    }
  }

  return (
    <ModalSheet
      open={open}
      onClose={onClose}
      title="Track a Uniqlo product"
      description="Paste a Uniqlo link — colors, sizes, and live stock load automatically."
    >
      <form onSubmit={onSubmit} className="space-y-5">
        {/* Step 1: URL + Paste */}
        <div>
          <div className="mb-1.5 flex items-center justify-between">
            <Label htmlFor="track-url" className="mb-0">
              Product URL
            </Label>
            <div className="flex items-center gap-1.5">
              {url && (
                <button
                  type="button"
                  onClick={() => {
                    setUrl("");
                    resetVariants();
                  }}
                  className="cursor-pointer rounded-lg px-2 py-0.5 text-xs font-medium text-[var(--muted)] hover:bg-[var(--surface-muted)] hover:text-[var(--foreground)]"
                >
                  Clear
                </button>
              )}
              <button
                type="button"
                onClick={() => void onPasteClipboard()}
                className="inline-flex cursor-pointer items-center gap-1 rounded-lg bg-[var(--surface-muted)] px-2.5 py-1 text-xs font-semibold text-[var(--foreground)] transition-colors hover:bg-[var(--surface-hover)]"
              >
                <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                  <rect width="8" height="4" x="8" y="2" rx="1" ry="1" />
                  <path d="M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2" />
                </svg>
                Paste link
              </button>
            </div>
          </div>

          <div className="flex gap-2">
            <Input
              id="track-url"
              type="url"
              required
              inputMode="url"
              autoComplete="off"
              placeholder="https://www.uniqlo.com/ph/en/products/..."
              value={url}
              onChange={(e) => {
                setUrl(e.target.value);
                resetVariants();
              }}
            />
            {!variants && (
              <Button
                type="button"
                variant="secondary"
                disabled={variantsLoading || !url.trim()}
                onClick={() => void loadVariantsFor(url)}
                className="shrink-0"
              >
                {variantsLoading ? <Spinner /> : "Load"}
              </Button>
            )}
          </div>
          {clipboardError && (
            <p className="mt-1.5 text-xs text-[var(--warn)]">{clipboardError}</p>
          )}
        </div>

        {variantsLoading && (
          <div className="flex items-center gap-2.5 rounded-2xl border border-[var(--border)] bg-[var(--surface-muted)]/50 px-4 py-3.5 text-sm text-[var(--muted)]">
            <Spinner /> Fetching live colors, sizes, and stock from Uniqlo…
          </div>
        )}

        <ErrorAlert error={variantsError} />

        {/* Step 2: Interactive Color & Size Picker */}
        {variants && (
          <div className="space-y-4 rounded-2xl border border-[var(--border)] bg-[var(--surface-muted)]/35 p-4">
            {/* Live product preview header */}
            <div className="flex items-center gap-3.5">
              {previewSku?.thumbnailUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={previewSku.thumbnailUrl}
                  alt=""
                  className="size-16 shrink-0 rounded-xl border border-[var(--border)] bg-[var(--surface)] object-cover"
                />
              ) : (
                <div className="flex size-16 shrink-0 items-center justify-center rounded-xl bg-[var(--surface)] text-xs font-bold text-[var(--muted)]">
                  UNIQLO
                </div>
              )}
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-semibold leading-snug">
                  {variants.productName || "Uniqlo Product"}
                </p>
                {previewSku && (
                  <div className="mt-1 flex flex-wrap items-center gap-2">
                    <span className="text-base font-bold tabular-nums">
                      {formatPrice(previewSku.price)}
                    </span>
                    {colorCode && sizeCode && (
                      <Badge
                        dot
                        tone={
                          previewSku.stockStatus === "IN_STOCK"
                            ? "success"
                            : previewSku.stockStatus === "OUT_OF_STOCK"
                              ? "danger"
                              : "neutral"
                        }
                      >
                        {stockLabel(previewSku.stockStatus)}
                      </Badge>
                    )}
                  </div>
                )}
                {colorCode && sizeCode && previewSku && (
                  <p className="mt-0.5 truncate text-xs text-[var(--muted)]">
                    Selected:{" "}
                    {formatVariant({
                      colorName: previewSku.colorName,
                      colorCode: previewSku.colorCode,
                      sizeName: previewSku.sizeName,
                      sizeCode: previewSku.sizeCode,
                    })}
                  </p>
                )}
              </div>
            </div>

            {/* Color Swatch Pills */}
            <div>
              <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-[var(--muted)]">
                1. Pick Color
              </p>
              <div className="flex flex-wrap gap-2">
                {variants.colors.map((c) => {
                  const selected = colorCode === c.code;
                  const swatch = uniqloColorHex(c.code, c.name);
                  return (
                    <button
                      key={c.code}
                      type="button"
                      onClick={() => {
                        setColorCode(c.code);
                        const stillValid =
                          sizeCode &&
                          variants.variants.some(
                            (v) =>
                              v.colorCode === c.code && v.sizeCode === sizeCode,
                          );
                        if (!stillValid) setSizeCode("");
                      }}
                      className={cn(
                        "inline-flex min-h-9 cursor-pointer items-center gap-2 rounded-xl border px-3 py-1.5 text-xs font-semibold transition-all",
                        selected
                          ? "border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--foreground)] ring-2 ring-[var(--ring)]"
                          : "border-[var(--border)] bg-[var(--surface)] text-[var(--foreground)] hover:border-[var(--border-strong)]",
                      )}
                    >
                      <span
                        className="size-3.5 shrink-0 rounded-full border border-black/15"
                        style={{ backgroundColor: swatch }}
                        aria-hidden
                      />
                      <span>{colorOptionLabel(c.code, c.name)}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Size Pills with Live Stock */}
            <div>
              <div className="mb-2 flex items-center justify-between">
                <p className="text-xs font-semibold uppercase tracking-wider text-[var(--muted)]">
                  2. Pick Size
                </p>
                {!colorCode && (
                  <span className="text-xs text-[var(--muted)]">
                    Select a color first
                  </span>
                )}
              </div>
              <div className="flex flex-wrap gap-2">
                {sizesWithSku.map(({ size, sku }) => {
                  const selected = sizeCode === size.code;
                  const outOfStock = sku?.stockStatus === "OUT_OF_STOCK";
                  return (
                    <button
                      key={size.code}
                      type="button"
                      disabled={!colorCode}
                      onClick={() => {
                        setSizeCode(size.code);
                        if (outOfStock) {
                          setRestockOnly(true);
                        }
                      }}
                      className={cn(
                        "relative inline-flex min-h-10 min-w-13 cursor-pointer flex-col items-center justify-center rounded-xl border px-3 py-1.5 text-xs font-bold transition-all disabled:cursor-not-allowed disabled:opacity-40",
                        selected
                          ? "border-[var(--accent)] bg-[var(--accent)] text-white shadow-xs"
                          : outOfStock
                            ? "border-dashed border-[var(--border-strong)] bg-[var(--surface)]/60 text-[var(--muted)] hover:border-[var(--foreground)]"
                            : "border-[var(--border)] bg-[var(--surface)] text-[var(--foreground)] hover:border-[var(--border-strong)]",
                      )}
                    >
                      <span>{sizeOptionLabel(size.code, size.name)}</span>
                      {outOfStock && (
                        <span
                          className={cn(
                            "text-[0.6rem] font-medium",
                            selected ? "text-white/85" : "text-[var(--danger)]",
                          )}
                        >
                          Sold out
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        )}

        {/* Step 3: Alert rules */}
        <div className="space-y-3 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4">
          <div>
            <div className="mb-1.5 flex items-center justify-between gap-2">
              <Label htmlFor="track-threshold" className="mb-0">
                Min. price drop for email alert
              </Label>
              <div className="flex gap-1">
                {[
                  { label: "Any", val: "" },
                  { label: "₱200+", val: "200" },
                  { label: "₱500+", val: "500" },
                ].map((preset) => (
                  <button
                    key={preset.label}
                    type="button"
                    onClick={() => setThreshold(preset.val)}
                    className={cn(
                      "cursor-pointer rounded-lg px-2 py-0.5 text-[0.7rem] font-semibold transition-colors",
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
            <Input
              id="track-threshold"
              type="number"
              min={0}
              step="1"
              inputMode="numeric"
              placeholder="Leave blank to alert on any price drop"
              value={threshold}
              onChange={(e) => setThreshold(e.target.value)}
            />
          </div>

          <Checkbox
            label="Restock alert only"
            hint="Only email me when an out-of-stock item comes back in stock"
            checked={restockOnly}
            onChange={(e) => setRestockOnly(e.target.checked)}
          />
        </div>

        <ErrorAlert error={createError} />

        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <Button
            type="button"
            variant="secondary"
            onClick={onClose}
            className="w-full sm:w-auto"
          >
            Cancel
          </Button>
          <Button
            type="submit"
            disabled={createBlocked || !canTrack}
            className="w-full sm:w-auto"
          >
            {creating ? (
              <>
                <Spinner /> Adding SKU…
              </>
            ) : createCooldown > 0 ? (
              `Try again in ${createCooldown}s`
            ) : (
              "Start tracking"
            )}
          </Button>
        </div>
      </form>
    </ModalSheet>
  );
}
