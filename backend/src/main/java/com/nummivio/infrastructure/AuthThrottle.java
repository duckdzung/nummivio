package com.nummivio.infrastructure;

import java.time.Clock;
import java.time.Duration;
import java.util.LinkedHashMap;
import java.util.Map;

/**
 * Bounded, per-process fixed windows. For the single-replica self-hosted topology.
 *
 * <p>A full table drops its oldest key. Refusing new keys instead would let anyone who can invent
 * keys, such as random emails, lock every other user out.
 */
public final class AuthThrottle {
  private record Bucket(long start, int count) {}
  private final Map<String, Bucket> buckets = new LinkedHashMap<>();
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
    if (now - lastCleanup >= windowSeconds) {
      buckets.entrySet().removeIf(e -> now - e.getValue().start >= windowSeconds);
      lastCleanup = now;
    }
    Bucket old = buckets.get(key);
    if (old == null || now - old.start >= windowSeconds) {
      buckets.remove(key);
      if (buckets.size() >= maxKeys) buckets.remove(buckets.keySet().iterator().next());
      buckets.put(key, new Bucket(now, 1));
      return 0;
    }
    if (old.count >= limit) return Math.max(1, windowSeconds - (now - old.start));
    buckets.put(key, new Bucket(old.start, old.count + 1));
    return 0;
  }

  /** Gives back one use that should not have counted. */
  public synchronized void refund(String key) {
    buckets.computeIfPresent(key, (k, b) -> b.count <= 1 ? null : new Bucket(b.start, b.count - 1));
  }

  public synchronized void clear(String key) {
    buckets.remove(key);
  }
}
