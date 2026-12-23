package com.allan.price_watch.config;

import java.util.List;

import org.springframework.boot.context.properties.ConfigurationProperties;
import org.springframework.boot.context.properties.EnableConfigurationProperties;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.web.cors.CorsConfiguration;
import org.springframework.web.cors.UrlBasedCorsConfigurationSource;
import org.springframework.web.filter.CorsFilter;

import com.allan.price_watch.auth.AuthCookieProperties;

/** Web configuration: properties and optional CORS for local Next.js dev server (:3000 -> :8080). */
@Configuration(proxyBeanMethods = false)
@EnableConfigurationProperties({
    WebConfig.CorsProperties.class,
    AuthCookieProperties.class
})
public class WebConfig {

  @Bean
  public CorsFilter corsFilter(CorsProperties props) {
    UrlBasedCorsConfigurationSource source = new UrlBasedCorsConfigurationSource();
    String raw = props.allowedOrigins() != null ? props.allowedOrigins() : "";
    List<String> origins = java.util.Arrays.stream(raw.split(","))
        .map(String::trim)
        .filter(s -> !s.isEmpty())
        .toList();
    if (!origins.isEmpty()) {
      CorsConfiguration config = new CorsConfiguration();
      config.setAllowedOrigins(origins);
      config.setAllowCredentials(true);
      config.setAllowedMethods(List.of("GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"));
      config.setAllowedHeaders(List.of("*"));
      config.setExposedHeaders(List.of("Retry-After"));
      source.registerCorsConfiguration("/api/**", config);
    }
    return new CorsFilter(source);
  }

  @ConfigurationProperties("app.cors")
  public record CorsProperties(String allowedOrigins) {
  }
}
