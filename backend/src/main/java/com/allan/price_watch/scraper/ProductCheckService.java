package com.allan.price_watch.scraper;

import java.net.URI;
import java.time.Duration;
import java.time.Instant;
import java.util.List;
import java.util.Set;
import java.util.UUID;
import java.util.concurrent.ConcurrentHashMap;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;

import com.allan.price_watch.common.exception.InvalidVariantException;
import com.allan.price_watch.common.exception.ManualCheckRateLimitedException;
import com.allan.price_watch.common.exception.ResourceNotFoundException;
import com.allan.price_watch.common.exception.ScrapeFailedException;
import com.allan.price_watch.notification.NotificationService;
import com.allan.price_watch.product.ProductHealth;
import com.allan.price_watch.product.dto.ManualCheckAllResponse;
import com.allan.price_watch.product.dto.ProductResponse;
import com.allan.price_watch.product.entity.Product;
import com.allan.price_watch.product.entity.ScrapeFailureReason;
import com.allan.price_watch.product.repository.ProductRepository;
import com.allan.price_watch.scraper.ScrapeResultService.RecordedSuccess;
import com.allan.price_watch.trackeditem.repository.TrackedItemRepository;

/**
 * Runs product scrapes directly (no RabbitMQ or Redis).
 * Uses Postgres {@code last_checked_at} for per-product cooldowns and lightweight
 * in-memory state for user cooldowns and in-flight deduplication.
 */
@Service
public class ProductCheckService {

  private static final Logger log = LoggerFactory.getLogger(ProductCheckService.class);

  private record UserWindow(Instant windowStart, int count) {
  }

  private final TrackedItemRepository trackedItemRepository;
  private final ProductRepository productRepository;
  private final ScraperFactory scraperFactory;
  private final ScrapeResultService scrapeResultService;
  private final NotificationService notificationService;

  private final Duration productCooldown;
  private final int userHourlyLimit;
  private final Duration checkAllCooldown;
  private final Duration cronStaleAfter;
  private final long batchDelayMs;

  private final Set<UUID> inFlight = ConcurrentHashMap.newKeySet();
  private final ConcurrentHashMap<UUID, UserWindow> userHourlyCounts = new ConcurrentHashMap<>();
  private final ConcurrentHashMap<UUID, Instant> userCheckAllLastRun = new ConcurrentHashMap<>();

  public ProductCheckService(
      TrackedItemRepository trackedItemRepository,
      ProductRepository productRepository,
      ScraperFactory scraperFactory,
      ScrapeResultService scrapeResultService,
      NotificationService notificationService,
      @Value("${app.scraper.manual-check.product-cooldown:5m}") Duration productCooldown,
      @Value("${app.scraper.manual-check.user-hourly-limit:20}") int userHourlyLimit,
      @Value("${app.scraper.manual-check.check-all-cooldown:30m}") Duration checkAllCooldown,
      @Value("${app.scraper.cron-stale-after:3h}") Duration cronStaleAfter,
      @Value("${app.scraper.batch-delay-ms:400}") long batchDelayMs) {
    this.trackedItemRepository = trackedItemRepository;
    this.productRepository = productRepository;
    this.scraperFactory = scraperFactory;
    this.scrapeResultService = scrapeResultService;
    this.notificationService = notificationService;
    this.productCooldown = productCooldown;
    this.userHourlyLimit = Math.max(1, userHourlyLimit);
    this.checkAllCooldown = checkAllCooldown;
    this.cronStaleAfter = cronStaleAfter;
    this.batchDelayMs = Math.max(0, batchDelayMs);
  }

  /** Scrapes one product immediately for an authenticated user and returns the updated snapshot. */
  public ProductResponse requestManualCheck(UUID userId, UUID productId) {
    if (!trackedItemRepository.existsByUserIdAndProductId(userId, productId)) {
      throw new ResourceNotFoundException("No product found with id " + productId);
    }
    Product product = productRepository.findById(productId)
        .orElseThrow(() -> new ResourceNotFoundException("No product found with id " + productId));

    Instant now = Instant.now();
    if (product.getLastCheckedAt() != null
        && product.getLastCheckedAt().plus(productCooldown).isAfter(now)) {
      throw new ManualCheckRateLimitedException(
          "This product was checked recently. Try again in up to "
              + formatDuration(productCooldown) + ".");
    }

    claimUserHourlySlot(userId, now);
    Product updated = checkProduct(product);
    return ProductResponse.from(updated);
  }

  /** Scrapes all ACTIVE products tracked by the user that are outside the per-product cooldown. */
  public ManualCheckAllResponse requestManualCheckAll(UUID userId) {
    Instant now = Instant.now();
    Instant lastRun = userCheckAllLastRun.get(userId);
    if (lastRun != null && lastRun.plus(checkAllCooldown).isAfter(now)) {
      throw new ManualCheckRateLimitedException(
          "You already refreshed all products recently. Try again in up to "
              + formatDuration(checkAllCooldown) + ".");
    }
    userCheckAllLastRun.put(userId, now);

    List<UUID> ids = trackedItemRepository.findDistinctActiveProductIdsByUserId(userId);
    int checked = runBatch(ids, now.minus(productCooldown));
    log.info("Manual check-all refreshed {} of {} active product(s) for user {}",
        checked, ids.size(), userId);
    return new ManualCheckAllResponse(checked);
  }

  /** Cron entrypoint: scrapes all healthy ACTIVE products not checked within {@code cronStaleAfter}. */
  public int checkStaleHealthyActive() {
    Instant cutoff = Instant.now().minus(cronStaleAfter);
    List<UUID> ids = trackedItemRepository.findDistinctActiveHealthyStaleProductIds(
        ProductHealth.UNHEALTHY_FAILURE_THRESHOLD, cutoff);
    int checked = runBatch(ids, cutoff);
    log.info("Cron check refreshed {} stale healthy product(s)", checked);
    return checked;
  }

  private int runBatch(List<UUID> productIds, Instant skipCheckedAfter) {
    int checked = 0;
    for (int i = 0; i < productIds.size(); i++) {
      Product product = productRepository.findById(productIds.get(i)).orElse(null);
      if (product == null) {
        continue;
      }
      if (skipCheckedAfter != null
          && product.getLastCheckedAt() != null
          && product.getLastCheckedAt().isAfter(skipCheckedAfter)) {
        continue;
      }
      if (checked > 0 && batchDelayMs > 0) {
        sleepQuietly(batchDelayMs);
      }
      checkProduct(product);
      checked++;
    }
    return checked;
  }

  /** Scrapes a single product, persists the outcome, and sends email alerts outside the DB TX. */
  public Product checkProduct(Product product) {
    UUID productId = product.getId();
    if (!inFlight.add(productId)) {
      return product;
    }

    try {
      URI uri = URI.create(product.getNormalizedUrl());
      Scraper scraper = scraperFactory.resolve(uri);
      ScrapeResult result = scraper.fetch(uri);
      RecordedSuccess recorded = scrapeResultService.recordSuccess(product, result);
      notificationService.notifyTrackers(productId, recorded.alerts());
      return recorded.product();
    } catch (InvalidVariantException e) {
      log.debug("Variant missing for product {}: {}", productId, e.getMessage());
      return scrapeResultService.recordFailure(product, ScrapeFailureReason.VARIANT_MISSING, e.getMessage());
    } catch (ScrapeFailedException e) {
      log.debug("Scrape failed for product {}: {}", productId, e.getMessage());
      return scrapeResultService.recordFailure(product, e.getReason(), e.getMessage());
    } catch (RuntimeException e) {
      log.warn("Unexpected scrape error for product {}: {}", productId, e.getMessage());
      return scrapeResultService.recordFailure(product, ScrapeFailureReason.UNKNOWN, e.getMessage());
    } finally {
      inFlight.remove(productId);
    }
  }

  private void claimUserHourlySlot(UUID userId, Instant now) {
    if (userHourlyCounts.size() > 5_000) {
      Instant cutoff = now.minus(Duration.ofHours(1));
      userHourlyCounts.entrySet().removeIf(e -> e.getValue().windowStart().isBefore(cutoff));
    }
    UserWindow updated = userHourlyCounts.compute(userId, (id, existing) -> {
      if (existing == null || existing.windowStart().plus(Duration.ofHours(1)).isBefore(now)) {
        return new UserWindow(now, 1);
      }
      return new UserWindow(existing.windowStart(), existing.count() + 1);
    });
    if (updated.count() > userHourlyLimit) {
      throw new ManualCheckRateLimitedException(
          "Manual check limit reached (" + userHourlyLimit + " per hour). Try again later.");
    }
  }

  private static void sleepQuietly(long ms) {
    try {
      Thread.sleep(ms);
    } catch (InterruptedException e) {
      Thread.currentThread().interrupt();
    }
  }

  private static String formatDuration(Duration d) {
    long minutes = d.toMinutes();
    if (minutes > 0 && d.minusMinutes(minutes).isZero()) {
      return minutes + (minutes == 1 ? " minute" : " minutes");
    }
    return d.toString().substring(2).toLowerCase();
  }
}
