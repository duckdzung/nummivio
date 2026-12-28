package com.nummivio.infrastructure;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.util.Arrays;
import java.util.Locale;
import java.util.Set;
import java.util.stream.Collectors;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Component;
import org.springframework.web.server.ResponseStatusException;

/** Deployment-controlled registration; never embed the invitation in the mobile bundle. */
@Component
public final class RegistrationPolicy {
  private final String mode;
  private final byte[] invite;
  private final Set<String> emails;

  public RegistrationPolicy(
      @Value("${app.registration.mode:open}") String mode,
      @Value("${app.registration.invite-code:}") String invite,
      @Value("${app.registration.allowed-emails:}") String emails) {
    this.mode = mode.trim().toLowerCase(Locale.ROOT);
    if (!Set.of("open", "invite", "closed").contains(this.mode))
      throw new IllegalStateException("Invalid registration mode");
    this.invite = invite.getBytes(StandardCharsets.UTF_8);
    if (this.mode.equals("invite") && this.invite.length < 24)
      throw new IllegalStateException("Invitation code must be at least 24 bytes");
    this.emails = Arrays.stream(emails.split(","))
        .map(x -> x.trim().toLowerCase(Locale.ROOT)).filter(x -> !x.isEmpty()).collect(Collectors.toUnmodifiableSet());
  }

  boolean open() {
    return mode.equals("open");
  }

  public void check(String email, String supplied) {
    boolean allowed = !mode.equals("closed")
        && (emails.isEmpty() || emails.contains(email.trim().toLowerCase(Locale.ROOT)))
        && (!mode.equals("invite") || MessageDigest.isEqual(invite,
            (supplied == null ? "" : supplied).getBytes(StandardCharsets.UTF_8)));
    if (!allowed) throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Đăng ký chưa được cấp phép hoặc mã mời không hợp lệ.");
  }
}
