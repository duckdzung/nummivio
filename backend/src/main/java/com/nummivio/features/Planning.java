package com.nummivio.features;
import java.time.*;import java.util.*;import java.security.Principal;
import org.springframework.jdbc.core.JdbcTemplate;import org.springframework.web.bind.annotation.*;import org.springframework.http.*;import org.springframework.web.server.ResponseStatusException;import org.springframework.transaction.annotation.Transactional;

@RestController @RequestMapping("/api/v1")
public class Planning {
 final PlanningOperations operations; Planning(PlanningOperations operations){this.operations=operations;}
 static UUID u(Principal p){return UUID.fromString(p.getName());}
 static ResponseStatusException missing(){return new ResponseStatusException(HttpStatus.NOT_FOUND,"Not found");}
 static void check(boolean b){if(!b)throw new ResponseStatusException(HttpStatus.BAD_REQUEST,"Invalid input");}
 static long money(Object v){try{long n=Long.parseLong(String.valueOf(v));check(n>0&&n<=9000000000000000L);return n;}catch(NumberFormatException e){throw new ResponseStatusException(HttpStatus.BAD_REQUEST,"Invalid amount");}}
 static LocalDate day(Object v){try{return LocalDate.parse(String.valueOf(v));}catch(Exception e){throw new ResponseStatusException(HttpStatus.BAD_REQUEST,"Invalid date");}}
 static UUID id(Object v){try{return UUID.fromString(String.valueOf(v));}catch(Exception e){throw new ResponseStatusException(HttpStatus.BAD_REQUEST,"Invalid identifier");}}
 static LocalDate month(String v){try{return YearMonth.parse(v).atDay(1);}catch(Exception e){throw new ResponseStatusException(HttpStatus.BAD_REQUEST,"Invalid month");}}
 static Map<String,Object> one(List<Map<String,Object>> l){return l.stream().findFirst().orElseThrow(Planning::missing);}
  @GetMapping("/budgets") public Object budgets(Principal p,@RequestParam String month){return operations.budgets(u(p),month);}
  @PostMapping("/budgets") public Object budget(Principal p,@RequestBody Map<String,Object> b){return operations.budget(u(p),b);}
  @PatchMapping("/budgets/{k}") public Object budget(Principal p,@PathVariable UUID k,@RequestBody Map<String,Object>b){return operations.budget(u(p),k,b);}
  @DeleteMapping("/budgets/{k}") @ResponseStatus(HttpStatus.NO_CONTENT) public void db(Principal p,@PathVariable UUID k){operations.db(u(p),k);}
  @GetMapping("/goals") public Object goals(Principal p){return operations.goals(u(p));}
  @PostMapping("/goals") public Object create(Principal p,@RequestBody Map<String,Object>b){return operations.create(u(p),b);}
  @PatchMapping("/goals/{k}") public Object update(Principal p,@PathVariable UUID k,@RequestBody Map<String,Object>b){return operations.update(u(p),k,b);}
  @DeleteMapping("/goals/{k}") @ResponseStatus(HttpStatus.NO_CONTENT) public void dg(Principal p,@PathVariable UUID k){operations.dg(u(p),k);}
  @GetMapping("/goals/{k}/contributions") public Object contributions(Principal p,@PathVariable UUID k){return operations.contributions(u(p),k);}
  @PostMapping("/goals/{k}/contributions") public Object add(Principal p,@PathVariable UUID k,@RequestBody Map<String,Object>b){return operations.add(u(p),k,b);}
  @DeleteMapping("/goals/{k}/contributions/{c}") @ResponseStatus(HttpStatus.NO_CONTENT) public void dc(Principal p,@PathVariable UUID k,@PathVariable UUID c){operations.dc(u(p),k,c);}
}
