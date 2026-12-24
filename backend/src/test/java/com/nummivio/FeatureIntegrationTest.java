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

    private List<Map<String,Object>> rows(String token, String route) {
        var response=exchange(token,HttpMethod.GET,route,null,List.class);
        assertThat(response.getStatusCode()).as(response.toString()).isEqualTo(HttpStatus.OK);
        return response.getBody();
    }
    private Map<String,Object> child(String name,String parent) {
        return Map.of("name",name,"type","EXPENSE","parentId",parent);
    }
    private static Map<String,Object> line(String wallet,String category,int amount,String date,String note) {
        return Map.of("type","EXPENSE","amount",amount,"walletId",wallet,"categoryId",category,"date",date,"note",note);
    }
    private void status(String token,HttpMethod method,String path,Object data,HttpStatus expected) {
        var response=exchange(token,method,path,data,String.class);
        assertThat(response.getStatusCode()).as(response.toString()).isEqualTo(expected);
    }
    private Map<?,?> patch(String token,String route,Object data) {
        var result=exchange(token,HttpMethod.PATCH,route,data,Map.class);
        assertThat(result.getStatusCode()).as(result.toString()).isEqualTo(HttpStatus.OK);
        return result.getBody();
    }
    private static String categoryNamed(List<Map<String,Object>> cats,String name) {
        return cats.stream().filter(c->name.equals(c.get("name"))).findFirst().orElseThrow().get("id").toString();
    }

    @Test void realRegistrationSeedsOwnedCategoryMetadataAndNothingFinancial() {
        String me=account(),other=account();
        var cats=rows(me,"categories");
        String food=categoryNamed(cats,"Ăn uống"),coffee=categoryNamed(cats,"Cà phê");
        assertThat(cats.stream().filter(c->coffee.equals(c.get("id"))).findFirst().orElseThrow().get("parentId")).isEqualTo(food);
        assertThat(categoryNamed(rows(other,"categories"),"Cà phê")).isNotEqualTo(coffee);
        assertThat(rows(me,"wallets")).isEmpty();
        assertThat(rows(me,"transactions")).isEmpty();
        assertThat(rows(me,"budgets?month=2026-12")).isEmpty();
        assertThat(rows(me,"recurring")).isEmpty();
        assertThat(number(summary(me,"2026-12-01","2026-12-31"),"balance")).isZero();
    }

    @Test void linksNeverCrossOwnerTypeOrSecondLevelAndPatchCanDetach() {
        String me=account(), foreign=account(), root=category(me,"Meals","EXPENSE");
        String group=category(me,"Weekends","EXPENSE"), income=category(me,"Bonus","INCOME");
        String sub=post(me,"categories",child("Cafe",root)).get("id").toString();
        status(foreign,HttpMethod.POST,"categories",child("Not mine",root),HttpStatus.BAD_REQUEST);
        status(me,HttpMethod.POST,"categories",child("Wrong type",income),HttpStatus.BAD_REQUEST);
        status(me,HttpMethod.POST,"categories",child("Third level",sub),HttpStatus.BAD_REQUEST);
        status(me,HttpMethod.PATCH,"categories/"+root,Map.of("parentId",root),HttpStatus.BAD_REQUEST);
        status(me,HttpMethod.PATCH,"categories/"+root,Map.of("parentId",sub),HttpStatus.BAD_REQUEST);
        status(me,HttpMethod.PATCH,"categories/"+root,Map.of("parentId",group),HttpStatus.BAD_REQUEST);
        status(me,HttpMethod.PATCH,"categories/"+root,Map.of("archived",true),HttpStatus.BAD_REQUEST);
        status(me,HttpMethod.PATCH,"categories/"+sub,Map.of("type","INCOME"),HttpStatus.CONFLICT);
        status(foreign,HttpMethod.PATCH,"categories/"+sub,Map.of("name","No"),HttpStatus.NOT_FOUND);
        assertThat(patch(me,"categories/"+sub,Map.of("name","Café")).get("parentId")).isEqualTo(root);
        assertThat(patch(me,"categories/"+sub,Map.of("parentId",group)).get("parentId")).isEqualTo(group);
        patch(me,"categories/"+sub,Map.of("archived",true));
        patch(me,"categories/"+group,Map.of("archived",true));
        status(me,HttpMethod.POST,"categories",child("Closed",group),HttpStatus.BAD_REQUEST);
        status(me,HttpMethod.PATCH,"categories/"+sub,Map.of("archived",false),HttpStatus.BAD_REQUEST);
        var detach=new HashMap<String,Object>();detach.put("parentId",null);detach.put("archived",false);
        var detached=patch(me,"categories/"+sub,detach);
        assertThat(detached.get("parentId")).isNull();
        assertThat(detached.get("archived")).isEqualTo(false);
    }

    @Test void parentBudgetAndReportCountTwoLeavesOnceAndFindRealVietnameseNotes() {
        String me=account(),others=account(),cash=wallet(me,"Tiền mặt",0),bank=wallet(me,"Ngân hàng",0);
        String root=category(me,"Nhóm thử","EXPENSE"),leaf1=post(me,"categories",child("Ăn ngoài",root)).get("id").toString();
        String leaf2=post(me,"categories",child("Cà phê",root)).get("id").toString(),date="2026-12-15";
        Object first=post(me,"transactions",line(cash,leaf1,25000,date,"Điểm hẹn 20%")).get("id");
        Object second=post(me,"transactions",line(bank,leaf2,35000,date,"Bún riêu với Linh")).get("id");
        post(me,"transactions",Map.of("type","TRANSFER","walletId",cash,"toWalletId",bank,"amount",100000,"date",date));
        post(me,"transactions",Map.of("type","ADJUSTMENT","walletId",bank,"amount",9000,"date",date));
        status(me,HttpMethod.POST,"transactions",line(cash,root,1,date,"Group"),HttpStatus.BAD_REQUEST);
        assertThat(number(post(me,"budgets",Map.of("categoryId",root,"month","2026-12","limit",90000)),"spent")).isEqualTo(60000);
        assertThat(number(post(me,"budgets",Map.of("categoryId",leaf2,"month","2026-12","limit",50000)),"spent")).isEqualTo(35000);
        assertThat(number(post(me,"budgets",Map.of("categoryId",root,"month","2027-01","limit",90000)),"spent")).isZero();
        var r=summary(me,date,date);
        assertThat(number(r,"expense")).isEqualTo(60000);assertThat(number(r,"income")).isZero();
        assertThat(r.get("byCategory")).isEqualTo(List.of(Map.of("categoryId",leaf2,"amount",35000),Map.of("categoryId",leaf1,"amount",25000)));
        assertThat(r.get("byParentCategory")).isEqualTo(List.of(Map.of("categoryId",root,"amount",60000)));
        assertThat(rows(me,"transactions?categoryId="+root)).extracting(x->x.get("id")).containsExactlyInAnyOrder(first,second);
        assertThat(rows(me,"transactions?categoryId="+leaf1)).extracting(x->x.get("id")).containsExactly(first);
        for(String q:List.of("BUN RIEU","ca phe","Linh"))
            assertThat(rows(me,"transactions?q="+q)).extracting(x->x.get("id")).containsExactly(second);
        for(String q:List.of("DIEM HEN","điểm hẹn","%"))
            assertThat(rows(me,"transactions?q="+q)).extracting(x->x.get("id")).containsExactly(first);
        assertThat(rows(me,"transactions?q=nhom thu")).hasSize(2);
        assertThat(rows(me,"transactions?q=ngan hang&type=TRANSFER")).hasSize(1);
        assertThat(rows(me,"transactions?q=ca phe&to=2026-12-14")).isEmpty();
        assertThat(rows(others,"transactions?q=LINH")).isEmpty();
    }

    @Test void recurringRequiresSelectableCategoryAndOldRulesCanBePausedThenRepaired() {
        String me=account(),cash=wallet(me,"Cash",0),group=category(me,"Trips","EXPENSE"),date="2099-09-04";
        var template=line(cash,group,100,date,"Monthly");
        var definition=Map.of("transaction",template,"frequency","MONTHLY","nextDate",date,"active",true);
        String rule=post(me,"recurring",definition).get("id").toString();
        status(me,HttpMethod.POST,"categories",child("Train",group),HttpStatus.CONFLICT);
        status(me,HttpMethod.PATCH,"categories/"+group,Map.of("archived",true),HttpStatus.CONFLICT);
        patch(me,"recurring/"+rule,Map.of("active",false));
        String leaf=post(me,"categories",child("Train",group)).get("id").toString();
        status(me,HttpMethod.POST,"recurring",definition,HttpStatus.BAD_REQUEST);
        status(me,HttpMethod.PATCH,"recurring/"+rule,Map.of("active",true),HttpStatus.BAD_REQUEST);
        patch(me,"recurring/"+rule,Map.of("active",false,"transaction",template));
        assertThat(patch(me,"recurring/"+rule,Map.of("active",true,"transaction",line(cash,leaf,150,date,"Train"))).get("active")).isEqualTo(true);
        status(me,HttpMethod.PATCH,"categories/"+leaf,Map.of("archived",true),HttpStatus.CONFLICT);
    }

    @Test void historicParentPostingsRoundTripAndInvalidBackupsNeverReplaceALedger() {
        String me=account(),cash=wallet(me,"Cash",0),group=category(me,"Family","EXPENSE"),date="2026-09-01";
        var old=line(cash,group,7000,date,"Original");
        String tx=post(me,"transactions",old).get("id").toString();
        String rule=post(me,"recurring",Map.of("transaction",old,"frequency","YEARLY","nextDate","2099-01-01","active",false)).get("id").toString();
        String leaf=post(me,"categories",child("Lunch",group)).get("id").toString();
        post(me,"transactions",line(cash,leaf,25000,date,"Child"));
        var budget=post(me,"budgets",Map.of("categoryId",group,"month","2026-09","limit",40000));
        assertThat(number(budget,"spent")).isEqualTo(32000);
        assertThat(number(budget,"remaining")).isEqualTo(8000);
        assertThat(patch(me,"transactions/"+tx,line(cash,group,7000,date,"Edited note")).get("categoryId")).isEqualTo(group);
        patch(me,"categories/"+leaf,Map.of("archived",true));
        // Archived children still make the root a group. An archived former assignment can be retained on edit.
        status(me,HttpMethod.POST,"transactions",old,HttpStatus.BAD_REQUEST);
        patch(me,"categories/"+group,Map.of("archived",true));
        patch(me,"transactions/"+tx,line(cash,group,7000,date,"Final note"));
        var before=summary(me,date,date);
        assertThat(before.get("byParentCategory")).isEqualTo(List.of(Map.of("categoryId",group,"amount",32000)));
        assertThat(before.get("byCategory")).isEqualTo(List.of(Map.of("categoryId",leaf,"amount",25000),Map.of("categoryId",group,"amount",7000)));
        var snap=exchange(me,HttpMethod.GET,"backup",null,com.fasterxml.jackson.databind.node.ObjectNode.class).getBody();
        var invalid=snap.deepCopy();
        ((com.fasterxml.jackson.databind.node.ObjectNode)invalid.path("recurring").get(0)).put("active",true);
        status(me,HttpMethod.POST,"backup/restore",invalid,HttpStatus.BAD_REQUEST);
        assertThat(rows(me,"transactions?categoryId="+group)).hasSize(2);
        invalid=snap.deepCopy();
        for(var c:invalid.path("categories"))
            if(c.path("id").asText().equals(group))((com.fasterxml.jackson.databind.node.ObjectNode)c).put("parentId",leaf);
        status(me,HttpMethod.POST,"backup/restore",invalid,HttpStatus.BAD_REQUEST);
        assertThat(rows(me,"recurring").get(0).get("id")).isEqualTo(rule);
        status(me,HttpMethod.POST,"backup/restore",snap,HttpStatus.NO_CONTENT);
        var restoredCats=rows(me,"categories");
        String restoredGroup=categoryNamed(restoredCats,"Family");
        assertThat(categoryNamed(restoredCats,"Lunch")).isNotEqualTo(leaf);
        assertThat(rows(me,"transactions?categoryId="+restoredGroup)).hasSize(2)
            .anyMatch(x->"Final note".equals(x.get("note"))&&restoredGroup.equals(x.get("categoryId")));
        assertThat(summary(me,date,date).get("byParentCategory")).isEqualTo(List.of(Map.of("categoryId",restoredGroup,"amount",32000)));
        assertThat(rows(me,"recurring").get(0).get("active")).isEqualTo(false);
        assertThat(number(rows(me,"budgets?month=2026-09").get(0),"spent")).isEqualTo(32000);
        // A v1 file from a flat installation may omit the optional parentId key entirely.
        for(var c:snap.path("categories"))((com.fasterxml.jackson.databind.node.ObjectNode)c).remove("parentId");
        status(me,HttpMethod.POST,"backup/restore",snap,HttpStatus.NO_CONTENT);
        assertThat(rows(me,"categories")).allMatch(c->c.get("parentId")==null);
        assertThat(number(summary(me,date,date),"expense")).isEqualTo(32000);
    }

    @Test void concurrentFirstChildAndActiveRuleCannotMakeANewInvalidReference() throws Exception {
        String me=account(),wallet=wallet(me,"Cash",0),group=category(me,"Trips","EXPENSE");
        var template=line(wallet,group,500,"2099-01-01","Bike");
        var definition=Map.of("transaction",template,"frequency","MONTHLY","nextDate","2099-01-01","active",true);
        var gate=new java.util.concurrent.CountDownLatch(1);
        try(var pool=java.util.concurrent.Executors.newFixedThreadPool(2)) {
            var rule=pool.submit(()->{gate.await();return exchange(me,HttpMethod.POST,"recurring",definition,Map.class).getStatusCode();});
            var leaf=pool.submit(()->{gate.await();return exchange(me,HttpMethod.POST,"categories",child("Bike",group),Map.class).getStatusCode();});
            gate.countDown();
            var ruleStatus=rule.get(8,java.util.concurrent.TimeUnit.SECONDS);
            var leafStatus=leaf.get(8,java.util.concurrent.TimeUnit.SECONDS);
            assertThat(List.of(ruleStatus,leafStatus)).isIn(
                List.of(HttpStatus.OK,HttpStatus.CONFLICT), List.of(HttpStatus.BAD_REQUEST,HttpStatus.OK));
        }
    }
}
