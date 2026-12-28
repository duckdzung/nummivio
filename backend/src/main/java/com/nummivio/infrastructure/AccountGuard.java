package com.nummivio.infrastructure;

import com.nummivio.infrastructure.RateLimits.Rule;
import jakarta.servlet.http.HttpServletRequest;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.util.HexFormat;
import java.util.Locale;
import java.util.function.Supplier;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Component;
import org.springframework.web.server.ResponseStatusException;

/** Limits by the account an anonymous caller names. Unknown emails count too, so limits reveal nothing. */
@Component
public final class AccountGuard {
  private final RateLimits limits;
  private final ClientAddress clients;
  private final PasswordWork passwords;

  public AccountGuard(RateLimits limits, ClientAddress clients, PasswordWork passwords) {
    this.limits = limits;
    this.clients = clients;
    this.passwords = passwords;
  }

  /** Counts before checking the password, so parallel guesses cannot slip past the limit. */
  public <T> T login(String email, HttpServletRequest request, Supplier<T> attempt) {
    String account = key(email), pair = account + "|" + clients.key(request);
    limits.require(Rule.LOGIN_BY_ACCOUNT_AND_ADDRESS, pair);
    limits.require(Rule.LOGIN_BY_ACCOUNT, account);
    T session;
    try {
      session = passwords.run(attempt);
    } catch (RuntimeException e) {
      boolean wrongPassword =
          e instanceof ResponseStatusException s && s.getStatusCode() == HttpStatus.UNAUTHORIZED;
      if (!wrongPassword) {
        limits.refund(Rule.LOGIN_BY_ACCOUNT_AND_ADDRESS, pair);
        limits.refund(Rule.LOGIN_BY_ACCOUNT, account);
      }
      throw e;
    }
    limits.clear(Rule.LOGIN_BY_ACCOUNT_AND_ADDRESS, pair);
    limits.refund(Rule.LOGIN_BY_ACCOUNT, account);
    return session;
  }

  public void recovery(String email) {
    limits.require(Rule.FORGOT_BY_ACCOUNT, key(email));
  }

  public void signUp(String email) {
    limits.require(Rule.SIGN_UP_BY_ACCOUNT, key(email));
  }

  private static String key(String email) {
    try {
      byte[] normalized = email.trim().toLowerCase(Locale.ROOT).getBytes(StandardCharsets.UTF_8);
      return HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256").digest(normalized));
    } catch (NoSuchAlgorithmException e) {
      throw new IllegalStateException(e);
    }
  }
}
