package com.allan.price_watch.security;

import java.io.IOException;
import java.util.UUID;

import org.jspecify.annotations.NonNull;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.authority.AuthorityUtils;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.stereotype.Component;
import org.springframework.web.filter.OncePerRequestFilter;

import com.allan.price_watch.auth.AuthCookieService;

import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;

/** Populates SecurityContext from the HttpOnly session cookie (or Bearer header fallback). */
@Component
public class JwtAuthenticationFilter extends OncePerRequestFilter {

  private static final String BEARER_PREFIX = "Bearer ";

  private final JwtService jwtService;
  private final AuthCookieService authCookieService;

  public JwtAuthenticationFilter(JwtService jwtService, AuthCookieService authCookieService) {
    this.jwtService = jwtService;
    this.authCookieService = authCookieService;
  }

  @Override
  protected void doFilterInternal(
      @NonNull HttpServletRequest request,
      @NonNull HttpServletResponse response,
      @NonNull FilterChain filterChain) throws ServletException, IOException {

    String token = authCookieService.readSessionCookie(request);
    if (token == null) {
      String authHeader = request.getHeader("Authorization");
      if (authHeader != null && authHeader.startsWith(BEARER_PREFIX)) {
        token = authHeader.substring(BEARER_PREFIX.length());
      }
    }

    if (token != null && jwtService.isTokenValid(token)) {
      UUID userId = jwtService.extractUserId(token);
      Authentication authentication = new UsernamePasswordAuthenticationToken(
          userId, null, AuthorityUtils.NO_AUTHORITIES);
      SecurityContextHolder.getContext().setAuthentication(authentication);
    }

    filterChain.doFilter(request, response);
  }
}
