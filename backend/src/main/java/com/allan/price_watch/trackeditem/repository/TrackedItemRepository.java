package com.allan.price_watch.trackeditem.repository;

import java.time.Instant;
import java.util.Collection;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import com.allan.price_watch.trackeditem.entity.TrackedItem;
import com.allan.price_watch.trackeditem.entity.TrackedItemStatus;

/** User-scoped queries for tracked-item subscriptions. */
public interface TrackedItemRepository extends JpaRepository<TrackedItem, UUID> {

  @EntityGraph(attributePaths = "product")
  Page<TrackedItem> findByUserId(UUID userId, Pageable pageable);

  @EntityGraph(attributePaths = "product")
  List<TrackedItem> findByUserId(UUID userId);

  @EntityGraph(attributePaths = "product")
  Page<TrackedItem> findByUserIdAndStatusIn(
      UUID userId, Collection<TrackedItemStatus> statuses, Pageable pageable);

  @EntityGraph(attributePaths = "product")
  Page<TrackedItem> findByUserIdAndProduct_ConsecutiveFailuresGreaterThanEqual(
      UUID userId, int minFailures, Pageable pageable);

  @EntityGraph(attributePaths = "product")
  Optional<TrackedItem> findByIdAndUserId(UUID id, UUID userId);

  boolean existsByUserIdAndProductId(UUID userId, UUID productId);

  long countByUserId(UUID userId);

  long countByUserIdAndProduct_ConsecutiveFailuresGreaterThanEqual(UUID userId, int threshold);

  @Query("""
      select distinct ti.product.id from TrackedItem ti
      where ti.user.id = :userId
        and ti.status = com.allan.price_watch.trackeditem.entity.TrackedItemStatus.ACTIVE
      """)
  List<UUID> findDistinctActiveProductIdsByUserId(@Param("userId") UUID userId);

  @Query("""
      select distinct ti.product.id from TrackedItem ti
      where ti.status = com.allan.price_watch.trackeditem.entity.TrackedItemStatus.ACTIVE
        and ti.product.consecutiveFailures < :maxFailures
        and (ti.product.lastCheckedAt is null or ti.product.lastCheckedAt < :staleBefore)
      """)
  List<UUID> findDistinctActiveHealthyStaleProductIds(
      @Param("maxFailures") int maxFailures,
      @Param("staleBefore") Instant staleBefore);

  @Query("""
      select ti from TrackedItem ti
      join fetch ti.user
      where ti.product.id = :productId
        and ti.status = com.allan.price_watch.trackeditem.entity.TrackedItemStatus.ACTIVE
      """)
  List<TrackedItem> findActiveByProductIdWithUser(@Param("productId") UUID productId);
}
