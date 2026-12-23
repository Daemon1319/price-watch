package com.allan.price_watch.security;

import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

import jakarta.servlet.http.HttpServletRequest;

/** Resolves client IP for rate limiting, preferring Vercel's forwarded header when deployed on Vercel. */
@Component
public class ClientIpResolver {

  private final boolean trustForwardedHeaders;
  private final boolean onVercel;

  @Autowired
  public ClientIpResolver(
      @Value("${app.rate-limit.trust-forwarded-headers:false}") boolean trustForwardedHeaders) {
    this(trustForwardedHeaders, "1".equals(System.getenv("VERCEL")));
  }

  ClientIpResolver(boolean trustForwardedHeaders, boolean onVercel) {
    this.trustForwardedHeaders = trustForwardedHeaders;
    this.onVercel = onVercel;
  }

  public String resolve(HttpServletRequest request) {
    if (onVercel) {
      String vercelIp = request.getHeader("X-Vercel-Forwarded-For");
      if (vercelIp != null && !vercelIp.isBlank()) {
        return vercelIp.split(",")[0].trim();
      }
    }
    if (trustForwardedHeaders || onVercel) {
      String forwarded = request.getHeader("X-Forwarded-For");
      if (forwarded != null && !forwarded.isBlank()) {
        return forwarded.split(",")[0].trim();
      }
    }
    return request.getRemoteAddr();
  }

  public boolean trustsForwardedHeaders() {
    return trustForwardedHeaders || onVercel;
  }
}
