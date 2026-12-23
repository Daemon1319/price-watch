package com.allan.price_watch.dashboard;

import java.math.BigDecimal;
import java.time.Duration;
import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.UUID;
import java.util.stream.Collectors;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.data.domain.PageRequest;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.allan.price_watch.dashboard.dto.DashboardSummaryResponse;
import com.allan.price_watch.dashboard.dto.DashboardSummaryResponse.PriceDropEntry;
import com.allan.price_watch.notification.OutboxPayloadKeys;
import com.allan.price_watch.notification.entity.OutboxEvent;
import com.allan.price_watch.notification.repository.OutboxEventRepository;
import com.allan.price_watch.product.ProductHealth;
import com.allan.price_watch.product.entity.Product;
import com.allan.price_watch.product.entity.StockStatus;
import com.allan.price_watch.trackeditem.entity.TrackedItem;
import com.allan.price_watch.trackeditem.entity.TrackedItemStatus;
import com.allan.price_watch.trackeditem.repository.TrackedItemRepository;

/** Builds the dashboard summary for a user directly from Postgres. */
@Service
public class DashboardService {

  private static final Logger log = LoggerFactory.getLogger(DashboardService.class);

  private static final int RECENT_PRICE_DROPS_LIMIT = 10;
  private static final Duration RECENT_WINDOW = Duration.ofDays(7);

  private final TrackedItemRepository trackedItemRepository;
  private final OutboxEventRepository outboxEventRepository;

  public DashboardService(
      TrackedItemRepository trackedItemRepository,
      OutboxEventRepository outboxEventRepository) {
    this.trackedItemRepository = trackedItemRepository;
    this.outboxEventRepository = outboxEventRepository;
  }

  @Transactional(readOnly = true)
  public DashboardSummaryResponse getSummary(UUID userId) {
    List<TrackedItem> allItems = trackedItemRepository.findByUserId(userId);
    long totalTrackedItems = allItems.size();
    long inStockCount = allItems.stream()
        .filter(ti -> ti.getProduct().getLastKnownStockStatus() == StockStatus.IN_STOCK)
        .count();
    long pausedCount = allItems.stream()
        .filter(ti -> ti.getStatus() == TrackedItemStatus.PAUSED)
        .count();
    long unhealthyCount = allItems.stream()
        .filter(ti -> ti.getProduct().getConsecutiveFailures() >= ProductHealth.UNHEALTHY_FAILURE_THRESHOLD)
        .count();

    List<PriceDropEntry> recentPriceDrops = buildRecentPriceDrops(userId, allItems);

    return new DashboardSummaryResponse(
        totalTrackedItems,
        inStockCount,
        pausedCount,
        recentPriceDrops,
        unhealthyCount);
  }

  private List<PriceDropEntry> buildRecentPriceDrops(UUID userId, List<TrackedItem> allItems) {
    if (allItems.isEmpty()) {
      return List.of();
    }

    Map<UUID, UUID> trackedItemIdByProductId = allItems.stream()
        .collect(Collectors.toMap(ti -> ti.getProduct().getId(), TrackedItem::getId, (a, b) -> a));

    List<OutboxEvent> events = outboxEventRepository.findRecentPriceDropsForUser(
        userId, Instant.now().minus(RECENT_WINDOW), PageRequest.of(0, RECENT_PRICE_DROPS_LIMIT));

    return events.stream()
        .map(event -> toPriceDropEntry(event, trackedItemIdByProductId))
        .filter(Objects::nonNull)
        .toList();
  }

  private PriceDropEntry toPriceDropEntry(OutboxEvent event, Map<UUID, UUID> trackedItemIdByProductId) {
    Map<String, Object> payload = event.getPayload();
    if (payload == null) {
      log.warn("Skipping price-drop event {} — null payload", event.getId());
      return null;
    }

    Product product = event.getProduct();
    UUID trackedItemId = trackedItemIdByProductId.get(product.getId());
    if (trackedItemId == null) {
      return null;
    }

    BigDecimal oldPrice = toBigDecimal(payload.get(OutboxPayloadKeys.OLD_PRICE));
    BigDecimal newPrice = toBigDecimal(payload.get(OutboxPayloadKeys.NEW_PRICE));
    if (oldPrice == null || newPrice == null) {
      log.warn("Skipping price-drop event {} — missing price keys", event.getId());
      return null;
    }

    return new PriceDropEntry(
        trackedItemId,
        product.getName(),
        product.getThumbnailUrl(),
        product.getColorName() != null ? product.getColorName() : product.getColorCode(),
        product.getSizeName() != null ? product.getSizeName() : product.getSizeCode(),
        oldPrice,
        newPrice,
        event.getCreatedAt());
  }

  private static BigDecimal toBigDecimal(Object value) {
    if (value == null) {
      return null;
    }
    if (value instanceof BigDecimal bd) {
      return bd;
    }
    if (value instanceof Number n) {
      return BigDecimal.valueOf(n.doubleValue());
    }
    try {
      return new BigDecimal(value.toString());
    } catch (NumberFormatException e) {
      return null;
    }
  }
}
