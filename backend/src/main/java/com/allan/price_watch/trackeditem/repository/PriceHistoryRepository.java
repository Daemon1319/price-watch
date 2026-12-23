package com.allan.price_watch.trackeditem.repository;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.Collection;
import java.util.List;
import java.util.UUID;

import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import com.allan.price_watch.trackeditem.entity.PriceHistory;

/** Price history queries, newest first, plus batched min/max stats. */
public interface PriceHistoryRepository extends JpaRepository<PriceHistory, UUID> {

  interface ProductPriceStats {
    UUID getProductId();

    BigDecimal getLowestPrice();

    BigDecimal getHighestPrice();
  }

  Page<PriceHistory> findByProductIdOrderByRecordedAtDesc(UUID productId, Pageable pageable);

  Page<PriceHistory> findByProductIdAndRecordedAtBetweenOrderByRecordedAtDesc(
      UUID productId, Instant from, Instant to, Pageable pageable);

  @Query("""
      select ph.product.id as productId,
             min(ph.price) as lowestPrice,
             max(ph.price) as highestPrice
      from PriceHistory ph
      where ph.product.id in :productIds
      group by ph.product.id
      """)
  List<ProductPriceStats> findStatsByProductIds(@Param("productIds") Collection<UUID> productIds);
}
