package com.nummivio.features;

import java.time.LocalDate;
import java.security.Principal;
import java.util.*;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.web.bind.annotation.*;

@RestController @RequestMapping("/api/v1/reports")
public class Reports {
 private final ReportOperations reports;
 Reports(ReportOperations reports){this.reports=reports;}
 @GetMapping("/summary") public Map<String,Object> summary(Principal p,@RequestParam LocalDate from,@RequestParam LocalDate to){return reports.summary(Planning.u(p),from,to);}
}
