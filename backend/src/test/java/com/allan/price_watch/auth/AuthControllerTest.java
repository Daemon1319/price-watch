package com.allan.price_watch.auth;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.time.Duration;
import java.util.UUID;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.TestConfiguration;
import org.springframework.boot.webmvc.test.autoconfigure.WebMvcTest;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Import;
import org.springframework.http.MediaType;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;

import com.allan.price_watch.auth.AuthService.AuthenticatedSession;
import com.allan.price_watch.auth.dto.AuthUserResponse;
import com.allan.price_watch.auth.dto.LoginRequest;
import com.allan.price_watch.auth.dto.RegisterRequest;
import com.allan.price_watch.common.exception.GlobalExceptionHandler;
import com.allan.price_watch.security.ClientIpResolver;
import com.allan.price_watch.security.JwtService;
import com.allan.price_watch.security.SecurityConfig;

import io.github.bucket4j.Bandwidth;
import io.github.bucket4j.BucketConfiguration;

/** Slice test for {@link AuthController}: validation, cookie behavior, and /me. */
@WebMvcTest(AuthController.class)
@Import({SecurityConfig.class, GlobalExceptionHandler.class})
class AuthControllerTest {

  @Autowired MockMvc mockMvc;

  @MockitoBean AuthService authService;
  @MockitoBean AuthCookieService authCookieService;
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

  @Test
  void registerReturnsUserAndSetsCookieOnSuccess() throws Exception {
    UUID userId = UUID.randomUUID();
    when(authService.register(any(RegisterRequest.class)))
        .thenReturn(new AuthenticatedSession(new AuthUserResponse(userId, "user@example.com"), "jwt-token"));

    mockMvc.perform(post("/api/v1/auth/register")
            .contentType(MediaType.APPLICATION_JSON)
            .content("""
                {"email":"user@example.com","password":"securePass1"}
                """))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.id").value(userId.toString()))
        .andExpect(jsonPath("$.email").value("user@example.com"));

    verify(authCookieService).setSessionCookie(any(), eq("jwt-token"));
  }

  @Test
  void registerRejectsMissingEmail() throws Exception {
    mockMvc.perform(post("/api/v1/auth/register")
            .contentType(MediaType.APPLICATION_JSON)
            .content("""
                {"password":"securePass1"}
                """))
        .andExpect(status().isBadRequest())
        .andExpect(jsonPath("$.title").value("Validation Failed"))
        .andExpect(jsonPath("$.fieldErrors.email").exists());
  }

  @Test
  void registerRejectsInvalidEmailFormat() throws Exception {
    mockMvc.perform(post("/api/v1/auth/register")
            .contentType(MediaType.APPLICATION_JSON)
            .content("""
                {"email":"not-an-email","password":"securePass1"}
                """))
        .andExpect(status().isBadRequest())
        .andExpect(jsonPath("$.fieldErrors.email").exists());
  }

  @Test
  void registerRejectsShortPassword() throws Exception {
    mockMvc.perform(post("/api/v1/auth/register")
            .contentType(MediaType.APPLICATION_JSON)
            .content("""
                {"email":"user@example.com","password":"short"}
                """))
        .andExpect(status().isBadRequest())
        .andExpect(jsonPath("$.fieldErrors.password").exists());
  }

  @Test
  void loginReturnsUserAndSetsCookie() throws Exception {
    UUID userId = UUID.randomUUID();
    when(authService.login(any(LoginRequest.class)))
        .thenReturn(new AuthenticatedSession(new AuthUserResponse(userId, "user@example.com"), "jwt-token"));

    mockMvc.perform(post("/api/v1/auth/login")
            .contentType(MediaType.APPLICATION_JSON)
            .content("""
                {"email":"user@example.com","password":"correctPass1"}
                """))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.email").value("user@example.com"));

    verify(authCookieService).setSessionCookie(any(), eq("jwt-token"));
  }

  @Test
  void meRequiresAuthentication() throws Exception {
    mockMvc.perform(get("/api/v1/auth/me"))
        .andExpect(status().isUnauthorized());
  }

  @Test
  void logoutClearsCookieWithoutNeedingValidSession() throws Exception {
    mockMvc.perform(post("/api/v1/auth/logout"))
        .andExpect(status().isNoContent());

    verify(authCookieService).clearSessionCookie(any());
  }
}
