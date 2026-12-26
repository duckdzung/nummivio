package com.nummivio.infrastructure;

import java.time.Clock;
import java.time.Duration;
import java.util.HashMap;
import java.util.Map;

/** Bounded, per-process fixed windows. For the single-replica self-hosted topology. */
public final class AuthThrottle {
  private record Bucket(long start, int count) {}
  private final Map<String, Bucket> buckets = new HashMap<>();
  private final Clock clock;
  private final long windowSeconds;
  private final int maxKeys;
  private long lastCleanup;

  public AuthThrottle(Clock clock, Duration window, int maxKeys) {
    if (window.toSeconds() <= 0 || maxKeys <= 0) throw new IllegalArgumentException();
    this.clock = clock;
    this.windowSeconds = window.toSeconds();
    this.maxKeys = maxKeys;
    this.lastCleanup = clock.instant().getEpochSecond();
  }

  /** Returns zero if allowed, otherwise seconds to retry. */
  public synchronized long use(String key, int limit) {
    long now = clock.instant().getEpochSecond();
    if (now - lastCleanup >= windowSeconds || buckets.size() >= maxKeys) {
      buckets.entrySet().removeIf(e -> now - e.getValue().start >= windowSeconds);
      lastCleanup = now;
    }
    Bucket old = buckets.get(key);
    if (old == null || now - old.start >= windowSeconds) {
      if (old == null && buckets.size() >= maxKeys) return windowSeconds;
      buckets.put(key, new Bucket(now, 1));
      return 0;
    }
    if (old.count >= limit) return Math.max(1, windowSeconds - (now - old.start));
    buckets.put(key, new Bucket(old.start, old.count + 1));
    return 0;
  }
}
