package com.nummivio.features;
import com.nummivio.application.Ledger;
import com.nummivio.domain.Entry;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.security.Principal;
import java.time.LocalDate;
import java.util.*;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.web.bind.annotation.*;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.http.HttpStatus;

@RestController @RequestMapping("/api/v1/recurring")
public class RecurringApi {
 private final RecurringOperations operations;
 RecurringApi(RecurringOperations operations){this.operations=operations;}
 @GetMapping public List<RecurringOperations.Rule> list(Principal p){return operations.list(Planning.u(p));}
 @PostMapping public RecurringOperations.Rule create(Principal p,@RequestBody Map<String,Object>b){return operations.create(Planning.u(p),b);}
 @PatchMapping("/{id}") public RecurringOperations.Rule update(Principal p,@PathVariable UUID id,@RequestBody Map<String,Object>b){return operations.update(Planning.u(p),id,b);}
 @DeleteMapping("/{id}") @ResponseStatus(HttpStatus.NO_CONTENT) public void delete(Principal p,@PathVariable UUID id){operations.delete(Planning.u(p),id);}
}
