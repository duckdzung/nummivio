package com.nummivio.application;

import java.util.Map;
import java.util.UUID;

/** Sign-up that proves control of the email address before an account exists. */
public interface Registration {
  /** False when sign-ups create the account at once. */
  boolean verifiesEmail();

  /**
   * Emails a code and returns the ID it belongs to. The answer is the same for a registered email.
   */
  UUID start(String email, String password, String name);

  Map<String, Object> confirm(UUID id, String code);
}
