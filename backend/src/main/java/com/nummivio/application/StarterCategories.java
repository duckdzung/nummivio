package com.nummivio.application;

import java.util.List;

/** Editable Vietnamese catalog metadata for newly registered accounts only. Never seed a ledger. */
public final class StarterCategories {
  private StarterCategories() {}

  public record Item(String name, String icon, List<Item> children) {
    Item(String name, String icon, Item... children) {
      this(name, icon, List.of(children));
    }
  }

  public static final List<Item> EXPENSE =
      List.of(
          new Item(
              "Ăn uống",
              "food",
              new Item("Ăn ngoài", "food"),
              new Item("Cà phê", "coffee"),
              new Item("Đi chợ", "market")),
          new Item(
              "Di chuyển",
              "transport",
              new Item("Gửi xe", "transport"),
              new Item("Xăng xe", "motorbike")),
          new Item(
              "Hóa đơn",
              "utilities",
              new Item("Điện nước", "utilities"),
              new Item("Internet", "utilities")),
          new Item("Mua sắm", "shopping"),
          new Item("Giải trí", "entertainment"),
          new Item("Chi khác", "other"));
  public static final List<Item> INCOME =
      List.of(
          new Item("Công việc", "work", new Item("Lương", "salary"), new Item("Thưởng", "gift")),
          new Item("Thu nhập khác", "income"));
}
