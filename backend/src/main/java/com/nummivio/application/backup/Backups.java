package com.nummivio.application.backup;

import com.nummivio.application.port.BackupStore;
import java.util.UUID;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Isolation;
import org.springframework.transaction.annotation.Transactional;

@Service
public class Backups {
  private final BackupStore store;

  public Backups(BackupStore store) {
    this.store = store;
  }

  @Transactional(readOnly = true, isolation = Isolation.REPEATABLE_READ)
  public BackupSnapshot snapshot(UUID owner) {
    return store.snapshot(owner);
  }

  @Transactional(isolation = Isolation.SERIALIZABLE)
  public void restore(UUID owner, BackupSnapshot source) {
    var replacement = BackupRestore.prepare(source);
    store.replace(owner, replacement);
  }
}
