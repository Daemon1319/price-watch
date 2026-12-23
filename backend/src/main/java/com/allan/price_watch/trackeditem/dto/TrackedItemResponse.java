package com.allan.price_watch.trackeditem.dto;

import java.math.BigDecimal;
import java.net.URI;
import java.net.URLDecoder;
import java.nio.charset.StandardCharsets;
import java.time.Instant;
import java.util.UUID;

import com.allan.price_watch.product.ProductHealth;
import com.allan.price_watch.product.entity.Product;
import com.allan.price_watch.product.entity.ScrapeFailureReason;
import com.allan.price_watch.product.entity.Site;
import com.allan.price_watch.product.entity.StockStatus;
import com.allan.price_watch.trackeditem.entity.TrackedItem;
import com.allan.price_watch.trackeditem.entity.TrackedItemStatus;

/** API view of a tracked item with embedded product, variant, and min/max price stats. */
public record TrackedItemResponse(
    UUID id,
    UUID productId,
    String productName,
    String url,
    Site site,
    BigDecimal lastKnownPrice,
    BigDecimal lowestPrice,
    BigDecimal highestPrice,
    StockStatus lastKnownStockStatus,
    String thumbnailUrl,
    String colorCode,
    String colorName,
    String sizeCode,
    String sizeName,
    BigDecimal priceThreshold,
    boolean notifyOnRestockOnly,
    TrackedItemStatus status,
    Instant createdAt,
    Instant lastCheckedAt,
    boolean healthy,
    ScrapeFailureReason lastFailureReason,
    String lastFailureDetail) {

  public static TrackedItemResponse from(
      TrackedItem trackedItem,
      Product product,
      BigDecimal lowestPrice,
      BigDecimal highestPrice) {
    String colorCode = firstNonBlank(product.getColorCode(), queryParam(product.getNormalizedUrl(), "colorCode"));
    String sizeCode = firstNonBlank(product.getSizeCode(), queryParam(product.getNormalizedUrl(), "sizeCode"));

    BigDecimal current = product.getLastKnownPrice();
    BigDecimal effectiveLow = minNonNull(lowestPrice, current);
    BigDecimal effectiveHigh = maxNonNull(highestPrice, current);

    return new TrackedItemResponse(
        trackedItem.getId(),
        product.getId(),
        product.getName(),
        product.getNormalizedUrl(),
        product.getSite(),
        current,
        effectiveLow,
        effectiveHigh,
        product.getLastKnownStockStatus(),
        product.getThumbnailUrl(),
        colorCode,
        product.getColorName(),
        sizeCode,
        product.getSizeName(),
        trackedItem.getPriceThreshold(),
        trackedItem.isNotifyOnRestockOnly(),
        trackedItem.getStatus(),
        trackedItem.getCreatedAt(),
        product.getLastCheckedAt(),
        ProductHealth.isHealthy(product.getConsecutiveFailures()),
        product.getLastFailureReason(),
        product.getLastFailureDetail());
  }

  public static TrackedItemResponse from(TrackedItem trackedItem, Product product) {
    return from(trackedItem, product, null, null);
  }

  public static TrackedItemResponse from(TrackedItem trackedItem) {
    return from(trackedItem, trackedItem.getProduct(), null, null);
  }

  private static BigDecimal minNonNull(BigDecimal a, BigDecimal b) {
    if (a == null) return b;
    if (b == null) return a;
    return a.compareTo(b) <= 0 ? a : b;
  }

  private static BigDecimal maxNonNull(BigDecimal a, BigDecimal b) {
    if (a == null) return b;
    if (b == null) return a;
    return a.compareTo(b) >= 0 ? a : b;
  }

  private static String firstNonBlank(String primary, String fallback) {
    if (primary != null && !primary.isBlank()) {
      return primary;
    }
    if (fallback != null && !fallback.isBlank()) {
      return fallback;
    }
    return null;
  }

  private static String queryParam(String url, String name) {
    if (url == null || url.isBlank()) {
      return null;
    }
    try {
      String query = URI.create(url).getRawQuery();
      if (query == null || query.isBlank()) {
        return null;
      }
      for (String part : query.split("&")) {
        int eq = part.indexOf('=');
        if (eq <= 0) {
          continue;
        }
        String key = URLDecoder.decode(part.substring(0, eq), StandardCharsets.UTF_8);
        if (name.equalsIgnoreCase(key)) {
          String value = URLDecoder.decode(part.substring(eq + 1), StandardCharsets.UTF_8);
          return value.isBlank() ? null : value;
        }
      }
    } catch (IllegalArgumentException ignored) {
      return null;
    }
    return null;
  }
}
