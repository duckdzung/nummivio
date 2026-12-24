package com.nummivio.delivery;

import com.nummivio.application.Ledger;
import com.nummivio.domain.Entry;
import java.security.Principal;
import java.time.LocalDate;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/v1/transactions")
public class LedgerApi {
  private final Ledger ledger;

  public LedgerApi(Ledger l) {
    ledger = l;
  }

  @GetMapping
  Object list(
      Principal p,
      @RequestParam(required = false) LocalDate from,
      @RequestParam(required = false) LocalDate to,
      @RequestParam(required = false) UUID walletId,
      @RequestParam(required = false) UUID categoryId,
      @RequestParam(required = false) String q,
      @RequestParam(required = false) String type,
      @RequestParam(required = false) UUID tagId) {
    return ledger.list(
        UUID.fromString(p.getName()), from, to, walletId, categoryId, q, type, tagId);
  }

  @GetMapping("/{id}")
  Object get(Principal p, @PathVariable UUID id) {
    return ledger.get(UUID.fromString(p.getName()), id);
  }

  @PostMapping
  Object create(Principal p, @RequestBody Entry e) {
    return ledger.save(UUID.fromString(p.getName()), null, e);
  }

  @PatchMapping("/{id}")
  Object change(Principal p, @PathVariable UUID id, @RequestBody Entry e) {
    return ledger.save(UUID.fromString(p.getName()), id, e);
  }

  @DeleteMapping("/{id}")
  @ResponseStatus(HttpStatus.NO_CONTENT)
  void delete(Principal p, @PathVariable UUID id) {
    ledger.delete(UUID.fromString(p.getName()), id);
  }
}
