package com.nummivio.infrastructure;

import java.util.concurrent.Semaphore;
import java.util.concurrent.TimeUnit;
import java.util.function.Supplier;
import org.springframework.stereotype.Component;

/**
 * Caps concurrent password hashing. Each hash takes a CPU core and holds a database connection, so
 * a burst of sign-ins would otherwise stall every other request.
 */
@Component
public final class PasswordWork {
  public static final class Busy extends RuntimeException {
    Busy() {
      super("Password work is saturated", null, false, false);
    }
  }

  private final Semaphore slots;
  private final long waitMillis;

  public PasswordWork() {
    // Leaves most of the default ten connections to signed-in users.
    this(Math.clamp(Runtime.getRuntime().availableProcessors(), 2, 4), 3000);
  }

  PasswordWork(int slots, long waitMillis) {
    this.slots = new Semaphore(slots, true);
    this.waitMillis = waitMillis;
  }

  public <T> T run(Supplier<T> work) {
    try {
      if (!slots.tryAcquire(waitMillis, TimeUnit.MILLISECONDS)) throw new Busy();
    } catch (InterruptedException e) {
      Thread.currentThread().interrupt();
      throw new Busy();
    }
    try {
      return work.get();
    } finally {
      slots.release();
    }
  }
}
