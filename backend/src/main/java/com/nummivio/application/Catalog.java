package com.nummivio.application;

import java.util.*;

public interface Catalog {
  public record Wallet(
      String name, String type, Long openingBalance, String icon, Boolean archived) {}

  public record Category(String name, String type, String icon, UUID parentId, Boolean archived, boolean parentSpecified) {}

  public record Tag(String name) {}

  Object wallets(UUID user);

  Object wallet(UUID user, UUID id, Wallet wallet);

  Object categories(UUID user);

  Object category(UUID user, UUID id, Category category);

  Object tags(UUID user);

  Object tag(UUID user, Tag tag);

  void deleteTag(UUID user, UUID id);
}
