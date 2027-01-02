package com.nummivio;

import com.nummivio.infrastructure.RecurringScheduler;
import io.zonky.test.db.postgres.embedded.EmbeddedPostgres;
import java.io.IOException;
import java.time.LocalDate;
import java.time.YearMonth;
import java.util.*;
import org.junit.jupiter.api.*;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.web.server.LocalServerPort;
import org.springframework.web.client.RestTemplate;
import org.springframework.web.client.NoOpResponseErrorHandler;
import org.springframework.web.util.DefaultUriBuilderFactory;
import org.springframework.http.client.JdkClientHttpRequestFactory;
import org.springframework.http.*;
import org.springframework.test.context.*;
import static org.assertj.core.api.Assertions.*;

/** End-to-end REST checks against actual migrations and embedded PostgreSQL. */
@org.springframework.test.annotation.DirtiesContext(classMode=org.springframework.test.annotation.DirtiesContext.ClassMode.AFTER_CLASS)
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
    r.add("management.opentelemetry.enabled", () -> false);
    }
    @AfterAll static void stop() throws IOException { if (pg != null) pg.close(); }
    @LocalServerPort int port;
    RestTemplate http;
    @BeforeEach
    void configureHttp() {
      http = new RestTemplate(new JdkClientHttpRequestFactory());
      http.setUriTemplateHandler(new DefaultUriBuilderFactory("http://127.0.0.1:" + port));
      http.setErrorHandler(new NoOpResponseErrorHandler());
      http.getMessageConverters().removeIf(c ->
          c instanceof org.springframework.http.converter.json.JacksonJsonHttpMessageConverter
          || c instanceof org.springframework.http.converter.json.AbstractJackson2HttpMessageConverter);
      http.getMessageConverters().add(new org.springframework.http.converter.json.MappingJackson2HttpMessageConverter(
          new com.fasterxml.jackson.databind.ObjectMapper().findAndRegisterModules()
              .disable(com.fasterxml.jackson.databind.SerializationFeature.WRITE_DATES_AS_TIMESTAMPS)));
    }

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
        var budget=post(token,"budget-plans",Map.of("categoryId",c,"month",month,"limit",1000,"name","Coffee","icon","coffee"));
        post(token,"transactions",Map.of("type","EXPENSE","amount",200,"walletId",a,"categoryId",c,"date",date));
        post(token,"transactions",Map.of("type","TRANSFER","amount",300,"walletId",b,"toWalletId",a,"date",date));
        post(token,"transactions",Map.of("type","ADJUSTMENT","amount",100,"walletId",a,"date",date));
        var list=exchange(token,HttpMethod.GET,"budget-plans?month="+month,null,List.class).getBody();
        assertThat(list).hasSize(1);
        var row=(Map<?,?>) list.get(0); assertThat(number(row,"spent")).isEqualTo(200); assertThat(number(row,"remaining")).isEqualTo(800);
        var report=summary(token,date,date); assertThat(number(report,"expense")).isEqualTo(200); assertThat(number(report,"income")).isZero(); assertThat(number(report,"balance")).isEqualTo(29900);
        assertThat(exchange(other,HttpMethod.GET,"budget-plans?month="+month,null,List.class).getBody()).isEmpty();
        assertThat(exchange(other,HttpMethod.PATCH,"budget-plans/"+budget.get("id")+"/periods/"+month,Map.of("limit",900),Map.class).getStatusCode()).isEqualTo(HttpStatus.NOT_FOUND);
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

    @Test void goalPatchInheritsOmittedFieldsAndRejectsInvalidAmountsWithoutChanges() {
        String token = account();
        var goal = post(token, "goals", Map.of("name", "Trip", "targetAmount", 5000,
                "targetDate", "2028-06-01", "icon", "trip"));
        String path = "goals/" + goal.get("id");
        var renamed = patch(token, path, Map.of("name", "  Summer  "));
        assertThat(renamed.get("name")).isEqualTo("Summer");
        assertThat(renamed.get("icon")).isEqualTo("trip");
        assertThat(renamed.get("targetDate")).isEqualTo("2028-06-01");
        assertThat(number(renamed, "targetAmount")).isEqualTo(5000);
        status(token, HttpMethod.PATCH, path, Map.of("targetAmount", 2.5), HttpStatus.BAD_REQUEST);
        status(token, HttpMethod.PATCH, path, Collections.singletonMap("targetAmount", null), HttpStatus.BAD_REQUEST);
        assertThat(rows(token, "goals").getFirst()).isEqualTo(renamed);
        var reset = patch(token, path, Collections.singletonMap("icon", null));
        assertThat(reset.get("icon")).isEqualTo("🎯");
    }

    @Autowired org.springframework.context.ApplicationContext context;
    @Autowired RecurringScheduler scheduler;
    @Test void recurringSchedulerMaterializesOccurrenceOnce() {
        String token=account();
        String a=wallet(token,"Cash",10000), c=category(token,"Coffee","EXPENSE");
        String date=LocalDate.now(java.time.ZoneId.of("Asia/Ho_Chi_Minh")).toString();
        var rule=post(token,"recurring",Map.of("transaction",Map.of("type","EXPENSE","amount",200,"walletId",a,"categoryId",c,"date",date),"frequency","MONTHLY","nextDate",date,"active",true));
        scheduler.tick();
        scheduler.tick();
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
        assertThat(rows(me,"budget-plans?month=2026-12")).isEmpty();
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
        assertThat(number(post(me,"budget-plans",Map.of("categoryId",root,"month","2026-12","limit",90000,"name","Nhóm thử","icon","food")),"spent")).isEqualTo(60000);
        assertThat(number(post(me,"budget-plans",Map.of("categoryId",leaf2,"month","2026-12","limit",50000,"name","Cà phê","icon","coffee")),"spent")).isEqualTo(35000);
        assertThat(rows(me,"budget-plans?month=2027-01")).anyMatch(x->root.equals(x.get("categoryId"))&&number(x,"spent")==0);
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
        var budget=post(me,"budget-plans",Map.of("categoryId",group,"month","2026-09","limit",40000,"name","Family","icon","family"));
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
        assertThat(number(rows(me,"budget-plans?month=2026-09").get(0),"spent")).isEqualTo(32000);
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

    @Test void archiveProtectsOriginalExpenseBalanceButPermitsEditingItsHistory() {
        String me=account(), other=account(), active=wallet(me,"Active",100000), archived=wallet(me,"Old",100000);
        String foreign=wallet(other,"Foreign",999), oldCat=category(me,"Food","EXPENSE"), newCat=category(me,"Cafe","EXPENSE");
        String income=category(me,"Salary","INCOME"), day="2026-09-15";
        String tag=post(me,"tags",Map.of("name","Review")).get("id").toString();
        var posting=line(archived,oldCat,35000,day,"Before");
        String id=post(me,"transactions",posting).get("id").toString();
        String ruleId=post(me,"recurring",Map.of("transaction",line(archived,newCat,35000,day,"Recurring"),"frequency","MONTHLY","nextDate","2099-01-01","active",true)).get("id").toString();
        patch(me,"wallets/"+archived,Map.of("archived",true));
        patch(me,"categories/"+oldCat,Map.of("archived",true));
        var noteOnly=patch(me,"transactions/"+id,line(archived,oldCat,35000,day,"Note retained"));
        assertThat(noteOnly.get("categoryId")).isEqualTo(oldCat);
        var metadata=new HashMap<>(line(archived,newCat,35000,"2026-09-14","Cà phê với An"));
        metadata.put("tagIds",List.of(tag));
        var edit=patch(me,"transactions/"+id,metadata);
        assertThat(edit.get("id")).isEqualTo(id);
        assertThat(edit.get("date")).isEqualTo("2026-09-14");
        assertThat(edit.get("note")).isEqualTo("Cà phê với An");
        assertThat(edit.get("categoryId")).isEqualTo(newCat);
        assertThat(edit.get("tagIds")).isEqualTo(List.of(tag));
        assertThat(edit.get("walletId")).isEqualTo(archived);
        var unchanged=rows(me,"wallets");

        status(me,HttpMethod.PATCH,"transactions/"+id,line(active,newCat,35000,day,"Replace wallet"),HttpStatus.BAD_REQUEST);
        status(me,HttpMethod.PATCH,"transactions/"+id,line(archived,newCat,35001,day,"Replace amount"),HttpStatus.BAD_REQUEST);
        status(me,HttpMethod.PATCH,"transactions/"+id,Map.of("type","INCOME","walletId",archived,
            "categoryId",income,"amount",35000,"date",day),HttpStatus.BAD_REQUEST);
        status(me,HttpMethod.PATCH,"transactions/"+id,line(foreign,newCat,35000,day,"Foreign"),HttpStatus.BAD_REQUEST);
        status(other,HttpMethod.PATCH,"transactions/"+id,line(foreign,newCat,35000,day,"Foreign"),HttpStatus.NOT_FOUND);
        status(me,HttpMethod.POST,"transactions",metadata,HttpStatus.BAD_REQUEST);
        status(me,HttpMethod.POST,"recurring",Map.of("transaction",metadata,"frequency","MONTHLY",
            "nextDate","2099-01-01","active",true),HttpStatus.BAD_REQUEST);
        patch(me,"recurring/"+ruleId,Map.of("active",false)); // Can pause a rule whose wallet was archived.
        status(me,HttpMethod.PATCH,"recurring/"+ruleId,Map.of("active",true),HttpStatus.BAD_REQUEST);
        String activeId=post(me,"transactions",line(active,newCat,5000,day,"Active")).get("id").toString();
        var otherEdited=patch(me,"transactions/"+activeId,line(active,newCat,7000,day,"Valid active amount change"));
        assertThat(number(otherEdited,"amount")).isEqualTo(7000);
        status(me,HttpMethod.PATCH,"transactions/"+activeId,line(archived,newCat,7000,day,"Assign archive"),HttpStatus.BAD_REQUEST);

        var walletRows=rows(me,"wallets");
        assertThat(walletRows.stream().filter(w->archived.equals(w.get("id"))).findFirst().orElseThrow())
            .isEqualTo(unchanged.stream().filter(w->archived.equals(w.get("id"))).findFirst().orElseThrow());
        assertThat(number(walletRows.stream().filter(w->archived.equals(w.get("id"))).findFirst().orElseThrow(),"balance")).isEqualTo(65000);
        assertThat(number(walletRows.stream().filter(w->active.equals(w.get("id"))).findFirst().orElseThrow(),"balance")).isEqualTo(93000);
        assertThat(number(rows(other,"wallets").get(0),"balance")).isEqualTo(999);
        var result=exchange(me,HttpMethod.GET,"transactions/"+id,null,Map.class).getBody();
        assertThat(result.get("note")).isEqualTo("Cà phê với An"); // Rejected PATCH did not replace metadata either.
        assertThat(result.get("tagIds")).isEqualTo(List.of(tag));
        assertThat(result.get("date")).isEqualTo("2026-09-14");

        // The retired posted/planned guard is gone: an archived wallet's entry may cross today.
        assertThat(patch(me,"transactions/"+id,line(archived,newCat,35000,"2099-01-01","Crosses today")).get("date")).isEqualTo("2099-01-01");
    }

    @Test void archiveProtectsBothSidesOfHistoricalTransfersAndSignedAdjustments() {
        String me=account(), source=wallet(me,"Source",10000), destination=wallet(me,"Destination",20000), third=wallet(me,"Third",30000);
        String date="2026-10-01";
        var transfer=new HashMap<String,Object>(Map.of("type","TRANSFER","walletId",source,
            "toWalletId",destination,"amount",5000,"date",date,"note","Before"));
        String id=post(me,"transactions",transfer).get("id").toString();
        var adjustment=new HashMap<String,Object>(Map.of("type","ADJUSTMENT","walletId",destination,
            "amount",-2000,"date",date,"note","Before"));
        String adjId=post(me,"transactions",adjustment).get("id").toString();
        patch(me,"wallets/"+destination,Map.of("archived",true));
        var balances=rows(me,"wallets");
        transfer.put("note","Updated");
        transfer.put("date","2026-10-03");
        assertThat(patch(me,"transactions/"+id,transfer).get("note")).isEqualTo("Updated");
        adjustment.put("note","Updated adjustment");
        assertThat(number(patch(me,"transactions/"+adjId,adjustment),"amount")).isEqualTo(-2000);
        var changed=new HashMap<>(transfer);changed.put("walletId",third);
        status(me,HttpMethod.PATCH,"transactions/"+id,changed,HttpStatus.BAD_REQUEST);
        changed=new HashMap<>(transfer);changed.put("toWalletId",third);
        status(me,HttpMethod.PATCH,"transactions/"+id,changed,HttpStatus.BAD_REQUEST);
        changed=new HashMap<>(transfer);changed.put("walletId",destination);changed.put("toWalletId",source);
        status(me,HttpMethod.PATCH,"transactions/"+id,changed,HttpStatus.BAD_REQUEST);
        changed=new HashMap<>(transfer);changed.put("amount",5001);
        status(me,HttpMethod.PATCH,"transactions/"+id,changed,HttpStatus.BAD_REQUEST);
        changed=new HashMap<>(adjustment);changed.put("amount",2000);
        status(me,HttpMethod.PATCH,"transactions/"+adjId,changed,HttpStatus.BAD_REQUEST);
        status(me,HttpMethod.POST,"transactions",transfer,HttpStatus.BAD_REQUEST);
        assertThat(rows(me,"wallets")).isEqualTo(balances);
        // Archive source too: both historical IDs remain valid for metadata only.
        patch(me,"wallets/"+source,Map.of("archived",true));
        transfer.put("note","Both archived");
        assertThat(patch(me,"transactions/"+id,transfer).get("note")).isEqualTo("Both archived");
        var report=summary(me,"2026-10-01","2026-10-31");
        assertThat(number(report,"income")).isZero();assertThat(number(report,"expense")).isZero();
        assertThat(number(report,"balance")).isEqualTo(58000);
        assertThat(number(rows(me,"wallets").stream().filter(w->source.equals(w.get("id"))).findFirst().orElseThrow(),"balance")).isEqualTo(5000);
        assertThat(number(rows(me,"wallets").stream().filter(w->destination.equals(w.get("id"))).findFirst().orElseThrow(),"balance")).isEqualTo(23000);
        // Restoring the two wallets restores normal amount editing rights.
        patch(me,"wallets/"+source,Map.of("archived",false));
        patch(me,"wallets/"+destination,Map.of("archived",false));
        transfer.put("amount",6000);
        assertThat(number(patch(me,"transactions/"+id,transfer),"amount")).isEqualTo(6000);
    }

    @Test void sharedBudgetCountsDistinctCoverageOnceAndRollsBackConflictingEdits() {
        String me=account(),other=account(),cash=wallet(me,"Cash",100000),bank=wallet(me,"Bank",300000);
        String root=category(me,"Meals","EXPENSE"), sibling=category(me,"Music","EXPENSE");
        String extra=category(me,"Bike","EXPENSE"), foreign=category(other,"Foreign","EXPENSE"),income=category(me,"Salary","INCOME");
        String date="2026-09-11", month="2026-09";
        post(me,"transactions",line(cash,root,7000,date,"Old direct"));
        String c1=post(me,"categories",child("Lunch",root)).get("id").toString();
        String c2=post(me,"categories",child("Cafe",root)).get("id").toString();
        post(me,"transactions",line(cash,c1,25000,date,"Lunch"));
        post(me,"transactions",line(cash,c2,35000,date,"Cafe"));
        post(me,"transactions",line(cash,sibling,10000,date,"Music"));
        post(me,"transactions",line(cash,extra,4000,date,"Bike"));
        post(me,"transactions",Map.of("type","TRANSFER","walletId",bank,"toWalletId",cash,"amount",100000,"date",date));
        post(me,"transactions",Map.of("type","ADJUSTMENT","walletId",cash,"amount",5000,"date",date));
        var shared=post(me,"budget-plans",Map.of("month",month,"limit",120000,"categoryIds",List.of(root,sibling),"name","  Chi tiêu gia đình  ","icon","family"));
        String id=shared.get("id").toString();
        assertThat(shared.get("categoryId")).isNull();
        assertThat(shared.get("name")).isEqualTo("Chi tiêu gia đình");
        assertThat(shared.get("icon")).isEqualTo("family");
        assertThat(((List<?>)shared.get("categoryIds")).stream().map(Object::toString).toList()).containsExactlyInAnyOrder(root,sibling);
        assertThat(number(shared,"spent")).isEqualTo(77000);
        assertThat(number(shared,"remaining")).isEqualTo(43000);
        assertThat(number(summary(me,date,date),"expense")).isEqualTo(81000);
        var coffee=post(me,"budget-plans",Map.of("month",month,"limit",50000,"categoryIds",List.of(c2),"name","Cà phê","icon","coffee"));
        String coffeeId=coffee.get("id").toString();
        assertThat(coffee.get("categoryId")).isEqualTo(c2);
        assertThat(coffee.get("categoryIds")).isEqualTo(List.of(c2));
        assertThat(number(coffee,"spent")).isEqualTo(35000);
        for(var bad:List.of(List.of(root,c1),List.of(root,root),List.of(root,income),List.of(root,foreign)))
            status(me,HttpMethod.POST,"budget-plans",Map.of("month",month,"limit",100000,"categoryIds",bad,"name","Bad","icon","gift"),HttpStatus.BAD_REQUEST);
        status(me,HttpMethod.POST,"budget-plans",Map.of("month",month,"limit",100000,"categoryIds",List.of(),"name","Bad","icon","gift"),HttpStatus.BAD_REQUEST);
        status(me,HttpMethod.POST,"budget-plans",Map.of("month",month,"limit",100000,"categoryIds",List.of(extra),"categoryId",income,"name","Bad","icon","gift"),HttpStatus.BAD_REQUEST);
        status(me,HttpMethod.POST,"budget-plans",Map.of("month",month,"limit",100000,"categoryIds",List.of(extra,sibling),"name","Bad","icon","gift"),HttpStatus.CONFLICT);
        status(me,HttpMethod.POST,"budget-plans",Map.of("month",month,"limit",100000,"categoryId",root,"name","Bad","icon","gift"),HttpStatus.CONFLICT);
        assertThat(rows(me,"budget-plans?month="+month)).hasSize(2);
        assertThat(rows(other,"budget-plans?month="+month)).isEmpty();
        status(other,HttpMethod.PATCH,"budget-plans/"+id+"/periods/"+month,Map.of("apply","MONTH","name","Foreign rename","icon","gift"),HttpStatus.NOT_FOUND);
        status(me,HttpMethod.PATCH,"budget-plans/"+id+"/periods/"+month,Map.of("apply","MONTH","categoryIds",List.of(extra,c2),"name","Must roll back","icon","gift"),HttpStatus.CONFLICT);
        var unchanged=rows(me,"budget-plans?month="+month).stream().filter(b->id.equals(b.get("id"))).findFirst().orElseThrow();
        assertThat(unchanged).isEqualTo(shared);
        patch(me,"categories/"+sibling,Map.of("name","Entertainment"));
        var renamed=patch(me,"budget-plans/"+id+"/periods/"+month,Map.of("apply","MONTH","name","Cuối tuần","icon","travel"));
        assertThat(renamed.get("name")).isEqualTo("Cuối tuần");
        assertThat(renamed.get("icon")).isEqualTo("travel");
        assertThat(renamed.get("categoryIds")).isEqualTo(shared.get("categoryIds"));
        assertThat(number(renamed,"spent")).isEqualTo(number(shared,"spent"));
        var moved=patch(me,"budget-plans/"+id+"/periods/"+month,Map.of("apply","MONTH","categoryIds",List.of(root,extra)));
        assertThat(moved.get("id")).isEqualTo(id);
        assertThat(moved.get("month")).isEqualTo(month);
        assertThat(number(moved,"limit")).isEqualTo(120000);
        assertThat(number(moved,"spent")).isEqualTo(71000);
        assertThat(moved.get("name")).isEqualTo("Cuối tuần");assertThat(moved.get("icon")).isEqualTo("travel");
        var lowered=patch(me,"budget-plans/"+id+"/periods/"+month,Map.of("apply","MONTH","limit",70000));
        assertThat(lowered.get("categoryIds")).isEqualTo(moved.get("categoryIds"));
        assertThat(number(lowered,"remaining")).isEqualTo(-1000);
        var single=patch(me,"budget-plans/"+id+"/periods/"+month,Map.of("apply","MONTH","categoryId",extra));
        assertThat(single.get("categoryId")).isEqualTo(extra);
        assertThat(single.get("categoryIds")).isEqualTo(List.of(extra));
        assertThat(number(single,"spent")).isEqualTo(4000);
        assertThat(single.get("name")).isEqualTo("Cuối tuần");assertThat(single.get("icon")).isEqualTo("travel");
        status(me,HttpMethod.DELETE,"budget-plans/"+coffeeId+"/periods/"+month+"?apply=FUTURE",null,HttpStatus.NO_CONTENT);
        var reallocated=post(me,"budget-plans",Map.of("categoryIds",List.of(c2),"month",month,"limit",40000,"name","Cà phê","icon","coffee"));
        assertThat(number(reallocated,"spent")).isEqualTo(35000);
        assertThat(number(summary(me,date,date),"expense")).isEqualTo(81000);
    }

    @Test void regroupedSharedBudgetsKeepUnionAndBackupsPreserveArchivedAndLegacyMembers() {
        String me=account(),cash=wallet(me,"Cash",100000),month="2026-11",date="2026-11-05";
        String root=category(me,"Root","EXPENSE"), child=category(me,"Future child","EXPENSE");
        String optional=category(me,"Additional","EXPENSE"), solo=category(me,"Legacy solo","EXPENSE");
        post(me,"transactions",line(cash,root,25000,date,"Direct"));
        post(me,"transactions",line(cash,child,35000,date,"Child"));
        String id=post(me,"budget-plans",Map.of("categoryIds",List.of(root,child),"month",month,"limit",100000,"name","Quỹ tháng này","icon","gift")).get("id").toString();
        post(me,"budget-plans",Map.of("categoryId",solo,"month",month,"limit",50000,"name","Legacy solo","icon","budget"));
        patch(me,"categories/"+child,Map.of("parentId",root));
        var after=patch(me,"budget-plans/"+id+"/periods/"+month,Map.of("apply","FUTURE","limit",80000));
        assertThat(number(after,"spent")).isEqualTo(60000);
        patch(me,"categories/"+child,Map.of("archived",true));
        var expanded=patch(me,"budget-plans/"+id+"/periods/"+month,Map.of("apply","MONTH","categoryIds",List.of(root,child,optional)));
        assertThat(number(expanded,"spent")).isEqualTo(60000);
        status(me,HttpMethod.POST,"budget-plans",Map.of("categoryIds",List.of(child),"month","2026-12","limit",1000,"name","Later","icon","gift"),HttpStatus.BAD_REQUEST);
        var snapshot=exchange(me,HttpMethod.GET,"backup",null,com.fasterxml.jackson.databind.node.ObjectNode.class).getBody();
        var bad=snapshot.deepCopy();
        for(var term:bad.path("budgetPlanTerms"))
            if(term.path("planId").asText().equals(id))
                ((com.fasterxml.jackson.databind.node.ObjectNode)term).withArray("categoryIds").add(solo);
        status(me,HttpMethod.POST,"backup/restore",bad,HttpStatus.BAD_REQUEST);
        assertThat(rows(me,"transactions")).hasSize(2);
        assertThat(rows(me,"budget-plans?month="+month).stream().filter(b->id.equals(b.get("id"))).findFirst().orElseThrow()).isEqualTo(expanded);
        var invalidIdentity=snapshot.deepCopy();
        for(var term:invalidIdentity.path("budgetPlanTerms"))
            if(term.path("planId").asText().equals(id))
                ((com.fasterxml.jackson.databind.node.ObjectNode)term).put("name"," ");
        status(me,HttpMethod.POST,"backup/restore",invalidIdentity,HttpStatus.BAD_REQUEST);
        assertThat(rows(me,"budget-plans?month="+month).stream().filter(b->id.equals(b.get("id"))).findFirst().orElseThrow()).isEqualTo(expanded);
        // A v1 backup stores the solo limit as a legacy one-month budget without optional fields;
        // restore must convert it back into a plan with a default identity.
        var legacyBudgets=snapshot.withArray("budgets");
        var terms=(com.fasterxml.jackson.databind.node.ArrayNode)snapshot.path("budgetPlanTerms");
        for(int i=terms.size()-1;i>=0;i--){
            var term=terms.get(i);
            if(term.path("categoryIds").size()==1){
                var legacy=legacyBudgets.addObject();
                legacy.put("id",term.path("id").asText());
                legacy.put("categoryId",term.path("categoryIds").get(0).asText());
                legacy.put("month",term.path("month").asText());
                legacy.put("limit",term.path("limit").asLong());
                terms.remove(i);
                var plans=(com.fasterxml.jackson.databind.node.ArrayNode)snapshot.path("budgetPlans");
                for(int p=plans.size()-1;p>=0;p--)
                    if(plans.get(p).path("id").asText().equals(term.path("planId").asText()))plans.remove(p);
            }
        }
        status(me,HttpMethod.POST,"backup/restore",snapshot,HttpStatus.NO_CONTENT);
        var cats=rows(me,"categories");
        String root2=categoryNamed(cats,"Root"),child2=categoryNamed(cats,"Future child"),optional2=categoryNamed(cats,"Additional"),solo2=categoryNamed(cats,"Legacy solo");
        var restored=rows(me,"budget-plans?month="+month);
        assertThat(restored).hasSize(2);
        var shared=restored.stream().filter(b->((List<?>)b.get("categoryIds")).size()==3).findFirst().orElseThrow();
        assertThat(shared.get("categoryId")).isNull();
        assertThat(((List<?>)shared.get("categoryIds")).stream().map(Object::toString).toList()).containsExactlyInAnyOrder(root2,child2,optional2);
        assertThat(number(shared,"spent")).isEqualTo(60000);
        assertThat(number(shared,"remaining")).isEqualTo(20000);
        assertThat(shared.get("name")).isEqualTo("Quỹ tháng này");assertThat(shared.get("icon")).isEqualTo("gift");
        assertThat(restored).anyMatch(b->solo2.equals(b.get("categoryId"))&&List.of(solo2).equals(b.get("categoryIds"))&&"Ngân sách".equals(b.get("name"))&&"budget".equals(b.get("icon")));
        assertThat(number(summary(me,date,date),"expense")).isEqualTo(60000);
    }

    @Test void budgetIdentityRejectsBlankOverlongAndNonTextFieldsWithoutChangingScope() {
        String me=account(),selected=category(me,"Budget category","EXPENSE"),month="2026-11";
        var draft=new HashMap<String,Object>(Map.of("categoryIds",List.of(selected),"month",month,"limit",10000));
        for(String field:List.of("name","icon")){
            for(Object invalid:Arrays.asList(null,"   ","a".repeat(field.equals("name")?129:65),12,List.of("text"),"a\nb")){
                draft.put(field,invalid);
                status(me,HttpMethod.POST,"budget-plans",draft,HttpStatus.BAD_REQUEST);
            }
            draft.remove(field);
        }
        assertThat(rows(me,"budget-plans?month="+month)).isEmpty();
        var old=post(me,"budget-plans",Map.of("categoryIds",List.of(selected),"month",month,"limit",10000,"name","Sơ khai","icon","gift"));
        String id=old.get("id").toString();
        var named=patch(me,"budget-plans/"+id+"/periods/"+month,Map.of("apply","MONTH","name","Cần thiết","icon","market"));
        assertThat(named.get("name")).isEqualTo("Cần thiết");
        assertThat(named.get("icon")).isEqualTo("market");
        for(String field:List.of("name","icon")){
            var invalid=new HashMap<String,Object>();invalid.put("apply","MONTH");invalid.put(field,null);invalid.put("limit",1);
            status(me,HttpMethod.PATCH,"budget-plans/"+id+"/periods/"+month,invalid,HttpStatus.BAD_REQUEST);
        }
        assertThat(rows(me,"budget-plans?month="+month).getFirst()).isEqualTo(named);
    }

    @Test void concurrentBudgetWritersCannotAllocateTheSameCategoryForOneMonth() throws Exception {
        String me=account(),common=category(me,"Common","EXPENSE"),a=category(me,"A","EXPENSE"),b=category(me,"B","EXPENSE");
        String month="2026-11";
        var gate=new java.util.concurrent.CountDownLatch(1);
        try(var pool=java.util.concurrent.Executors.newFixedThreadPool(2)){
            var results=new ArrayList<java.util.concurrent.Future<HttpStatusCode>>();
            for(String other:List.of(a,b))results.add(pool.submit(()->{
                gate.await();
                return exchange(me,HttpMethod.POST,"budget-plans",Map.of("categoryIds",List.of(common,other),"month",month,"limit",100000,"name","Share","icon","gift"),Map.class).getStatusCode();
            }));
            gate.countDown();
            assertThat(List.of(results.get(0).get(8,java.util.concurrent.TimeUnit.SECONDS),results.get(1).get(8,java.util.concurrent.TimeUnit.SECONDS)))
                .containsExactlyInAnyOrder(HttpStatus.OK,HttpStatus.CONFLICT);
        }
        var plans=rows(me,"budget-plans?month="+month);
        assertThat(plans).hasSize(1);
        assertThat((List<?>)plans.getFirst().get("categoryIds")).hasSize(2);
    }

    @Test void walletIconsRemainUserSelectedAndNewMarketCategoryUsesMarketIcon() {
        String me=account();
        var created=post(me,"wallets",Map.of("name","Custom","type","BANK","openingBalance",120000,"icon","gift"));
        assertThat(created.get("icon")).isEqualTo("gift");
        String id=created.get("id").toString();
        var edited=patch(me,"wallets/"+id,Map.of("icon","motorbike"));
        assertThat(edited.get("icon")).isEqualTo("motorbike");
        assertThat(number(edited,"balance")).isEqualTo(120000);
        assertThat(patch(me,"wallets/"+id,Map.of("type","CASH")).get("icon")).isEqualTo("motorbike");
        assertThat(rows(me,"categories")).anyMatch(c->"Đi chợ".equals(c.get("name"))&&"market".equals(c.get("icon")));
    }

    @Test void flywayBackfillsExistingBudgetsWithoutChangingIdsAmountsOrPeriods() throws Exception {
        String schema="migration_budget_test";
        String url=pg.getJdbcUrl("postgres","postgres");
        org.flywaydb.core.Flyway.configure().dataSource(url,"postgres","")
            .schemas(schema).defaultSchema(schema).target("5").load().migrate();
        UUID user=UUID.randomUUID(), category=UUID.randomUUID(), budget=UUID.randomUUID();
        try (var conn=java.sql.DriverManager.getConnection(url,"postgres","");var sql=conn.createStatement()) {
            sql.execute("set search_path to "+schema);
            sql.execute("insert into users(id,email,password_hash,display_name) values('"+user+"','migration@example.invalid','test','Migration')");
            sql.execute("insert into categories(id,user_id,name,type) values('"+category+"','"+user+"','Preserve','EXPENSE')");
            sql.execute("insert into budgets(id,user_id,category_id,month,amount) values('"+budget+"','"+user+"','"+category+"','2026-09-01',123456)");
            org.flywaydb.core.Flyway.configure().dataSource(url,"postgres","").schemas(schema).defaultSchema(schema).load().migrate();
            try(var row=sql.executeQuery("select p.id,t.amount,t.month,t.only_month,t.active,t.name,t.icon,c.category_id from budget_plans p join budget_plan_terms t on t.plan_id=p.id join budget_plan_categories c on c.term_id=t.id")){
                assertThat(row.next()).isTrue();
                assertThat(row.getObject(1,UUID.class)).isEqualTo(budget);
                assertThat(row.getLong(2)).isEqualTo(123456);
                assertThat(row.getObject(3,LocalDate.class)).isEqualTo(LocalDate.of(2026,9,1));
                assertThat(row.getBoolean(4)).isTrue();
                assertThat(row.getBoolean(5)).isTrue();
                assertThat(row.getString(6)).isEqualTo("Preserve");
                assertThat(row.getString(7)).isEqualTo("budget");
                assertThat(row.getObject(8,UUID.class)).isEqualTo(category);
                assertThat(row.next()).isFalse();
            }
        }
    }

    @Test void persistentLimitsApplyImmediatelyAndKeepExplicitPeriods(){
        String me=account(),other=account(),cat=category(me,"Future food","EXPENSE"),w=wallet(me,"Cash",10000);
        YearMonth jan=YearMonth.now(java.time.ZoneId.of("Asia/Ho_Chi_Minh")).plusMonths(1),feb=jan.plusMonths(1),mar=jan.plusMonths(2),apr=jan.plusMonths(3),may=jan.plusMonths(4);
        var plan=post(me,"budget-plans",Map.of("month",jan.toString(),"limit",1000,"name","Every month","icon","food","categoryIds",List.of(cat)));
        String id=plan.get("id").toString();
        assertThat(plan.get("kind")).isEqualTo("MONTHLY");
        assertThat(rows(me,"budget-plans?month="+jan.minusMonths(1))).isEmpty();
        assertThat(rows(me,"budget-plans?month="+jan.plusYears(3))).hasSize(1).allMatch(x->x.get("id").equals(id)&&number(x,"limit")==1000);
        post(me,"transactions",line(w,cat,200,feb.atDay(8).toString(),"Future"));
        var future=rows(me,"budget-plans?month="+feb).getFirst();
        assertThat(number(future,"spent")).isEqualTo(200);
        assertThat(number(future,"remaining")).isEqualTo(800);
        assertThat(number(rows(me,"budget-plans?month="+jan).getFirst(),"spent")).isZero();
        var febEdit=patch(me,"budget-plans/"+id+"/periods/"+feb,Map.of("apply","MONTH","limit",1500));
        assertThat(number(febEdit,"remaining")).isEqualTo(1300);
        assertThat(number(rows(me,"budget-plans?month="+mar).getFirst(),"limit")).isEqualTo(1000);
        patch(me,"budget-plans/"+id+"/periods/"+apr,Map.of("apply","MONTH","limit",2500));
        patch(me,"budget-plans/"+id+"/periods/"+feb,Map.of("apply","FUTURE","limit",2000));
        assertThat(number(rows(me,"budget-plans?month="+jan).getFirst(),"limit")).isEqualTo(1000);
        assertThat(number(rows(me,"budget-plans?month="+feb).getFirst(),"limit")).isEqualTo(2000);
        assertThat(number(rows(me,"budget-plans?month="+mar).getFirst(),"limit")).isEqualTo(2000);
        assertThat(number(rows(me,"budget-plans?month="+apr).getFirst(),"limit")).isEqualTo(2500);
        assertThat(number(rows(me,"budget-plans?month="+may).getFirst(),"limit")).isEqualTo(2000);
        status(other,HttpMethod.PATCH,"budget-plans/"+id+"/periods/"+feb,Map.of("apply","MONTH","limit",5),HttpStatus.NOT_FOUND);
        assertThat(rows(other,"budget-plans?month="+feb)).isEmpty();
        assertThat(context.getBean(org.springframework.jdbc.core.JdbcTemplate.class).queryForObject(
          "select count(*) from budget_plan_terms where plan_id=?",Integer.class,UUID.fromString(id))).isEqualTo(3);
    }

    @Test void persistentConflictsAndStopsAreAtomic(){
        String me=account(),cat=category(me,"Travel","EXPENSE");
        YearMonth jan=YearMonth.now().plusMonths(1),feb=jan.plusMonths(1),mar=jan.plusMonths(2),apr=jan.plusMonths(3);
        var blocker=post(me,"budget-plans",Map.of("month",mar.toString(),"limit",1000,"name","Travel","icon","travel","categoryIds",List.of(cat)));
        var params=Map.of("month",jan.toString(),"limit",1000,"name","Forever","icon","travel","categoryIds",List.of(cat));
        status(me,HttpMethod.POST,"budget-plans",params,HttpStatus.CONFLICT);
        assertThat(rows(me,"budget-plans?month="+jan)).isEmpty();
        assertThat(rows(me,"budget-plans?month="+mar)).hasSize(1);
        status(me,HttpMethod.DELETE,"budget-plans/"+blocker.get("id")+"/periods/"+mar+"?apply=FUTURE",null,HttpStatus.NO_CONTENT);
        var plan=post(me,"budget-plans",params);String id=plan.get("id").toString();
        status(me,HttpMethod.POST,"budget-plans",Map.of("month",apr.toString(),"limit",1000,"name","Later","icon","travel","categoryIds",List.of(cat)),HttpStatus.CONFLICT);
        status(me,HttpMethod.POST,"budget-plans",params,HttpStatus.CONFLICT);
        status(me,HttpMethod.DELETE,"budget-plans/"+id+"/periods/"+feb+"?apply=MONTH",null,HttpStatus.NO_CONTENT);
        assertThat(rows(me,"budget-plans?month="+feb)).isEmpty();
        assertThat(rows(me,"budget-plans?month="+mar)).hasSize(1);
        status(me,HttpMethod.PATCH,"budget-plans/"+id+"/periods/"+jan,Map.of("apply","FUTURE","limit",1500),HttpStatus.OK);
        assertThat(rows(me,"budget-plans?month="+feb)).isEmpty();
        assertThat(number(rows(me,"budget-plans?month="+jan).getFirst(),"limit")).isEqualTo(1500);
        status(me,HttpMethod.DELETE,"budget-plans/"+id+"/periods/"+mar+"?apply=FUTURE",null,HttpStatus.NO_CONTENT);
        assertThat(rows(me,"budget-plans?month="+jan)).hasSize(1);
        assertThat(rows(me,"budget-plans?month="+apr)).isEmpty();
        // A future stop frees later months for other writers without touching history.
        post(me,"budget-plans",Map.of("month",apr.toString(),"limit",1000,"name","Later","icon","travel","categoryIds",List.of(cat)));
    }

    private Map<String,Object> deposit(String source) {
        var data=new HashMap<String,Object>(Map.of("clientRequestId",UUID.randomUUID(),"name","Sổ",
            "bankName"," VCB ","principal",100000000,"rateBps",470,"termMonths",12,
            "startDate","2024-02-29","existing",source==null));
        if(source!=null)data.put("sourceWalletId",source);
        return data;
    }

    @Test void fundedDepositProtectsPrincipalAndPostsOnlyConfirmedInterestOnce() {
        String me=account(),bank=wallet(me,"Bank",150000000),other=account();
        var open=deposit(bank);
        status(other,HttpMethod.POST,"savings",open,HttpStatus.NOT_FOUND);
        var book=post(me,"savings",open);
        var id=book.get("id");
        assertThat(post(me,"savings",open)).isEqualTo(book);
        assertThat(book.get("maturityDate")).isEqualTo("2025-02-28");
        assertThat(number(book,"balance")).isEqualTo(100000000);
        status(me,HttpMethod.POST,"savings",deposit(bank),HttpStatus.CONFLICT);
        assertThat(rows(me,"wallets")).hasSize(2);
        assertThat(number(rows(me,"wallets").stream().filter(w->bank.equals(w.get("id"))).findFirst().orElseThrow(),"balance")).isEqualTo(50000000);
        assertThat(number(summary(me,"2024-02-29","2024-02-29"),"balance")).isEqualTo(150000000);
        status(me,HttpMethod.PATCH,"wallets/"+id,Map.of("type","BANK"),HttpStatus.NOT_FOUND);
        status(me,HttpMethod.POST,"transactions",Map.of("type","TRANSFER","amount",1,"walletId",bank,
            "toWalletId",id,"date","2024-03-01"),HttpStatus.BAD_REQUEST);
        var close=Map.of("clientRequestId",UUID.randomUUID(),"action","SETTLE","date","2024-03-01",
            "actualInterest",1234,"destinationWalletId",bank);
        var route="savings/"+id+"/close";
        status(other,HttpMethod.POST,route,close,HttpStatus.NOT_FOUND);
        var result=post(me,route,close);
        assertThat(number(result,"balance")).isZero();
        assertThat(post(me,route,close)).isEqualTo(result);
        var report=summary(me,"2024-02-29","2024-03-01");
        assertThat(number(report,"income")).isEqualTo(1234);
        assertThat(number(report,"balance")).isEqualTo(150001234);
        var postings=rows(me,"transactions");
        assertThat(postings).hasSize(3);
        for(var tx:postings) {
            status(me,HttpMethod.DELETE,"transactions/"+tx.get("id"),null,HttpStatus.BAD_REQUEST);
            status(me,HttpMethod.PATCH,"transactions/"+tx.get("id"),Map.of("type","ADJUSTMENT",
                "walletId",bank,"amount",1,"date","2024-03-01"),HttpStatus.BAD_REQUEST);
        }
    }

    @Test void savingsDetailsRequireASavingsWalletAndValidValues() {
        String me=account(),cash=wallet(me,"Cash",0);
        status(me,HttpMethod.POST,"wallets",Map.of("name","Cash","type","CASH","openingBalance",0,"icon","cash","rateBps",470),HttpStatus.BAD_REQUEST);
        status(me,HttpMethod.PATCH,"wallets/"+cash,Map.of("rateBps",470),HttpStatus.BAD_REQUEST);
        status(me,HttpMethod.POST,"wallets",Map.of("name","Sổ","type","SAVINGS"),HttpStatus.BAD_REQUEST);
        for(var field:Map.of("rateBps",2001,"termMonths",0,"principal",0,"existing",false,
            "bankName","x".repeat(101),"startDate","2099-01-01").entrySet()) {
            var body=deposit(null);
            body.put(field.getKey(),field.getValue());
            status(me,HttpMethod.POST,"savings",body,HttpStatus.BAD_REQUEST);
        }
        assertThat(rows(me,"wallets")).hasSize(1);
    }

    @Test void importedDepositRenewsWithBothInterestOptionsAndSurvivesRestore() {
        String me=account(),bank=wallet(me,"Bank",0);
        var first=post(me,"savings",deposit(null));
        assertThat(rows(me,"transactions")).isEmpty();
        var route="savings/"+first.get("id")+"/close";
        var renew=new HashMap<String,Object>(Map.of("clientRequestId",UUID.randomUUID(),"action","RENEW_ALL",
            "actualInterest",4700000,"date","2025-02-27","rateBps",500,"termMonths",1));
        status(me,HttpMethod.POST,route,renew,HttpStatus.BAD_REQUEST);
        renew.put("date","2025-02-28");
        var second=post(me,route,renew);
        assertThat(post(me,route,renew)).isEqualTo(second);
        assertThat(number(second,"principal")).isEqualTo(104700000);
        assertThat(number(second,"balance")).isEqualTo(104700000);
        renew.put("clientRequestId",UUID.randomUUID());
        renew.put("action","RENEW_PRINCIPAL");
        renew.put("date","2025-03-28");
        renew.put("actualInterest",400000);
        renew.put("destinationWalletId",bank);
        status(me,HttpMethod.POST,route,renew,HttpStatus.CONFLICT);
        var third=post(me,"savings/"+second.get("id")+"/close",renew);
        assertThat(number(third,"balance")).isEqualTo(104700000);
        var snap=exchange(me,HttpMethod.GET,"backup",null,com.fasterxml.jackson.databind.node.ObjectNode.class).getBody();
        status(me,HttpMethod.POST,"backup/restore",snap,HttpStatus.NO_CONTENT);
        ((com.fasterxml.jackson.databind.node.ObjectNode)snap.path("transactions").get(0)).put("amount",1);
        status(me,HttpMethod.POST,"backup/restore",snap,HttpStatus.BAD_REQUEST);
        assertThat(rows(me,"wallets").stream().map(w->number(w,"balance"))).containsExactlyInAnyOrder(0L,0L,400000L,104700000L);
        assertThat(number(summary(me,"2025-02-28","2025-03-28"),"income")).isEqualTo(5100000);
    }
}
