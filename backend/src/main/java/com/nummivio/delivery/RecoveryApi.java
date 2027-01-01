package com.nummivio.delivery;

import com.nummivio.application.PasswordRecovery;
import com.nummivio.infrastructure.AccountGuard;
import com.nummivio.infrastructure.PasswordWork;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/v1/auth")
public class RecoveryApi {
  final PasswordRecovery recovery;
  final AccountGuard guard;
  final PasswordWork passwords;

  public RecoveryApi(PasswordRecovery recovery, AccountGuard guard, PasswordWork passwords) {
    this.recovery = recovery;
    this.guard = guard;
    this.passwords = passwords;
  }

  record Forgot(@NotBlank @Email @Size(max = 254) String email) {}

  record Reset(
      @NotBlank @Size(max = 128) String token,
      @NotBlank @Size(min = 8, max = 72) String newPassword) {}

  @PostMapping("/forgot-password")
  @ResponseStatus(HttpStatus.ACCEPTED)
  void request(@RequestBody @Valid Forgot body) {
    guard.recovery(body.email);
    recovery.request(body.email);
  }

  @PostMapping("/reset-password")
  @ResponseStatus(HttpStatus.NO_CONTENT)
  void reset(@RequestBody @Valid Reset body) {
    passwords.run(
        () -> {
          recovery.reset(body.token, body.newPassword);
          return null;
        });
  }
}
