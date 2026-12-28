package com.nummivio.delivery;

import com.nummivio.application.Accounts;
import com.nummivio.application.Registration;
import com.nummivio.infrastructure.AccountGuard;
import com.nummivio.infrastructure.PasswordWork;
import com.nummivio.infrastructure.RegistrationPolicy;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;
import jakarta.validation.constraints.*;
import java.security.Principal;
import java.util.Map;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/v1")
public class AccountApi {
  private final Accounts accounts;
  private final RegistrationPolicy registration;
  private final Registration signUp;
  private final AccountGuard guard;
  private final PasswordWork passwords;

  public AccountApi(Accounts a, RegistrationPolicy registration, Registration signUp, AccountGuard guard, PasswordWork passwords) {
    this.signUp = signUp;
    accounts = a;
    this.guard = guard;
    this.passwords = passwords;
    this.registration = registration;
  }

  record Register(
      @Email @NotBlank @Size(max = 254) String email,
      @NotBlank @Size(min = 8, max = 72) String password,
      @NotBlank @Size(max = 100) String displayName,
      @Size(max = 256) String inviteCode) {}

  record Verify(@NotNull UUID verificationId, @NotBlank @Size(max = 16) String code) {}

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
    if (!signUp.verifiesEmail())
      return passwords.run(() -> accounts.register(b.email, b.password, b.displayName));
    guard.signUp(b.email);
    UUID id = passwords.run(() -> signUp.start(b.email, b.password, b.displayName));
    return ResponseEntity.accepted().body(Map.of("verificationId", id));
  }

  @PostMapping("/auth/verify-email")
  Object verify(@Valid @RequestBody Verify b) {
    return signUp.confirm(b.verificationId, b.code);
  }

  @PostMapping("/auth/login")
  Object login(@Valid @RequestBody Login b, HttpServletRequest request) {
    return guard.login(b.email, request, () -> accounts.login(b.email, b.password));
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
