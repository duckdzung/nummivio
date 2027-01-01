package com.nummivio.delivery;

import com.nummivio.application.Accounts;
import com.nummivio.application.Registration;
import com.nummivio.infrastructure.AccountGuard;
import com.nummivio.infrastructure.PasswordWork;
import com.nummivio.infrastructure.RegistrationPolicy;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import java.security.Principal;
import java.util.Map;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/v1")
public class AccountApi {
  private final Accounts accounts;
  private final RegistrationPolicy registration;
  private final Registration signUp;
  private final AccountGuard guard;
  private final PasswordWork passwords;

  public AccountApi(
      Accounts accounts,
      RegistrationPolicy registration,
      Registration signUp,
      AccountGuard guard,
      PasswordWork passwords) {
    this.signUp = signUp;
    this.accounts = accounts;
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
  Object register(@Valid @RequestBody Register body) {
    registration.check(body.email, body.inviteCode);
    if (!signUp.verifiesEmail())
      return passwords.run(() -> accounts.register(body.email, body.password, body.displayName));
    guard.signUp(body.email);
    UUID id = passwords.run(() -> signUp.start(body.email, body.password, body.displayName));
    return ResponseEntity.accepted().body(Map.of("verificationId", id));
  }

  @PostMapping("/auth/verify-email")
  Object verify(@Valid @RequestBody Verify body) {
    return signUp.confirm(body.verificationId, body.code);
  }

  @PostMapping("/auth/login")
  Object login(@Valid @RequestBody Login body, HttpServletRequest request) {
    return guard.login(body.email, request, () -> accounts.login(body.email, body.password));
  }

  @PostMapping("/auth/refresh")
  Object refresh(@Valid @RequestBody Refresh body) {
    return accounts.refresh(body.refreshToken);
  }

  @PostMapping("/auth/logout")
  @ResponseStatus(HttpStatus.NO_CONTENT)
  void logout(@Valid @RequestBody Refresh body) {
    accounts.logout(body.refreshToken);
  }

  @GetMapping("/me")
  Object me(Principal principal) {
    return accounts.me(RequestValues.ownerId(principal));
  }

  @PatchMapping("/me")
  Object patch(Principal principal, @Valid @RequestBody Change body) {
    return accounts.change(
        RequestValues.ownerId(principal), body.displayName, body.locale, body.timezone);
  }

  @DeleteMapping("/me")
  @ResponseStatus(HttpStatus.NO_CONTENT)
  void delete(Principal principal) {
    accounts.delete(RequestValues.ownerId(principal));
  }
}
