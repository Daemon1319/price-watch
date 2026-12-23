package com.allan.price_watch.auth.dto;

import java.util.UUID;

/** Authenticated user payload returned by register, login, and /auth/me. */
public record AuthUserResponse(
    UUID id,
    String email) {
}
