package com.nummivio.delivery;

import com.nummivio.application.PasswordRecovery;
import jakarta.validation.Valid;
import jakarta.validation.constraints.*;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/v1/auth")
public class RecoveryApi {
  final PasswordRecovery recovery;

  public RecoveryApi(PasswordRecovery recovery) {
    this.recovery = recovery;
  }

  record Forgot(@NotBlank @Email @Size(max = 254) String email) {}

  record Reset(
      @NotBlank @Size(max = 128) String token,
      @NotBlank @Size(min = 8, max = 72) String newPassword) {}

  @PostMapping("/forgot-password")
  @ResponseStatus(HttpStatus.ACCEPTED)
  void request(@RequestBody @Valid Forgot b) {
    recovery.request(b.email);
  }

  @PostMapping("/reset-password")
  @ResponseStatus(HttpStatus.NO_CONTENT)
  void reset(@RequestBody @Valid Reset b) {
    recovery.reset(b.token, b.newPassword);
  }
}
