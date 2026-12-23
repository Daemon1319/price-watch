package com.allan.price_watch.scraper;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;

import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.allan.price_watch.notification.NotificationService.TriggeredAlert;
import com.allan.price_watch.notification.OutboxPayloadKeys;
import com.allan.price_watch.notification.entity.OutboxEvent;
import com.allan.price_watch.notification.entity.OutboxEventType;
import com.allan.price_watch.notification.repository.OutboxEventRepository;
import com.allan.price_watch.product.ProductHealth;
import com.allan.price_watch.product.entity.Product;
import com.allan.price_watch.product.entity.ScrapeFailureReason;
import com.allan.price_watch.product.entity.StockStatus;
import com.allan.price_watch.product.repository.ProductRepository;
import com.allan.price_watch.trackeditem.entity.PriceHistory;
import com.allan.price_watch.trackeditem.repository.PriceHistoryRepository;

/** Persists scrape outcomes: product snapshot, price history, and price-drop event log. */
@Service
public class ScrapeResultService {

  public record RecordedSuccess(Product product, List<TriggeredAlert> alerts) {
  }

  private final ProductRepository productRepository;
  private final PriceHistoryRepository priceHistoryRepository;
  private final OutboxEventRepository outboxEventRepository;

  public ScrapeResultService(
      ProductRepository productRepository,
      PriceHistoryRepository priceHistoryRepository,
      OutboxEventRepository outboxEventRepository) {
    this.productRepository = productRepository;
    this.priceHistoryRepository = priceHistoryRepository;
    this.outboxEventRepository = outboxEventRepository;
  }

  @Transactional
  public RecordedSuccess recordSuccess(Product product, ScrapeResult result) {
    BigDecimal oldPrice = product.getLastKnownPrice();
    StockStatus oldStock = product.getLastKnownStockStatus();
    Instant now = Instant.now();

    boolean priceChanged = oldPrice != null && result.price() != null
        && oldPrice.compareTo(result.price()) != 0;
    boolean stockChanged = oldStock != result.stockStatus();

    if (result.name() != null) {
      product.setName(result.name());
    }
    if (result.thumbnailUrl() != null && !result.thumbnailUrl().isBlank()) {
      product.setThumbnailUrl(result.thumbnailUrl());
    }
    applyVariantFields(product, result);

    product.setLastKnownPrice(result.price());
    product.setLastKnownStockStatus(result.stockStatus());
    product.setLastCheckedAt(now);
    product.setConsecutiveFailures(0);
    product.setLastFailureReason(null);
    product.setLastFailureDetail(null);
    Product saved = productRepository.save(product);

    if ((priceChanged || stockChanged) && result.price() != null) {
      priceHistoryRepository.save(PriceHistory.builder()
          .product(saved)
          .price(result.price())
          .stockStatus(result.stockStatus())
          .build());
    }

    List<TriggeredAlert> alerts = new ArrayList<>(2);

    if (priceChanged && result.price() != null && result.price().compareTo(oldPrice) < 0) {
      Map<String, Object> payload = Map.of(
          OutboxPayloadKeys.OLD_PRICE, oldPrice,
          OutboxPayloadKeys.NEW_PRICE, result.price());
      outboxEventRepository.save(OutboxEvent.builder()
          .product(saved)
          .eventType(OutboxEventType.PRICE_DROP)
          .payload(payload)
          .publishedAt(now)
          .build());
      alerts.add(new TriggeredAlert(OutboxEventType.PRICE_DROP, payload));
    }

    boolean restocked = oldStock != StockStatus.IN_STOCK && result.stockStatus() == StockStatus.IN_STOCK;
    if (restocked) {
      outboxEventRepository.save(OutboxEvent.builder()
          .product(saved)
          .eventType(OutboxEventType.RESTOCK)
          .payload(Map.of())
          .publishedAt(now)
          .build());
      alerts.add(new TriggeredAlert(OutboxEventType.RESTOCK, Map.of()));
    }

    return new RecordedSuccess(saved, alerts);
  }

  @Transactional
  public Product recordFailure(Product product, ScrapeFailureReason reason, String detail) {
    ScrapeFailureReason effective = reason != null ? reason : ScrapeFailureReason.UNKNOWN;
    int increment = ProductHealth.failureIncrement(effective);
    int next = Math.min(
        ProductHealth.UNHEALTHY_FAILURE_THRESHOLD,
        product.getConsecutiveFailures() + increment);
    if (effective.isPermanent()) {
      next = ProductHealth.UNHEALTHY_FAILURE_THRESHOLD;
    }

    product.setConsecutiveFailures(next);
    product.setLastFailureReason(effective);
    product.setLastFailureDetail(truncateDetail(detail));
    product.setLastCheckedAt(Instant.now());
    return productRepository.save(product);
  }

  private static String truncateDetail(String detail) {
    if (detail == null || detail.isBlank()) {
      return null;
    }
    String trimmed = detail.trim();
    return trimmed.length() <= 500 ? trimmed : trimmed.substring(0, 500);
  }

  static void applyVariantFields(Product product, ScrapeResult result) {
    if (result.colorCode() != null) {
      product.setColorCode(result.colorCode());
    }
    if (result.colorName() != null) {
      product.setColorName(result.colorName());
    }
    if (result.sizeCode() != null) {
      product.setSizeCode(result.sizeCode());
    }
    if (result.sizeName() != null) {
      product.setSizeName(result.sizeName());
    }
  }
}
