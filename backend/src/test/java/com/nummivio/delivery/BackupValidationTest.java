package com.nummivio.delivery;

import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verifyNoInteractions;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.node.ObjectNode;
import com.nummivio.application.backup.Backups;
import com.nummivio.application.port.BackupStore;
import java.util.UUID;
import org.junit.jupiter.api.Test;

class BackupValidationTest {
  private static final String EMPTY =
      """
{"version":1,"wallets":[],"categories":[],"tags":[],"transactions":[],"transactionTags":[],"budgets":[],"goals":[],"contributions":[],"recurring":[]}
""";

  private final ObjectMapper mapper = new ObjectMapper().findAndRegisterModules();
  private final BackupStore store = mock(BackupStore.class);
  private final BackupApi api = new BackupApi(new Backups(store), new BackupReader(mapper));

  @Test
  void rejectsUnsupportedVersionBeforeDatabaseAccess() throws Exception {
    var snapshot = (ObjectNode) mapper.readTree(EMPTY);
    snapshot.put("version", 2);
    assertRejected(snapshot);
  }

  @Test
  void rejectsMissingCollectionBeforeDatabaseAccess() throws Exception {
    var snapshot = (ObjectNode) mapper.readTree(EMPTY);
    snapshot.remove("recurring");
    assertRejected(snapshot);
  }

  @Test
  void rejectsDanglingContributionBeforeReplacingAnyData() throws Exception {
    var snapshot = (ObjectNode) mapper.readTree(EMPTY);
    snapshot
        .putArray("contributions")
        .addObject()
        .put("id", UUID.randomUUID().toString())
        .put("goalId", UUID.randomUUID().toString())
        .put("amount", 1000)
        .put("date", "2026-05-01");
    assertRejected(snapshot);
  }

  private void assertRejected(ObjectNode snapshot) {
    var owner = UUID.randomUUID();
    assertThrows(IllegalArgumentException.class, () -> api.restore(owner::toString, snapshot));
    verifyNoInteractions(store);
  }
}
