package com.allan.price_watch.trackeditem.dto;

import java.math.BigDecimal;

import com.allan.price_watch.trackeditem.entity.TrackedItemStatus;

import jakarta.validation.constraints.DecimalMin;

/** PATCH body; null fields mean leave unchanged unless clearPriceThreshold is true. */
public record UpdateTrackedItemRequest(
    @DecimalMin(value = "0.0", inclusive = true) BigDecimal priceThreshold,
    Boolean clearPriceThreshold,
    Boolean notifyOnRestockOnly,
    TrackedItemStatus status) {

  public UpdateTrackedItemRequest(
      BigDecimal priceThreshold,
      Boolean notifyOnRestockOnly,
      TrackedItemStatus status) {
    this(priceThreshold, null, notifyOnRestockOnly, status);
  }
}
