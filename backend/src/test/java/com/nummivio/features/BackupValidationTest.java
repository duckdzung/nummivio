package com.nummivio.features;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.Test;
import org.springframework.jdbc.core.JdbcTemplate;
import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;
import java.util.UUID;

class BackupValidationTest {
 private static final String EMPTY="""
 {"version":1,"wallets":[],"categories":[],"tags":[],"transactions":[],"transactionTags":[],"budgets":[],"goals":[],"contributions":[],"recurring":[]}
 """;
 @Test void rejectsUnsupportedVersionBeforeDatabaseAccess()throws Exception{
  var mapper=new ObjectMapper().findAndRegisterModules();var db=mock(JdbcTemplate.class);
  assertThrows(IllegalArgumentException.class,()->new Backups(db,mapper).restore(UUID.randomUUID(),mapper.readTree(EMPTY.replace("\"version\":1","\"version\":2"))));
  verifyNoInteractions(db);
 }
 @Test void rejectsMissingCollectionBeforeDatabaseAccess()throws Exception{
  var mapper=new ObjectMapper().findAndRegisterModules();var db=mock(JdbcTemplate.class);
  assertThrows(IllegalArgumentException.class,()->new Backups(db,mapper).restore(UUID.randomUUID(),mapper.readTree(EMPTY.replace(",\"recurring\":[]",""))));
  verifyNoInteractions(db);
 }
}
