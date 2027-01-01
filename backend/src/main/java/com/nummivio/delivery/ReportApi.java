package com.nummivio.delivery;

import static com.nummivio.delivery.RequestValues.ownerId;

import com.nummivio.application.Reports;
import java.security.Principal;
import java.time.LocalDate;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/v1/reports")
class ReportApi {
  private final Reports reports;

  ReportApi(Reports reports) {
    this.reports = reports;
  }

  @GetMapping("/summary")
  Reports.Summary summary(
      Principal principal, @RequestParam LocalDate from, @RequestParam LocalDate to) {
    return reports.summary(ownerId(principal), from, to);
  }
}
