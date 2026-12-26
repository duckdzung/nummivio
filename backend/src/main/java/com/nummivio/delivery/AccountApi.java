package com.nummivio.delivery;

import com.nummivio.application.Accounts;
import com.nummivio.infrastructure.RegistrationPolicy;
import jakarta.validation.Valid;
import jakarta.validation.constraints.*;
import java.security.Principal;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/v1")
public class AccountApi {
  private final Accounts accounts;
  private final RegistrationPolicy registration;

  public AccountApi(Accounts a, RegistrationPolicy registration) {
    accounts = a;
    this.registration = registration;
  }

  record Register(
      @Email @NotBlank @Size(max = 254) String email,
      @NotBlank @Size(min = 8, max = 72) String password,
      @NotBlank @Size(max = 100) String displayName,
      @Size(max = 256) String inviteCode) {}

  record Login(
      @Email @NotBlank @Size(max = 254) String email, @NotBlank @Size(max = 72) String password) {}

  record Refresh(@NotBlank @Size(max = 128) String refreshToken) {}

  record Change(
      @Size(max = 100) String displayName,
      @Size(max = 35) String locale,
      @Size(max = 80) String timezone) {}

  @PostMapping("/auth/register")
  Object register(@Valid @RequestBody Register b) {
    registration.check(b.email, b.inviteCode);
    return accounts.register(b.email, b.password, b.displayName);
  }

  @PostMapping("/auth/login")
  Object login(@Valid @RequestBody Login b) {
    return accounts.login(b.email, b.password);
  }

  @PostMapping("/auth/refresh")
  Object refresh(@Valid @RequestBody Refresh b) {
    return accounts.refresh(b.refreshToken);
  }

  @PostMapping("/auth/logout")
  @ResponseStatus(HttpStatus.NO_CONTENT)
  void logout(@Valid @RequestBody Refresh b) {
    accounts.logout(b.refreshToken);
  }

  @GetMapping("/me")
  Object me(Principal p) {
    return accounts.me(UUID.fromString(p.getName()));
  }

  @PatchMapping("/me")
  Object patch(Principal p, @Valid @RequestBody Change b) {
    return accounts.change(UUID.fromString(p.getName()), b.displayName, b.locale, b.timezone);
  }

  @DeleteMapping("/me")
  @ResponseStatus(HttpStatus.NO_CONTENT)
  void delete(Principal p) {
    accounts.delete(UUID.fromString(p.getName()));
  }
}
