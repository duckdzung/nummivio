package com.nummivio.infrastructure;

import java.time.Clock;
import java.time.Duration;
import java.util.EnumMap;
import java.util.Map;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

/** Every request limit in one place. Counters live in memory, so they suit one backend instance. */
@Component
public final class RateLimits {
  public enum Rule {
    // Mobile carriers put many people behind one address, so address limits stay loose and
    // guessing is stopped by the account limits.
    ANY_BY_ADDRESS(6000, Duration.ofMinutes(5)),
    LOGIN_BY_ADDRESS(30, Duration.ofMinutes(5)),
    REFRESH_BY_ADDRESS(300, Duration.ofMinutes(5)),
    REGISTER_BY_ADDRESS(30, Duration.ofHours(1)),
    FORGOT_BY_ADDRESS(10, Duration.ofHours(1)),
    RESET_BY_ADDRESS(10, Duration.ofMinutes(5)),
    VERIFY_BY_ADDRESS(30, Duration.ofMinutes(5)),
    /** Failed sign-ins only. */
    LOGIN_BY_ACCOUNT_AND_ADDRESS(8, Duration.ofMinutes(15)),
    LOGIN_BY_ACCOUNT(100, Duration.ofHours(1)),
    /** Each request replaces the previous code, so this also stops others from cancelling it. */
    FORGOT_BY_ACCOUNT(5, Duration.ofHours(1)),
    /** Caps both the emails one mailbox receives and the codes that can be guessed for it. */
    SIGN_UP_BY_ACCOUNT(5, Duration.ofHours(1)),
    READ_BY_USER(1500, Duration.ofMinutes(5)),
    WRITE_BY_USER(600, Duration.ofMinutes(5)),
    /** CSV import posts one entry per row. */
    ENTRY_BY_USER(5000, Duration.ofMinutes(5)),
    BACKUP_BY_USER(20, Duration.ofHours(1)),
    RESTORE_BY_USER(10, Duration.ofHours(1)),
    APP_DOWNLOAD_BY_USER(10, Duration.ofHours(1));

    final int limit;
    final Duration window;

    Rule(int limit, Duration window) {
      this.limit = limit;
      this.window = window;
    }
  }

  /** Carries the wait so the HTTP layer can send Retry-After. */
  public static final class Exceeded extends RuntimeException {
    public final long retryAfter;

    Exceeded(long retryAfter) {
      super("Too many requests", null, false, false);
      this.retryAfter = retryAfter;
    }
  }

  public static final String MESSAGE = "Quá nhiều yêu cầu. Vui lòng thử lại sau.";
  private static final int MAX_KEYS = 20_000;
  private static final Logger LOG = LoggerFactory.getLogger(RateLimits.class);
  private final Map<Rule, AuthThrottle> throttles = new EnumMap<>(Rule.class);
  private final AuthThrottle logged = new AuthThrottle(Clock.systemUTC(), Duration.ofMinutes(1), Rule.values().length);
  private final boolean enabled;

  public RateLimits(@Value("${app.auth-throttle.enabled:false}") boolean enabled) {
    this.enabled = enabled;
    for (Rule rule : Rule.values())
      throttles.put(rule, new AuthThrottle(Clock.systemUTC(), rule.window, MAX_KEYS));
  }

  /** Returns zero if allowed, otherwise seconds to retry. */
  public long use(Rule rule, String key) {
    if (!enabled) return 0;
    long retry = throttles.get(rule).use(key, rule.limit);
    // One line per rule and minute, without the address, account or path.
    if (retry > 0 && logged.use(rule.name(), 1) == 0) LOG.warn("Rate limit reached: {}", rule);
    return retry;
  }

  public void require(Rule rule, String key) {
    long retry = use(rule, key);
    if (retry > 0) throw new Exceeded(retry);
  }

  void refund(Rule rule, String key) {
    throttles.get(rule).refund(key);
  }

  void clear(Rule rule, String key) {
    throttles.get(rule).clear(key);
  }
}
