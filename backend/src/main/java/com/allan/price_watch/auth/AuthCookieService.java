package com.allan.price_watch.auth;

import java.time.Duration;

import org.springframework.http.HttpHeaders;
import org.springframework.http.ResponseCookie;
import org.springframework.stereotype.Service;

import jakarta.servlet.http.Cookie;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;

/** Manages the HttpOnly JWT session cookie. */
@Service
public class AuthCookieService {

  private final AuthCookieProperties props;

  public AuthCookieService(AuthCookieProperties props) {
    this.props = props;
  }

  public String cookieName() {
    return props.name();
  }

  public void setSessionCookie(HttpServletResponse response, String jwt) {
    response.addHeader(
        HttpHeaders.SET_COOKIE,
        buildCookie(jwt, Duration.ofDays(props.maxAgeDays())).toString());
  }

  public void clearSessionCookie(HttpServletResponse response) {
    response.addHeader(HttpHeaders.SET_COOKIE, buildCookie("", Duration.ZERO).toString());
  }

  public String readSessionCookie(HttpServletRequest request) {
    Cookie[] cookies = request.getCookies();
    if (cookies == null) {
      return null;
    }
    for (Cookie cookie : cookies) {
      if (props.name().equals(cookie.getName())) {
        String value = cookie.getValue();
        return (value == null || value.isBlank()) ? null : value;
      }
    }
    return null;
  }

  private ResponseCookie buildCookie(String value, Duration maxAge) {
    return ResponseCookie.from(props.name(), value)
        .httpOnly(true)
        .secure(props.secure())
        .path(props.path())
        .maxAge(maxAge)
        .sameSite(props.sameSite())
        .build();
  }
}
