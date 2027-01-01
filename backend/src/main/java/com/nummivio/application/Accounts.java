package com.nummivio.application;

import java.util.Map;
import java.util.UUID;

/** Inbound account use cases; the adapter owns token rotation and persistence. */
public interface Accounts {
  Map<String, Object> me(UUID id);

  Map<String, Object> register(String email, String password, String name);

  /** Creates an account whose password is already hashed, and signs it in. */
  Map<String, Object> open(String email, String passwordHash, String name);

  Map<String, Object> login(String email, String password);

  Map<String, Object> refresh(String token);

  void logout(String token);

  Map<String, Object> change(UUID id, String name, String locale, String timezone);

  void delete(UUID id);
}
