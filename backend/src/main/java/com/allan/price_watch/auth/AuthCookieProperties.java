package com.allan.price_watch.auth;

import org.springframework.boot.context.properties.ConfigurationProperties;

/** Settings for the single HttpOnly session JWT cookie. */
@ConfigurationProperties("app.auth.cookie")
public record AuthCookieProperties(
    String name,
    String path,
    long maxAgeDays,
    String sameSite,
    boolean secure) {

  public AuthCookieProperties {
    if (name == null || name.isBlank()) {
      name = "pw_session";
    }
    if (path == null || path.isBlank()) {
      path = "/";
    }
    if (maxAgeDays <= 0) {
      maxAgeDays = 7;
    }
    if (sameSite == null || sameSite.isBlank()) {
      sameSite = "Lax";
    }
  }
}
