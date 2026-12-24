package com.nummivio.delivery;

import com.nummivio.application.Catalog;
import com.nummivio.application.Catalog.*;
import com.fasterxml.jackson.annotation.JsonSetter;
import java.security.Principal;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/v1")
public class CatalogApi {
  private final Catalog c;

  public CatalogApi(Catalog c) {
    this.c = c;
  }

  static UUID u(Principal p) {
    return UUID.fromString(p.getName());
  }

  @GetMapping("/wallets")
  Object wallets(Principal p) {
    return c.wallets(u(p));
  }

  @PostMapping("/wallets")
  Object wallet(Principal p, @RequestBody Wallet b) {
    return c.wallet(u(p), null, b);
  }

  @PatchMapping("/wallets/{id}")
  Object wallet(Principal p, @PathVariable UUID id, @RequestBody Wallet b) {
    return c.wallet(u(p), id, b);
  }

  @GetMapping("/categories")
  Object categories(Principal p) {
    return c.categories(u(p));
  }

  /** PATCH distinguishes an absent parentId (keep) from explicit null (move to root). */
  static class CategoryInput {
    public String name, type, icon;
    public Boolean archived;
    private UUID parentId;
    private boolean parentSpecified;
    @JsonSetter("parentId")
    public void setParentId(UUID value) { parentId = value; parentSpecified = true; }
    Category command() { return new Category(name, type, icon, parentId, archived, parentSpecified); }
  }

  @PostMapping("/categories")
  Object category(Principal p, @RequestBody CategoryInput b) {
    return c.category(u(p), null, b.command());
  }

  @PatchMapping("/categories/{id}")
  Object category(Principal p, @PathVariable UUID id, @RequestBody CategoryInput b) {
    return c.category(u(p), id, b.command());
  }

  @GetMapping("/tags")
  Object tags(Principal p) {
    return c.tags(u(p));
  }

  @PostMapping("/tags")
  Object tag(Principal p, @RequestBody Tag b) {
    return c.tag(u(p), b);
  }

  @DeleteMapping("/tags/{id}")
  @ResponseStatus(HttpStatus.NO_CONTENT)
  void delete(Principal p, @PathVariable UUID id) {
    c.deleteTag(u(p), id);
  }
}
