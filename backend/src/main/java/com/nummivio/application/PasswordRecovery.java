package com.nummivio.application;

public interface PasswordRecovery {
  void request(String email);

  void reset(String code, String password);
}
