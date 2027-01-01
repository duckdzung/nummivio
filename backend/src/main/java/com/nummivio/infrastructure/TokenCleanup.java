package com.nummivio.infrastructure;

import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

@Component
public class TokenCleanup {
  private final JdbcTemplate db;

  public TokenCleanup(JdbcTemplate db) {
    this.db = db;
  }

  @Scheduled(fixedDelayString = "PT6H", initialDelayString = "PT10M")
  public void purgeExpired() {
    db.update("delete from refresh_tokens where expires_at <= now()");
    db.update("delete from password_resets where expires_at <= now()");
    db.update("delete from pending_registrations where expires_at <= now()");
    db.update("""
        delete from oauth2_authorization
        where coalesce(greatest(access_token_expires_at, refresh_token_expires_at), authorization_code_expires_at,
                       created_at + interval '15 minutes') <= now()
        """);
  }
}
