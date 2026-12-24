package com.nummivio.features;

import java.security.Principal;
import org.springframework.web.bind.annotation.*;
import org.springframework.http.HttpStatus;
import com.fasterxml.jackson.databind.JsonNode;

@RestController @RequestMapping("/api/v1/backup")
class BackupApi {
 private final Backups backups;
 BackupApi(Backups backups){this.backups=backups;}
 @GetMapping public Backups.Snapshot download(Principal p){return backups.snapshot(Planning.u(p));}
 @PostMapping("/restore") @ResponseStatus(HttpStatus.NO_CONTENT)
 public void restore(Principal p,@RequestBody JsonNode snapshot){backups.restore(Planning.u(p),snapshot);}
}
