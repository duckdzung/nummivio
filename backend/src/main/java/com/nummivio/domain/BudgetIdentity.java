package com.nummivio.domain;

/** Optional presentation metadata; legacy budgets never supplied either value. */
public record BudgetIdentity(String name, String icon) {
  public BudgetIdentity {
    name = normalize(name, 128);
    icon = normalize(icon, 64);
  }

  private static String normalize(String value, int max) {
    if (value == null) return null;
    String normalized = value.strip();
    if (normalized.isBlank()
        || normalized.length() > max
        || normalized.codePoints().anyMatch(Character::isISOControl))
      throw new IllegalArgumentException("Invalid budget name or icon");
    return normalized;
  }

  /** An explicitly supplied field must be text, never a null or coerced JSON value. */
  public static String supplied(Object raw) {
    if (!(raw instanceof String text))
      throw new IllegalArgumentException("Invalid budget name or icon");
    return text;
  }
}
