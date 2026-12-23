package com.allan.price_watch;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.cookie;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import org.junit.jupiter.api.MethodOrderer;
import org.junit.jupiter.api.Order;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.TestMethodOrder;
import org.junit.jupiter.api.condition.EnabledIf;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.context.annotation.Import;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;

import jakarta.servlet.http.Cookie;

/**
 * Full-stack integration test against Postgres Testcontainer exercising single-cookie JWT auth.
 */
@SpringBootTest
@AutoConfigureMockMvc
@Import(TestcontainersConfiguration.class)
@TestMethodOrder(MethodOrderer.OrderAnnotation.class)
@EnabledIf("com.allan.price_watch.PriceWatchApplicationTests#dockerAvailable")
class AuthFlowIntegrationTest {

  @Autowired MockMvc mockMvc;

  private static final String EMAIL = "integration-" + System.nanoTime() + "@test.com";
  private static final String PASSWORD = "Str0ngPass!";

  private static Cookie sessionCookie;

  @Test
  @Order(1)
  void registerCreatesUserAndSetsSessionCookie() throws Exception {
    MvcResult result = mockMvc.perform(post("/api/v1/auth/register")
            .contentType(MediaType.APPLICATION_JSON)
            .content("""
                {"email":"%s","password":"%s"}
                """.formatted(EMAIL, PASSWORD)))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.email").value(EMAIL))
        .andExpect(jsonPath("$.id").isNotEmpty())
        .andExpect(cookie().exists("pw_session"))
        .andExpect(cookie().httpOnly("pw_session", true))
        .andReturn();

    sessionCookie = result.getResponse().getCookie("pw_session");
  }

  @Test
  @Order(2)
  void duplicateRegisterReturnsConflict() throws Exception {
    mockMvc.perform(post("/api/v1/auth/register")
            .contentType(MediaType.APPLICATION_JSON)
            .content("""
                {"email":"%s","password":"%s"}
                """.formatted(EMAIL, PASSWORD)))
        .andExpect(status().isConflict());
  }

  @Test
  @Order(3)
  void loginSucceedsWithCorrectCredentials() throws Exception {
    MvcResult result = mockMvc.perform(post("/api/v1/auth/login")
            .contentType(MediaType.APPLICATION_JSON)
            .content("""
                {"email":"%s","password":"%s"}
                """.formatted(EMAIL, PASSWORD)))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.email").value(EMAIL))
        .andExpect(cookie().exists("pw_session"))
        .andReturn();

    sessionCookie = result.getResponse().getCookie("pw_session");
  }

  @Test
  @Order(4)
  void loginFailsWithWrongPassword() throws Exception {
    mockMvc.perform(post("/api/v1/auth/login")
            .contentType(MediaType.APPLICATION_JSON)
            .content("""
                {"email":"%s","password":"WrongPass1!"}
                """.formatted(EMAIL)))
        .andExpect(status().isUnauthorized());
  }

  @Test
  @Order(5)
  void meAndProtectedEndpointsWorkWithSessionCookie() throws Exception {
    mockMvc.perform(get("/api/v1/auth/me").cookie(sessionCookie))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.email").value(EMAIL));

    mockMvc.perform(get("/api/v1/tracked-items").cookie(sessionCookie))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.content").isArray());
  }

  @Test
  @Order(6)
  void protectedEndpointRejectsMissingSession() throws Exception {
    mockMvc.perform(get("/api/v1/tracked-items"))
        .andExpect(status().isUnauthorized());
  }

  @Test
  @Order(7)
  void dashboardSummaryReturnsForAuthenticatedUser() throws Exception {
    mockMvc.perform(get("/api/v1/dashboard/summary").cookie(sessionCookie))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.totalTrackedItems").value(0))
        .andExpect(jsonPath("$.recentPriceDrops").isArray());
  }

  @Test
  @Order(8)
  void logoutClearsSessionCookie() throws Exception {
    mockMvc.perform(post("/api/v1/auth/logout").cookie(sessionCookie))
        .andExpect(status().isNoContent())
        .andExpect(cookie().maxAge("pw_session", 0));
  }
}
