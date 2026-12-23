package com.allan.price_watch.security;

import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.time.Duration;
import java.util.UUID;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.TestConfiguration;
import org.springframework.boot.webmvc.test.autoconfigure.WebMvcTest;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Import;
import org.springframework.http.MediaType;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;

import com.allan.price_watch.auth.AuthController;
import com.allan.price_watch.auth.AuthCookieService;
import com.allan.price_watch.auth.AuthService;
import com.allan.price_watch.cron.CronController;
import com.allan.price_watch.dashboard.DashboardController;
import com.allan.price_watch.dashboard.DashboardService;
import com.allan.price_watch.product.ProductController;
import com.allan.price_watch.product.ProductService;
import com.allan.price_watch.scraper.ProductCheckService;
import com.allan.price_watch.trackeditem.TrackedItemController;
import com.allan.price_watch.trackeditem.TrackedItemService;

import io.github.bucket4j.Bandwidth;
import io.github.bucket4j.BucketConfiguration;

/** Verifies the security filter chain: public routes open, /api/** requires valid cookie or Bearer JWT. */
@WebMvcTest(controllers = {
    AuthController.class,
    ProductController.class,
    TrackedItemController.class,
    DashboardController.class,
    CronController.class
})
@Import(SecurityConfig.class)
class SecurityRulesTest {

  @Autowired MockMvc mockMvc;

  @MockitoBean AuthService authService;
  @MockitoBean AuthCookieService authCookieService;
  @MockitoBean ProductService productService;
  @MockitoBean ProductCheckService productCheckService;
  @MockitoBean TrackedItemService trackedItemService;
  @MockitoBean DashboardService dashboardService;

  @MockitoBean JwtService jwtService;
  @MockitoBean ClientIpResolver clientIpResolver;

  @TestConfiguration
  static class RateLimitTestConfig {
    @Bean("apiRateLimitConfiguration")
    BucketConfiguration apiConfig() {
      return BucketConfiguration.builder()
          .addLimit(Bandwidth.builder().capacity(1000).refillGreedy(1000, Duration.ofMinutes(1)).build())
          .build();
    }

    @Bean("authRateLimitConfiguration")
    BucketConfiguration authConfig() {
      return BucketConfiguration.builder()
          .addLimit(Bandwidth.builder().capacity(1000).refillGreedy(1000, Duration.ofMinutes(1)).build())
          .build();
    }
  }

  @ParameterizedTest
  @ValueSource(strings = {
      "/api/v1/auth/register",
      "/api/v1/auth/login",
      "/api/v1/auth/logout"
  })
  void publicAuthEndpointsAreNotBlockedBySecurity(String path) throws Exception {
    int status = mockMvc.perform(post(path)
            .contentType(MediaType.APPLICATION_JSON)
            .content("{}"))
        .andReturn().getResponse().getStatus();

    org.junit.jupiter.api.Assertions.assertNotEquals(401, status);
    org.junit.jupiter.api.Assertions.assertNotEquals(403, status);
  }

  @Test
  void cronEndpointRequiresCronSecret() throws Exception {
    mockMvc.perform(get("/api/v1/cron/check-products"))
        .andExpect(status().isUnauthorized());
  }

  @ParameterizedTest
  @ValueSource(strings = {
      "/api/v1/tracked-items",
      "/api/v1/dashboard/summary",
      "/api/v1/auth/me"
  })
  void protectedEndpointsRejectWithoutToken(String path) throws Exception {
    mockMvc.perform(get(path))
        .andExpect(status().isUnauthorized());
  }

  @Test
  void protectedPostEndpointsRejectWithoutToken() throws Exception {
    mockMvc.perform(post("/api/v1/tracked-items")
            .contentType(MediaType.APPLICATION_JSON)
            .content("""
                {"url":"https://www.uniqlo.com/ph/en/products/E482465-000"}
                """))
        .andExpect(status().isUnauthorized());

    mockMvc.perform(post("/api/v1/products/check-all"))
        .andExpect(status().isUnauthorized());
  }

  @Test
  void protectedEndpointAcceptsValidSessionCookie() throws Exception {
    UUID userId = UUID.randomUUID();
    String fakeToken = "valid-jwt-token";

    when(authCookieService.readSessionCookie(org.mockito.ArgumentMatchers.any())).thenReturn(fakeToken);
    when(jwtService.isTokenValid(fakeToken)).thenReturn(true);
    when(jwtService.extractUserId(fakeToken)).thenReturn(userId);
    when(trackedItemService.list(
        org.mockito.ArgumentMatchers.eq(userId),
        org.mockito.ArgumentMatchers.any(),
        org.mockito.ArgumentMatchers.anyBoolean(),
        org.mockito.ArgumentMatchers.any()))
        .thenReturn(org.springframework.data.domain.Page.empty());

    mockMvc.perform(get("/api/v1/tracked-items"))
        .andExpect(status().isOk());
  }

  @Test
  void invalidBearerTokenStillRejects() throws Exception {
    when(jwtService.isTokenValid(anyString())).thenReturn(false);

    mockMvc.perform(get("/api/v1/tracked-items")
            .header("Authorization", "Bearer garbage-token"))
        .andExpect(status().isUnauthorized());
  }
}
