package com.nummivio;

import io.zonky.test.db.postgres.embedded.EmbeddedPostgres;
import java.io.IOException;
import java.time.LocalDate;
import java.time.YearMonth;
import java.util.*;
import org.junit.jupiter.api.*;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.web.client.TestRestTemplate;
import org.springframework.http.*;
import org.springframework.test.context.*;
import static org.assertj.core.api.Assertions.*;

/** End-to-end REST checks against actual migrations and embedded PostgreSQL. */
@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT)
class FeatureIntegrationTest {
    static EmbeddedPostgres pg;
    @DynamicPropertySource static void config(DynamicPropertyRegistry r) throws IOException {
        pg = EmbeddedPostgres.builder().setServerConfig("unix_socket_directories", "").start();
        r.add("spring.datasource.url", () -> pg.getJdbcUrl("postgres", "postgres"));
        r.add("spring.datasource.username", () -> "postgres");
        r.add("spring.datasource.password", () -> "");
        r.add("app.jwt-secret", () -> "test-only-not-a-real-secret-987654321");
        r.add("management.otlp.metrics.export.enabled", () -> false);
        r.add("management.tracing.enabled", () -> false);
    }
    @AfterAll static void stop() throws IOException { if (pg != null) pg.close(); }
    @Autowired TestRestTemplate http;

    private <T> ResponseEntity<T> exchange(String token, HttpMethod method, String route, Object data, Class<T> type) {
        var headers = new HttpHeaders();
        if (token != null) headers.setBearerAuth(token);
        return http.exchange("/api/v1/" + route, method, new HttpEntity<>(data,headers), type);
    }
    private Map<?, ?> post(String token, String route, Object body) {
        var result = exchange(token, HttpMethod.POST, route, body, Map.class);
        assertThat(result.getStatusCode().is2xxSuccessful()).as(result.toString()).isTrue();
        return result.getBody();
    }
    private String account() {
        return post(null,"auth/register", Map.of("email",UUID.randomUUID()+"@example.com", "password","test-only-password", "displayName","Test user")).get("accessToken").toString();
    }
    private String wallet(String token,String name,int start) {
        return post(token,"wallets",Map.of("name",name,"type","CASH","openingBalance",start,"icon","💵")).get("id").toString();
    }
    private String category(String token,String name,String type) {
        return post(token,"categories",Map.of("name",name,"type",type,"icon","🍜")).get("id").toString();
    }
    private Map<?,?> summary(String token,String from,String to) {
        var response=exchange(token,HttpMethod.GET,"reports/summary?from="+from+"&to="+to,null,Map.class);
        assertThat(response.getStatusCode().is2xxSuccessful()).as(response.toString()).isTrue();
        return response.getBody();
    }
    private long number(Map<?,?> m,String key) { return ((Number)m.get(key)).longValue(); }

    @Test void budgetsAndReportsExcludeInternalTransfersAndAdjustments() {
        String token=account(), other=account();
        String a=wallet(token,"Cash",10000), b=wallet(token,"Bank",20000), c=category(token,"Coffee","EXPENSE");
        LocalDate now=LocalDate.now(); String date=now.toString(), month=YearMonth.from(now).toString();
        post(token,"budgets",Map.of("categoryId",c,"month",month,"limit",1000));
        post(token,"transactions",Map.of("type","EXPENSE","amount",200,"walletId",a,"categoryId",c,"date",date));
        post(token,"transactions",Map.of("type","TRANSFER","amount",300,"walletId",b,"toWalletId",a,"date",date));
        post(token,"transactions",Map.of("type","ADJUSTMENT","amount",100,"walletId",a,"date",date));
        var list=exchange(token,HttpMethod.GET,"budgets?month="+month,null,List.class).getBody();
        assertThat(list).hasSize(1);
        var budget=(Map<?,?>) list.get(0); assertThat(number(budget,"spent")).isEqualTo(200); assertThat(number(budget,"remaining")).isEqualTo(800);
        var report=summary(token,date,date); assertThat(number(report,"expense")).isEqualTo(200); assertThat(number(report,"income")).isZero(); assertThat(number(report,"balance")).isEqualTo(29900);
        assertThat(exchange(other,HttpMethod.GET,"budgets?month="+month,null,List.class).getBody()).isEmpty();
        assertThat(exchange(other,HttpMethod.PATCH,"budgets/"+budget.get("id"),Map.of("limit",900),Map.class).getStatusCode()).isEqualTo(HttpStatus.NOT_FOUND);
    }
    @Test void savingsContributionsDoNotAlterLedgerAndAreOwnerScoped() {
        String token=account(), other=account(); wallet(token,"Cash",10000); String date=LocalDate.now().toString();
        var goal=post(token,"goals",Map.of("name","Trip","icon","✈️","targetAmount",5000,"targetDate",LocalDate.now().plusMonths(3).toString()));
        String id=goal.get("id").toString();
        var updated=post(token,"goals/"+id+"/contributions",Map.of("amount",1000,"date",date));
        assertThat(number(updated,"savedAmount")).isEqualTo(1000);
        assertThat(number(summary(token,date,date),"balance")).isEqualTo(10000);
        assertThat(exchange(other,HttpMethod.GET,"goals/"+id+"/contributions",null,Map.class).getStatusCode()).isEqualTo(HttpStatus.NOT_FOUND);
    }

    @Autowired org.springframework.context.ApplicationContext context;
    @Test void recurringSchedulerMaterializesOccurrenceOnce() {
        String token=account();
        String a=wallet(token,"Cash",10000), c=category(token,"Coffee","EXPENSE");
        String date=LocalDate.now(java.time.ZoneId.of("Asia/Ho_Chi_Minh")).toString();
        var rule=post(token,"recurring",Map.of("transaction",Map.of("type","EXPENSE","amount",200,"walletId",a,"categoryId",c,"date",date),"frequency","MONTHLY","nextDate",date,"active",true));
        var scheduler=context.getBean("recurringScheduler");
        org.springframework.test.util.ReflectionTestUtils.invokeMethod(scheduler,"tick");
        org.springframework.test.util.ReflectionTestUtils.invokeMethod(scheduler,"tick");
        assertThat(number(summary(token,date,date),"expense")).isEqualTo(200);
        var list=exchange(token,HttpMethod.GET,"recurring",null,List.class).getBody();
        assertThat(list).hasSize(1);
        var updated=(Map<?,?>)list.get(0);
        assertThat(updated.get("id")).isEqualTo(rule.get("id"));
        assertThat(updated.get("nextDate")).isEqualTo(LocalDate.parse(date).plusMonths(1).toString());
    }
}
