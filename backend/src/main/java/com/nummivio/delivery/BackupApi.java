package com.nummivio.delivery;

import static com.nummivio.delivery.RequestValues.ownerId;

import com.fasterxml.jackson.databind.JsonNode;
import com.nummivio.application.backup.BackupSnapshot;
import com.nummivio.application.backup.Backups;
import java.security.Principal;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/v1/backup")
class BackupApi {
  private final Backups backups;
  private final BackupReader reader;

  BackupApi(Backups backups, BackupReader reader) {
    this.backups = backups;
    this.reader = reader;
  }

  @GetMapping
  BackupSnapshot download(Principal principal) {
    return backups.snapshot(ownerId(principal));
  }

  @PostMapping("/restore")
  @ResponseStatus(HttpStatus.NO_CONTENT)
  void restore(Principal principal, @RequestBody JsonNode snapshot) {
    backups.restore(ownerId(principal), reader.read(snapshot));
  }
}
