package com.nummivio.delivery;

import com.nummivio.application.Catalog;
import com.nummivio.application.Catalog.*;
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

  @PostMapping("/categories")
  Object category(Principal p, @RequestBody Category b) {
    return c.category(u(p), null, b);
  }

  @PatchMapping("/categories/{id}")
  Object category(Principal p, @PathVariable UUID id, @RequestBody Category b) {
    return c.category(u(p), id, b);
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
