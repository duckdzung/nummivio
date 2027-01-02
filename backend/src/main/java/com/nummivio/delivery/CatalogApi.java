package com.nummivio.delivery;

import static com.nummivio.delivery.RequestValues.ownerId;

import com.fasterxml.jackson.annotation.JsonSetter;
import com.nummivio.application.Catalog;
import com.nummivio.application.Catalog.Category;
import com.nummivio.application.Catalog.CategoryView;
import com.nummivio.application.Catalog.Tag;
import com.nummivio.application.Catalog.TagView;
import com.nummivio.application.Catalog.Wallet;
import com.nummivio.application.Catalog.WalletView;
import com.nummivio.application.Savings;
import java.security.Principal;
import java.util.List;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/v1")
public class CatalogApi {
  private final Catalog catalog;
  private final Savings savings;

  public CatalogApi(Catalog catalog, Savings savings) {
    this.catalog = catalog;
    this.savings = savings;
  }

  @PostMapping("/savings")
  WalletView open(Principal principal, @RequestBody Savings.Open body) {
    return savings.open(ownerId(principal), body);
  }

  @PostMapping("/savings/{id}/close")
  WalletView close(Principal principal, @PathVariable UUID id, @RequestBody Savings.Close body) {
    return savings.close(ownerId(principal), id, body);
  }

  @GetMapping("/wallets")
  List<WalletView> wallets(Principal principal) {
    return catalog.wallets(ownerId(principal));
  }

  @PostMapping("/wallets")
  WalletView createWallet(Principal principal, @RequestBody Wallet body) {
    return catalog.saveWallet(ownerId(principal), null, body);
  }

  @PatchMapping("/wallets/{id}")
  WalletView updateWallet(Principal principal, @PathVariable UUID id, @RequestBody Wallet body) {
    return catalog.saveWallet(ownerId(principal), id, body);
  }

  @GetMapping("/categories")
  List<CategoryView> categories(Principal principal) {
    return catalog.categories(ownerId(principal));
  }

  /** PATCH distinguishes an absent parentId (keep) from explicit null (move to root). */
  static class CategoryInput {
    public String name, type, icon;
    public Boolean archived;
    private UUID parentId;
    private boolean parentSpecified;

    @JsonSetter("parentId")
    public void setParentId(UUID value) {
      parentId = value;
      parentSpecified = true;
    }

    Category command() {
      return new Category(name, type, icon, parentId, archived, parentSpecified);
    }
  }

  @PostMapping("/categories")
  CategoryView createCategory(Principal principal, @RequestBody CategoryInput body) {
    return catalog.saveCategory(ownerId(principal), null, body.command());
  }

  @PatchMapping("/categories/{id}")
  CategoryView updateCategory(
      Principal principal, @PathVariable UUID id, @RequestBody CategoryInput body) {
    return catalog.saveCategory(ownerId(principal), id, body.command());
  }

  @GetMapping("/tags")
  List<TagView> tags(Principal principal) {
    return catalog.tags(ownerId(principal));
  }

  @PostMapping("/tags")
  TagView createTag(Principal principal, @RequestBody Tag body) {
    return catalog.saveTag(ownerId(principal), body);
  }

  @DeleteMapping("/tags/{id}")
  @ResponseStatus(HttpStatus.NO_CONTENT)
  void deleteTag(Principal principal, @PathVariable UUID id) {
    catalog.deleteTag(ownerId(principal), id);
  }
}
