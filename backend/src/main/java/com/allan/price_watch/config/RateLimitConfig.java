package com.allan.price_watch.config;

import java.time.Duration;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.web.servlet.FilterRegistrationBean;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

import com.allan.price_watch.security.RateLimitFilter;

import io.github.bucket4j.Bandwidth;
import io.github.bucket4j.BucketConfiguration;

/** In-memory Bucket4j configurations for API and auth rate limits. */
@Configuration
public class RateLimitConfig {

  @Bean(name = "apiRateLimitConfiguration")
  public BucketConfiguration apiRateLimitConfiguration(
      @Value("${app.rate-limit.capacity:60}") long capacity,
      @Value("${app.rate-limit.refill-per-minute:60}") long refillPerMinute) {
    return bucket(capacity, refillPerMinute);
  }

  @Bean(name = "authRateLimitConfiguration")
  public BucketConfiguration authRateLimitConfiguration(
      @Value("${app.rate-limit.auth-capacity:10}") long capacity,
      @Value("${app.rate-limit.auth-refill-per-minute:10}") long refillPerMinute) {
    return bucket(capacity, refillPerMinute);
  }

  private static BucketConfiguration bucket(long capacity, long refillPerMinute) {
    Bandwidth limit = Bandwidth.builder()
        .capacity(capacity)
        .refillGreedy(refillPerMinute, Duration.ofMinutes(1))
        .build();
    return BucketConfiguration.builder().addLimit(limit).build();
  }

  @Bean
  public FilterRegistrationBean<RateLimitFilter> rateLimitFilterRegistration(RateLimitFilter filter) {
    FilterRegistrationBean<RateLimitFilter> registration = new FilterRegistrationBean<>(filter);
    registration.setEnabled(false);
    return registration;
  }
}
