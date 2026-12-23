package com.allan.price_watch.cron;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.util.Map;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestMethod;
import org.springframework.web.bind.annotation.RestController;

import com.allan.price_watch.scraper.ProductCheckService;

/**
 * HTTP cron endpoint invoked by Vercel Cron (or an external scheduler like cron-job.org).
 * Protected by {@code Authorization: Bearer <CRON_SECRET>}.
 */
@RestController
@RequestMapping("/api/v1/cron")
public class CronController {

  private static final String BEARER_PREFIX = "Bearer ";

  private final ProductCheckService productCheckService;
  private final String cronSecret;

  public CronController(
      ProductCheckService productCheckService,
      @Value("${app.cron.secret:}") String cronSecret) {
    this.productCheckService = productCheckService;
    this.cronSecret = cronSecret != null ? cronSecret.trim() : "";
  }

  @RequestMapping(value = "/check-products", method = {RequestMethod.GET, RequestMethod.POST})
  public ResponseEntity<Map<String, Object>> checkProducts(
      @RequestHeader(value = "Authorization", required = false) String authHeader) {
    if (!isAuthorized(authHeader)) {
      return ResponseEntity.status(HttpStatus.UNAUTHORIZED)
          .body(Map.of("title", "Unauthorized", "status", 401));
    }
    int checked = productCheckService.checkStaleHealthyActive();
    return ResponseEntity.ok(Map.of("checked", checked));
  }

  private boolean isAuthorized(String authHeader) {
    if (cronSecret.isEmpty() || authHeader == null || !authHeader.startsWith(BEARER_PREFIX)) {
      return false;
    }
    String provided = authHeader.substring(BEARER_PREFIX.length()).trim();
    return MessageDigest.isEqual(
        cronSecret.getBytes(StandardCharsets.UTF_8),
        provided.getBytes(StandardCharsets.UTF_8));
  }
}
