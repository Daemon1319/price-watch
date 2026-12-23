package com.allan.price_watch.notification;

import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.math.BigDecimal;
import java.util.Map;

import org.junit.jupiter.api.Test;

import com.allan.price_watch.notification.entity.OutboxEventType;
import com.allan.price_watch.trackeditem.entity.TrackedItem;

class NotificationServiceTest {

  @Test
  void restockOnlyTrackerIgnoresPriceDrops() {
    TrackedItem tracker = TrackedItem.builder()
        .notifyOnRestockOnly(true)
        .build();

    assertFalse(NotificationService.shouldNotify(
        tracker,
        OutboxEventType.PRICE_DROP,
        Map.of("oldPrice", new BigDecimal("1000"), "newPrice", new BigDecimal("500"))));
    assertTrue(NotificationService.shouldNotify(
        tracker,
        OutboxEventType.RESTOCK,
        Map.of()));
  }

  @Test
  void priceThresholdFiltersSmallDrops() {
    TrackedItem tracker = TrackedItem.builder()
        .notifyOnRestockOnly(false)
        .priceThreshold(new BigDecimal("200"))
        .build();

    assertFalse(NotificationService.shouldNotify(
        tracker,
        OutboxEventType.PRICE_DROP,
        Map.of("oldPrice", new BigDecimal("1000"), "newPrice", new BigDecimal("850"))));
    assertTrue(NotificationService.shouldNotify(
        tracker,
        OutboxEventType.PRICE_DROP,
        Map.of("oldPrice", new BigDecimal("1000"), "newPrice", new BigDecimal("800"))));
  }
}
