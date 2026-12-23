package com.allan.price_watch;

import org.springframework.boot.test.context.TestConfiguration;
import org.springframework.boot.testcontainers.service.connection.ServiceConnection;
import org.springframework.context.annotation.Bean;
import org.testcontainers.postgresql.PostgreSQLContainer;
import org.testcontainers.utility.DockerImageName;

/**
 * Shared Testcontainers for {@link PriceWatchApplicationTests} and
 * {@link TestPriceWatchApplication}. Only Postgres is needed now!
 */
@TestConfiguration(proxyBeanMethods = false)
public class TestcontainersConfiguration {

  @Bean
  @ServiceConnection
  PostgreSQLContainer postgresContainer() {
    // PG 18+ required: schema uses uuidv7() (not available on 16/17).
    return new PostgreSQLContainer(DockerImageName.parse("postgres:18-alpine"));
  }
}
