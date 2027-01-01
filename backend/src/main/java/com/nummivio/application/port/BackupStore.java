package com.nummivio.application.port;

import com.nummivio.application.backup.BackupSnapshot;
import java.util.UUID;

public interface BackupStore {
  BackupSnapshot snapshot(UUID owner);

  void replace(UUID owner, BackupSnapshot snapshot);
}
