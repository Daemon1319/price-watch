package com.allan.price_watch.product.dto;

/** Response for POST /api/v1/products/check-all. */
public record ManualCheckAllResponse(
    int checked) {
}
