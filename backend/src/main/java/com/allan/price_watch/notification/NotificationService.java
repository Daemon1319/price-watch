package com.allan.price_watch.notification;

import java.math.BigDecimal;
import java.util.List;
import java.util.Map;
import java.util.UUID;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;

import com.allan.price_watch.notification.entity.OutboxEventType;
import com.allan.price_watch.product.entity.Product;
import com.allan.price_watch.product.repository.ProductRepository;
import com.allan.price_watch.trackeditem.entity.TrackedItem;
import com.allan.price_watch.trackeditem.repository.TrackedItemRepository;

/** Directly emails eligible trackers when a product drops in price or restocks. */
@Service
public class NotificationService {

  private static final Logger log = LoggerFactory.getLogger(NotificationService.class);

  public record TriggeredAlert(OutboxEventType eventType, Map<String, Object> payload) {
  }

  private final ProductRepository productRepository;
  private final TrackedItemRepository trackedItemRepository;
  private final NotificationMailService mailService;

  public NotificationService(
      ProductRepository productRepository,
      TrackedItemRepository trackedItemRepository,
      NotificationMailService mailService) {
    this.productRepository = productRepository;
    this.trackedItemRepository = trackedItemRepository;
    this.mailService = mailService;
  }

  public void notifyTrackers(UUID productId, List<TriggeredAlert> alerts) {
    if (alerts == null || alerts.isEmpty()) {
      return;
    }

    Product product = productRepository.findById(productId).orElse(null);
    if (product == null) {
      return;
    }

    List<TrackedItem> trackers = trackedItemRepository.findActiveByProductIdWithUser(productId);
    if (trackers.isEmpty()) {
      return;
    }

    for (TriggeredAlert alert : alerts) {
      for (TrackedItem tracker : trackers) {
        if (!shouldNotify(tracker, alert.eventType(), alert.payload())) {
          continue;
        }
        try {
          mailService.send(tracker.getUser().getEmail(), product, alert.eventType(), alert.payload());
        } catch (RuntimeException e) {
          log.warn("Failed sending {} email to {} for product {}: {}",
              alert.eventType(), tracker.getUser().getEmail(), productId, e.getMessage());
        }
      }
    }
  }

  static boolean shouldNotify(TrackedItem tracker, OutboxEventType eventType, Map<String, Object> payload) {
    if (tracker.isNotifyOnRestockOnly()) {
      return eventType == OutboxEventType.RESTOCK;
    }

    return switch (eventType) {
      case RESTOCK -> true;
      case PRICE_DROP -> meetsPriceDropThreshold(tracker.getPriceThreshold(), payload);
      case PRICE_INCREASE, OUT_OF_STOCK -> false;
    };
  }

  private static boolean meetsPriceDropThreshold(BigDecimal threshold, Map<String, Object> payload) {
    if (threshold == null) {
      return true;
    }
    BigDecimal oldPrice = toBigDecimal(payload.get(OutboxPayloadKeys.OLD_PRICE));
    BigDecimal newPrice = toBigDecimal(payload.get(OutboxPayloadKeys.NEW_PRICE));
    if (oldPrice == null || newPrice == null) {
      return true;
    }
    return oldPrice.subtract(newPrice).compareTo(threshold) >= 0;
  }

  private static BigDecimal toBigDecimal(Object value) {
    if (value == null) {
      return null;
    }
    if (value instanceof BigDecimal bd) {
      return bd;
    }
    return new BigDecimal(value.toString());
  }
}
