package com.allan.price_watch.security;

import java.io.IOException;
import java.time.Instant;
import java.util.UUID;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.atomic.AtomicLong;

import org.jspecify.annotations.NonNull;
import org.springframework.beans.factory.annotation.Qualifier;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.stereotype.Component;
import org.springframework.web.filter.OncePerRequestFilter;

import io.github.bucket4j.Bucket;
import io.github.bucket4j.BucketConfiguration;
import io.github.bucket4j.Bandwidth;
import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;

/** In-memory Bucket4j rate limiter for /api/** requests (per-user or per-IP). */
@Component
public class RateLimitFilter extends OncePerRequestFilter {

  private static final long STALE_BUCKET_MS = 5 * 60 * 1000L;
  private static final int MAX_BUCKETS = 10_000;

  private record BucketEntry(Bucket bucket, volatile_long lastTouched) {
  }

  private static final class volatile_long {
    volatile long value;

    volatile_long(long value) {
      this.value = value;
    }
  }

  private final BucketConfiguration apiConfiguration;
  private final BucketConfiguration authConfiguration;
  private final ClientIpResolver clientIpResolver;
  private final ConcurrentHashMap<String, BucketEntry> buckets = new ConcurrentHashMap<>();
  private final AtomicLong lastCleanupMs = new AtomicLong(0);

  public RateLimitFilter(
      @Qualifier("apiRateLimitConfiguration") BucketConfiguration apiRateLimitConfiguration,
      @Qualifier("authRateLimitConfiguration") BucketConfiguration authRateLimitConfiguration,
      ClientIpResolver clientIpResolver) {
    this.apiConfiguration = apiRateLimitConfiguration;
    this.authConfiguration = authRateLimitConfiguration;
    this.clientIpResolver = clientIpResolver;
  }

  @Override
  protected boolean shouldNotFilter(@NonNull HttpServletRequest request) {
    if ("OPTIONS".equalsIgnoreCase(request.getMethod())) {
      return true;
    }
    String path = normalizedPath(request);
    return !path.startsWith("/api/") || path.startsWith("/api/v1/cron/");
  }

  @Override
  protected void doFilterInternal(
      @NonNull HttpServletRequest request,
      @NonNull HttpServletResponse response,
      @NonNull FilterChain filterChain) throws ServletException, IOException {

    long now = Instant.now().toEpochMilli();
    evictStaleIfNeeded(now);

    boolean authEndpoint = isStrictAuthEndpoint(request);
    String key = (authEndpoint ? "auth:" : "api:") + resolveClientKey(request);
    BucketConfiguration config = authEndpoint ? authConfiguration : apiConfiguration;

    BucketEntry entry = buckets.compute(key, (k, existing) -> {
      if (existing != null) {
        existing.lastTouched().value = now;
        return existing;
      }
      var builder = Bucket.builder();
      for (Bandwidth limit : config.getBandwidths()) {
        builder.addLimit(limit);
      }
      return new BucketEntry(builder.build(), new volatile_long(now));
    });

    if (!entry.bucket().tryConsume(1)) {
      response.setStatus(HttpStatus.TOO_MANY_REQUESTS.value());
      response.setContentType(MediaType.APPLICATION_JSON_VALUE);
      response.setHeader("Retry-After", "60");
      response.setHeader("Cache-Control", "no-store");
      response.getWriter().write("{\"title\":\"Too Many Requests\",\"status\":429}");
      return;
    }

    filterChain.doFilter(request, response);
  }

  private void evictStaleIfNeeded(long now) {
    long prev = lastCleanupMs.get();
    if (buckets.size() < MAX_BUCKETS && now - prev < STALE_BUCKET_MS) {
      return;
    }
    if (!lastCleanupMs.compareAndSet(prev, now)) {
      return;
    }
    buckets.entrySet().removeIf(e -> now - e.getValue().lastTouched().value > STALE_BUCKET_MS);
  }

  static boolean isStrictAuthEndpoint(HttpServletRequest request) {
    if (!"POST".equalsIgnoreCase(request.getMethod())) {
      return false;
    }
    String path = normalizedPath(request);
    return "/api/v1/auth/login".equals(path) || "/api/v1/auth/register".equals(path);
  }

  private static String normalizedPath(HttpServletRequest request) {
    String path = request.getRequestURI();
    if (path == null) {
      return "";
    }
    String context = request.getContextPath();
    if (context != null && !context.isEmpty() && path.startsWith(context)) {
      return path.substring(context.length());
    }
    return path;
  }

  private String resolveClientKey(HttpServletRequest request) {
    Authentication auth = SecurityContextHolder.getContext().getAuthentication();
    if (auth != null && auth.isAuthenticated() && auth.getPrincipal() instanceof UUID userId) {
      return "user:" + userId;
    }
    return "ip:" + clientIpResolver.resolve(request);
  }
}
