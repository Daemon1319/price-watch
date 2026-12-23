package com.allan.price_watch.auth;

import java.util.UUID;

import org.springframework.http.CacheControl;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import com.allan.price_watch.auth.AuthService.AuthenticatedSession;
import com.allan.price_watch.auth.dto.AuthUserResponse;
import com.allan.price_watch.auth.dto.LoginRequest;
import com.allan.price_watch.auth.dto.RegisterRequest;

import jakarta.servlet.http.HttpServletResponse;
import jakarta.validation.Valid;

/** Auth HTTP endpoints: register, login, current user (/me), and logout. */
@RestController
@RequestMapping("/api/v1/auth")
public class AuthController {

  private final AuthService authService;
  private final AuthCookieService authCookieService;

  public AuthController(AuthService authService, AuthCookieService authCookieService) {
    this.authService = authService;
    this.authCookieService = authCookieService;
  }

  @PostMapping("/register")
  public ResponseEntity<AuthUserResponse> register(
      @Valid @RequestBody RegisterRequest request,
      HttpServletResponse response) {
    return okWithCookie(authService.register(request), response);
  }

  @PostMapping("/login")
  public ResponseEntity<AuthUserResponse> login(
      @Valid @RequestBody LoginRequest request,
      HttpServletResponse response) {
    return okWithCookie(authService.login(request), response);
  }

  @GetMapping("/me")
  public ResponseEntity<AuthUserResponse> me(@AuthenticationPrincipal UUID userId) {
    return ResponseEntity.ok()
        .cacheControl(CacheControl.noStore())
        .body(authService.getCurrentUser(userId));
  }

  @PostMapping("/logout")
  public ResponseEntity<Void> logout(HttpServletResponse response) {
    authCookieService.clearSessionCookie(response);
    return ResponseEntity.noContent()
        .cacheControl(CacheControl.noStore())
        .build();
  }

  private ResponseEntity<AuthUserResponse> okWithCookie(
      AuthenticatedSession session, HttpServletResponse response) {
    authCookieService.setSessionCookie(response, session.jwt());
    return ResponseEntity.ok()
        .cacheControl(CacheControl.noStore())
        .body(session.user());
  }
}
