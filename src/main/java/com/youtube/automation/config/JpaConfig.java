package com.youtube.automation.config;

import org.springframework.context.annotation.Configuration;
import org.springframework.data.jpa.repository.config.EnableJpaAuditing;
import org.springframework.data.jpa.repository.config.EnableJpaRepositories;
import org.springframework.transaction.annotation.EnableTransactionManagement;

/**
 * Persistence layer configuration: enables JPA auditing (used by
 * {@link com.youtube.automation.entity.BaseEntity}), declarative transactions
 * and the JPA repositories.
 */
@Configuration
@EnableJpaAuditing
@EnableTransactionManagement
@EnableJpaRepositories(basePackages = "com.youtube.automation.repository")
public class JpaConfig {
}
