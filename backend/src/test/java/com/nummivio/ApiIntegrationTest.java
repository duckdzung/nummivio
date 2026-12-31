package com.nummivio;

import static org.assertj.core.api.Assertions.*;

import io.zonky.test.db.postgres.embedded.EmbeddedPostgres;
import java.io.IOException;
import java.time.LocalDate;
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

@org.springframework.context.annotation.Import(ApiIntegrationTest.TestMail.class)
@org.springframework.test.annotation.DirtiesContext(classMode=org.springframework.test.annotation.DirtiesContext.ClassMode.AFTER_CLASS)
@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT)
class ApiIntegrationTest {
  static EmbeddedPostgres pg;

  @DynamicPropertySource
  static void config(DynamicPropertyRegistry r) throws IOException {
    pg = EmbeddedPostgres.builder().setServerConfig("unix_socket_directories", "").start();
    r.add("spring.datasource.url", () -> pg.getJdbcUrl("postgres", "postgres"));
    r.add("spring.datasource.username", () -> "postgres");
    r.add("spring.datasource.password", () -> "");
    r.add("app.jwt-secret", () -> "test-only-not-deployable-secret-987654321");
    r.add("management.otlp.metrics.export.enabled", () -> false);
    r.add("management.tracing.enabled", () -> false);
    r.add("management.opentelemetry.enabled", () -> false);
    r.add("app.password-reset.enabled", () -> true);
    r.add("app.mail.from", () -> "noreply@example.invalid");
  }

  @AfterAll
  static void stop() throws IOException {
    if (pg != null) pg.close();
  }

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

  ResponseEntity<Map> post(String route, Object data, String token) {
    return http.exchange("/api/v1/" + route, HttpMethod.POST, entity(data, token), Map.class);
  }

  HttpEntity<?> entity(Object data, String token) {
    var h = new HttpHeaders();
    if (token != null) h.setBearerAuth(token);
    return new HttpEntity<>(data, h);
  }

  Map account() {
    return post(
            "auth/register",
            Map.of(
                "email",
                UUID.randomUUID() + "@example.com",
                "displayName",
                "Demo",
                "password",
                "example-only-password"),
            null)
        .getBody();
  }

  String wallet(String token, String name, int amount) {
    return post("wallets", Map.of("name", name, "type", "CASH", "openingBalance", amount), token)
        .getBody()
        .get("id")
        .toString();
  }

  @Test
  void transferBalancesIdempotencyAndIsolation() {
    Map a = account(), b = account();
    String token = (String) a.get("accessToken"),
        other = (String) b.get("accessToken"),
        source = wallet(token, "Tiền mặt", 500),
        target = wallet(token, "Tiết kiệm", 200),
        foreign = wallet(other, "Private", 100);
    var data =
        new HashMap<String, Object>(
            Map.of(
                "walletId",
                source,
                "toWalletId",
                target,
                "type",
                "TRANSFER",
                "amount",
                125,
                "date",
                LocalDate.now().toString(),
                "clientRequestId",
                UUID.randomUUID().toString()));
    var first = post("transactions", data, token);
    assertThat(first.getStatusCode().is2xxSuccessful()).as(first.toString()).isTrue();
    assertThat(post("transactions", data, token).getBody().get("id"))
        .isEqualTo(first.getBody().get("id"));
    var wallets =
        http.exchange("/api/v1/wallets", HttpMethod.GET, entity(null, token), List.class).getBody();
    assertThat(wallets.stream().map(x -> ((Map) x).get("balance")).toList())
        .containsExactlyInAnyOrder(375, 325);
    data.put("toWalletId", foreign);
    data.put("clientRequestId", UUID.randomUUID());
    assertThat(post("transactions", data, token).getStatusCode()).isEqualTo(HttpStatus.BAD_REQUEST);
    assertThat(
            http.exchange(
                    "/api/v1/transactions/" + first.getBody().get("id"),
                    HttpMethod.GET,
                    entity(null, other),
                    Map.class)
                .getStatusCode())
        .isEqualTo(HttpStatus.NOT_FOUND);
  }

  @Test
  void rotationAndLogout() {
    var a = account();
    var r = post("auth/refresh", Map.of("refreshToken", a.get("refreshToken")), null);
    assertThat(r.getStatusCode()).isEqualTo(HttpStatus.OK);
    assertThat(
            post("auth/refresh", Map.of("refreshToken", a.get("refreshToken")), null)
                .getStatusCode())
        .isEqualTo(HttpStatus.UNAUTHORIZED);
    var token = Map.of("refreshToken", r.getBody().get("refreshToken"));
    assertThat(post("auth/logout", token, null).getStatusCode()).isEqualTo(HttpStatus.NO_CONTENT);
    assertThat(post("auth/refresh", token, null).getStatusCode())
        .isEqualTo(HttpStatus.UNAUTHORIZED);
  }

  @Test
  void deletingAccountRemovesLedgerAndDependentRows() {
    var a = account();
    var token = (String) a.get("accessToken");
    var w = wallet(token, "Cash", 250);
    var c =
        post("categories", Map.of("name", "Food", "type", "EXPENSE"), token).getBody().get("id");
    var tag = post("tags", Map.of("name", "Lunch"), token).getBody().get("id");
    assertThat(
            post(
                    "transactions",
                    Map.of(
                        "type",
                        "EXPENSE",
                        "amount",
                        50,
                        "walletId",
                        w,
                        "categoryId",
                        c,
                        "date",
                        "2026-12-25",
                        "tagIds",
                        List.of(tag)),
                    token)
                .getStatusCode()
                .is2xxSuccessful())
        .isTrue();
    assertThat(
            post("budget-plans",
                    Map.of("categoryIds", List.of(c), "month", "2026-12", "limit", 1000, "name", "Décembre", "icon", "gift"),
                    token)
                .getStatusCode()
                .is2xxSuccessful())
        .isTrue();
    assertThat(
            http.exchange("/api/v1/me", HttpMethod.DELETE, entity(null, token), Void.class)
                .getStatusCode())
        .isEqualTo(HttpStatus.NO_CONTENT);
    assertThat(
            post("auth/refresh", Map.of("refreshToken", a.get("refreshToken")), null)
                .getStatusCode())
        .isEqualTo(HttpStatus.UNAUTHORIZED);
  }

  @org.springframework.boot.test.context.TestConfiguration
  static class TestMail {
    static final java.util.concurrent.BlockingQueue<org.springframework.mail.SimpleMailMessage>
        mail = new java.util.concurrent.LinkedBlockingQueue<>();

    @org.springframework.context.annotation.Bean
    org.springframework.mail.javamail.JavaMailSender sender() {
      return new org.springframework.mail.javamail.JavaMailSenderImpl() {
        @Override
        public void send(org.springframework.mail.SimpleMailMessage... messages) {
          for (var m : messages) mail.add(m);
        }
      };
    }
  }

  @Test
  void oneUseRecoveryRevokesSessions() throws Exception {
    var a = account();
    String email = (String) ((Map) a.get("user")).get("email");
    assertThat(
            post("auth/forgot-password", Map.of("email", "nobody@example.invalid"), null)
                .getStatusCode())
        .isEqualTo(HttpStatus.ACCEPTED);
    assertThat(post("auth/forgot-password", Map.of("email", email), null).getStatusCode())
        .isEqualTo(HttpStatus.ACCEPTED);
    var msg = TestMail.mail.poll(5, java.util.concurrent.TimeUnit.SECONDS);
    assertThat(msg).isNotNull();
    String code = msg.getText().split("\\n\\n")[1];
    var data = Map.of("token", code, "newPassword", "changed-example-password");
    assertThat(post("auth/reset-password", data, null).getStatusCode())
        .isEqualTo(HttpStatus.NO_CONTENT);
    assertThat(post("auth/reset-password", data, null).getStatusCode())
        .isEqualTo(HttpStatus.BAD_REQUEST);
    assertThat(
            post("auth/refresh", Map.of("refreshToken", a.get("refreshToken")), null)
                .getStatusCode())
        .isEqualTo(HttpStatus.UNAUTHORIZED);
    assertThat(
            http.exchange(
                    "/api/v1/me",
                    HttpMethod.GET,
                    entity(null, (String) a.get("accessToken")),
                    Map.class)
                .getStatusCode())
        .isEqualTo(HttpStatus.UNAUTHORIZED);
    assertThat(
            post("auth/login", Map.of("email", email, "password", data.get("newPassword")), null)
                .getStatusCode())
        .isEqualTo(HttpStatus.OK);
  }

  @Test
  void backupRestoresAtomicallyAndNeverTouchesOtherOwner() {
    String owner = (String) account().get("accessToken"),
        other = (String) account().get("accessToken");
    String wallet = wallet(owner, "First", 100);
    String foreign = wallet(other, "Private", 777);
    assertThat(
            post(
                    "transactions",
                    Map.of(
                        "type",
                        "ADJUSTMENT",
                        "amount",
                        -15,
                        "date",
                        "2026-12-25",
                        "walletId",
                        wallet),
                    owner)
                .getStatusCode()
                .is2xxSuccessful())
        .isTrue();
    var snapshot =
        http.exchange("/api/v1/backup", HttpMethod.GET, entity(null, owner), Map.class).getBody();
    assertThat((List) snapshot.get("wallets")).hasSize(1);
    wallet(owner, "Created after backup", 50);
    assertThat(post("backup/restore", snapshot, owner).getStatusCode())
        .isEqualTo(HttpStatus.NO_CONTENT);
    var restored =
        http.exchange("/api/v1/wallets", HttpMethod.GET, entity(null, owner), List.class).getBody();
    assertThat(restored).hasSize(1);
    assertThat(((Map) restored.get(0)).get("balance")).isEqualTo(85);
    ((Map) ((List) snapshot.get("transactions")).get(0)).put("walletId", foreign);
    assertThat(post("backup/restore", snapshot, owner).getStatusCode())
        .isEqualTo(HttpStatus.BAD_REQUEST);
    assertThat(
            http.exchange("/api/v1/wallets", HttpMethod.GET, entity(null, owner), List.class)
                .getBody())
        .isEqualTo(restored);
    var others =
        http.exchange("/api/v1/wallets", HttpMethod.GET, entity(null, other), List.class).getBody();
    assertThat(others).hasSize(1);
    assertThat(((Map) others.get(0)).get("balance")).isEqualTo(777);
  }

  @Test
  void concurrentMobileRetriesCreateOnlyOneEntry() throws Exception {
    String token = (String) account().get("accessToken");
    String w = wallet(token, "Wallet", 0);
    var request =
        Map.of(
            "type",
            "ADJUSTMENT",
            "amount",
            100,
            "walletId",
            w,
            "date",
            "2026-12-25",
            "clientRequestId",
            UUID.randomUUID().toString());
    var gate = new java.util.concurrent.CountDownLatch(1);
    try (var workers = java.util.concurrent.Executors.newFixedThreadPool(3)) {
      var futures = new ArrayList<java.util.concurrent.Future<Object>>();
      for (int i = 0; i < 3; i++)
        futures.add(
            workers.submit(
                () -> {
                  gate.await();
                  return post("transactions", request, token).getBody().get("id");
                }));
      gate.countDown();
      var ids = new HashSet<Object>();
      for (var result : futures) ids.add(result.get(8, java.util.concurrent.TimeUnit.SECONDS));
      assertThat(ids).hasSize(1).doesNotContainNull();
    }
    var wallets =
        http.exchange("/api/v1/wallets", HttpMethod.GET, entity(null, token), List.class).getBody();
    assertThat(((Map) wallets.get(0)).get("balance")).isEqualTo(100);
  }
}
