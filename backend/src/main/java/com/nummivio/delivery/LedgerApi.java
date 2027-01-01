package com.nummivio.delivery;

import static com.nummivio.delivery.RequestValues.ownerId;

import com.nummivio.application.Ledger;
import com.nummivio.application.Ledger.Posting;
import com.nummivio.domain.Entry;
import java.security.Principal;
import java.time.LocalDate;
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
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/v1/transactions")
public class LedgerApi {
  private final Ledger ledger;

  public LedgerApi(Ledger ledger) {
    this.ledger = ledger;
  }

  @GetMapping
  List<Posting> list(
      Principal principal,
      @RequestParam(required = false) LocalDate from,
      @RequestParam(required = false) LocalDate to,
      @RequestParam(required = false) UUID walletId,
      @RequestParam(required = false) UUID categoryId,
      @RequestParam(required = false) String q,
      @RequestParam(required = false) String type,
      @RequestParam(required = false) UUID tagId) {
    var filters = new Ledger.Filters(from, to, walletId, categoryId, q, type, tagId);
    return ledger.list(ownerId(principal), filters);
  }

  @GetMapping("/{id}")
  Posting get(Principal principal, @PathVariable UUID id) {
    return ledger.get(ownerId(principal), id);
  }

  @PostMapping
  Posting create(Principal principal, @RequestBody Entry entry) {
    return ledger.create(ownerId(principal), entry);
  }

  @PatchMapping("/{id}")
  Posting update(Principal principal, @PathVariable UUID id, @RequestBody Entry entry) {
    return ledger.update(ownerId(principal), id, entry);
  }

  @PatchMapping("/{id}/position")
  List<Posting> move(Principal principal, @PathVariable UUID id, @RequestBody Ledger.Move move) {
    return ledger.move(ownerId(principal), id, move);
  }

  @DeleteMapping("/{id}")
  @ResponseStatus(HttpStatus.NO_CONTENT)
  void delete(Principal principal, @PathVariable UUID id) {
    ledger.delete(ownerId(principal), id);
  }
}
