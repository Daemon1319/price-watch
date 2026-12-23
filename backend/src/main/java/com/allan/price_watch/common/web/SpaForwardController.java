package com.allan.price_watch.common.web;

import org.springframework.http.ResponseEntity;
import org.springframework.stereotype.Controller;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.ResponseBody;

/**
 * Health check (/up) and static Next.js route forwarding when serving the exported frontend
 * from the same Spring Boot container.
 */
@Controller
public class SpaForwardController {

  @GetMapping("/up")
  @ResponseBody
  public ResponseEntity<String> up() {
    return ResponseEntity.ok("OK");
  }

  @GetMapping("/login")
  public String login() {
    return "forward:/login.html";
  }

  @GetMapping("/register")
  public String register() {
    return "forward:/register.html";
  }

  @GetMapping("/items")
  public String items() {
    return "forward:/items.html";
  }

  @GetMapping("/items/detail")
  public String itemDetail() {
    return "forward:/items/detail.html";
  }

  @GetMapping("/items/{id:[0-9a-fA-F\\-]{36}}")
  public String legacyItemRedirect(@PathVariable String id) {
    return "redirect:/items/detail?id=" + id;
  }
}
