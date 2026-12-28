package com.nummivio;

import static org.assertj.core.api.Assertions.*;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import io.zonky.test.db.postgres.embedded.EmbeddedPostgres;
import java.io.IOException;
import java.net.URI;
import java.net.http.*;
import java.util.*;
import org.junit.jupiter.api.*;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.web.server.LocalServerPort;
import org.springframework.context.ApplicationContext;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.annotation.DirtiesContext;
import org.springframework.test.context.*;
import org.springframework.test.util.ReflectionTestUtils;

/** Runs with production limits on. X-Real-IP stands in for the proxy, giving each case its own address. */
@DirtiesContext(classMode = DirtiesContext.ClassMode.AFTER_CLASS)
@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT, properties = {
    "app.auth-throttle.enabled=true", "app.auth-throttle.trust-proxy=true", "nummivio.recurring.interval=3600000"})
class AbuseLimitsIntegrationTest {
  static final String PASSWORD = "example-only-password";
  static EmbeddedPostgres pg;
  static int addresses;
  @LocalServerPort int port;
  @Autowired JdbcTemplate db;
  @Autowired ApplicationContext context;
  final HttpClient http = HttpClient.newHttpClient();
  final ObjectMapper json = new ObjectMapper();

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
  }

  @AfterAll
  static void stop() throws IOException {
    if (pg != null) pg.close();
  }

  record Reply(int status, String retryAfter, JsonNode body) {}

  record Account(String email, String token, String refresh, UUID id) {}

  static String address() {
    return "198.51.100." + ++addresses;
  }

  Reply send(String method, String path, Object body, String token, String address) throws Exception {
    var request = HttpRequest.newBuilder(URI.create("http://127.0.0.1:" + port + "/api/v1/" + path))
        .header("Content-Type", "application/json").header("X-Real-IP", address)
        .method(method, body == null ? HttpRequest.BodyPublishers.noBody()
            : HttpRequest.BodyPublishers.ofString(json.writeValueAsString(body)));
    if (token != null) request.header("Authorization", "Bearer " + token);
    var reply = http.send(request.build(), HttpResponse.BodyHandlers.ofString());
    return new Reply(reply.statusCode(), reply.headers().firstValue("Retry-After").orElse(null),
        reply.body().isEmpty() ? null : json.readTree(reply.body()));
  }

  Account account() throws Exception {
    String email = UUID.randomUUID() + "@example.com";
    var reply = send("POST", "auth/register",
        Map.of("email", email, "displayName", "Demo", "password", PASSWORD), null, address());
    assertThat(reply.status).isEqualTo(200);
    return new Account(email, reply.body.get("accessToken").asText(), reply.body.get("refreshToken").asText(),
        UUID.fromString(reply.body.at("/user/id").asText()));
  }

  int login(String email, String password, String address) throws Exception {
    return send("POST", "auth/login", Map.of("email", email, "password", password), null, address).status;
  }

  void limited(Reply reply) {
    assertThat(reply.status).isEqualTo(429);
    assertThat(Long.parseLong(reply.retryAfter)).isPositive();
    assertThat(reply.body.get("code").asText()).isEqualTo("TOO_MANY_REQUESTS");
  }

  @Test
  void guessingIsStoppedPerAccountWithoutLockingTheOwnerOut() throws Exception {
    var owner = account();
    String attacker = address();
    for (int i = 0; i < 8; i++) assertThat(login(owner.email, "wrong-password", attacker)).isEqualTo(401);
    // Even the right password is refused, so a guess cannot be confirmed. Letter case is no bypass.
    limited(send("POST", "auth/login",
        Map.of("email", owner.email.toUpperCase(Locale.ROOT), "password", PASSWORD), null, attacker));
    assertThat(login(owner.email, PASSWORD, address())).isEqualTo(200);
    assertThat(login(account().email, PASSWORD, attacker)).isEqualTo(200);
  }

  @Test
  void unknownEmailsAreLimitedLikeRealOnes() throws Exception {
    String address = address(), email = UUID.randomUUID() + "@example.com";
    for (int i = 0; i < 8; i++) assertThat(login(email, "wrong-password", address)).isEqualTo(401);
    assertThat(login(email, "wrong-password", address)).isEqualTo(429);
  }

  @Test
  void successfulSignInClearsEarlierMistakes() throws Exception {
    var owner = account();
    String address = address();
    for (int round = 0; round < 2; round++) {
      for (int i = 0; i < 7; i++) assertThat(login(owner.email, "wrong-password", address)).isEqualTo(401);
      assertThat(login(owner.email, PASSWORD, address)).isEqualTo(200);
    }
  }

  @Test
  void registrationsAndRecoveryEmailsAreLimited() throws Exception {
    String address = address();
    // Invalid input counts as well and avoids the password hashes.
    for (int i = 0; i < 30; i++)
      assertThat(send("POST", "auth/register", Map.of("email", "bad"), null, address).status).isEqualTo(400);
    limited(send("POST", "auth/register", Map.of("email", "bad"), null, address));
    var email = Map.of("email", UUID.randomUUID() + "@example.com");
    // Recovery is not configured here, so an allowed request answers 503.
    for (int i = 0; i < 5; i++)
      assertThat(send("POST", "auth/forgot-password", email, null, address()).status).isEqualTo(503);
    limited(send("POST", "auth/forgot-password", email, null, address()));
  }

  @Test
  void heavyRequestsAreLimitedPerUserAndLeaveTheRestWorking() throws Exception {
    var owner = account();
    var other = account();
    String address = address();
    for (int i = 0; i < 20; i++)
      assertThat(send("GET", "backup", null, owner.token, address).status).isEqualTo(200);
    limited(send("GET", "backup", null, owner.token, address()));
    assertThat(send("GET", "me", null, owner.token, address).status).isEqualTo(200);
    assertThat(send("GET", "backup", null, other.token, address).status).isEqualTo(200);
    assertThat(send("GET", "backup", null, "forged", address).status).isEqualTo(401);
  }

  @Test
  void oldestSessionsEndPastTheCap() throws Exception {
    var owner = account();
    db.update("update refresh_tokens set expires_at=expires_at-interval '1 day' where user_id=?", owner.id);
    db.update("insert into refresh_tokens select 'filler-'||?||n,?::uuid,now()+interval '29 days 12 hours'"
        + " from generate_series(1,19) n", owner.id.toString(), owner.id.toString());
    assertThat(login(owner.email, PASSWORD, address())).isEqualTo(200);
    assertThat(db.queryForObject("select count(*) from refresh_tokens where user_id=?", Integer.class, owner.id))
        .isEqualTo(20);
    assertThat(send("POST", "auth/refresh", Map.of("refreshToken", owner.refresh), null, address()).status)
        .isEqualTo(401);
  }

  @Test
  void accountQuotasStopNewRowsButNotRetriesOrOtherAccounts() throws Exception {
    var owner = account();
    var other = account();
    String address = address();
    var wallet = Map.of("name", "Cash", "type", "CASH", "openingBalance", 0);
    String id = send("POST", "wallets", wallet, owner.token, address).body.get("id").asText();
    db.update("insert into wallets(id,user_id,name,type,opening_balance)"
        + " select gen_random_uuid(),?,'Filler','CASH',0 from generate_series(1,198)", owner.id);
    assertThat(send("POST", "wallets", wallet, owner.token, address).status).isEqualTo(200);
    var refused = send("POST", "wallets", wallet, owner.token, address);
    assertThat(refused.status).isEqualTo(409);
    assertThat(refused.body.get("message").asText()).contains("giới hạn 200 ví");
    assertThat(send("POST", "wallets", wallet, other.token, address).status).isEqualTo(200);

    db.update("insert into transactions(id,user_id,type,amount,wallet_id,date)"
        + " select gen_random_uuid(),?,'ADJUSTMENT',1,?::uuid,'2026-01-01' from generate_series(1,49999)",
        owner.id, id);
    var entry = new HashMap<String, Object>(Map.of("type", "ADJUSTMENT", "amount", 5, "walletId", id,
        "date", "2026-01-02", "clientRequestId", UUID.randomUUID().toString()));
    var saved = send("POST", "transactions", entry, owner.token, address);
    assertThat(saved.status).isEqualTo(200);
    assertThat(send("POST", "transactions", entry, owner.token, address).body.get("id")).isEqualTo(saved.body.get("id"));
    entry.put("clientRequestId", UUID.randomUUID().toString());
    assertThat(send("POST", "transactions", entry, owner.token, address).status).isEqualTo(409);
    entry.put("amount", 6);
    assertThat(send("PATCH", "transactions/" + saved.body.get("id").asText(), entry, owner.token, address).status)
        .isEqualTo(200);
  }

  @Test
  void oversizedRestoreKeepsTheCurrentLedger() throws Exception {
    var owner = account();
    String address = address();
    send("POST", "wallets", Map.of("name", "Keep", "type", "CASH", "openingBalance", 7), owner.token, address);
    var snapshot = (com.fasterxml.jackson.databind.node.ObjectNode) send("GET", "backup", null, owner.token, address).body;
    var tags = snapshot.putArray("tags");
    for (int i = 0; i < 1001; i++) tags.addObject().put("id", UUID.randomUUID().toString()).put("name", "Tag " + i);
    assertThat(send("POST", "backup/restore", snapshot, owner.token, address).status).isEqualTo(409);
    assertThat(send("GET", "wallets", null, owner.token, address).body.get(0).get("balance").asInt()).isEqualTo(7);
  }

  @Test
  void oneAccountCannotDelayRecurringEntriesOfOthers() throws Exception {
    var noisy = account();
    var quiet = account();
    String address = address();
    for (var owner : List.of(noisy, quiet)) {
      String wallet = send("POST", "wallets", Map.of("name", "Cash", "type", "CASH", "openingBalance", 0),
          owner.token, address).body.get("id").asText();
      String template = json.writeValueAsString(
          Map.of("type", "ADJUSTMENT", "amount", 1, "walletId", wallet, "date", "2026-01-01"));
      boolean first = owner == noisy;
      db.update("insert into recurring(user_id,template,frequency,next_date,active,anchor_day)"
          + " select ?,?::jsonb,'WEEKLY',?::date,true,1 from generate_series(1,?)",
          owner.id, template, first ? "2000-01-01" : "2026-01-01", first ? 200 : 1);
    }
    Class<?> scheduler = Class.forName("com.nummivio.features.RecurringScheduler");
    ReflectionTestUtils.invokeMethod(context.getBean(scheduler), "tick");
    assertThat(db.queryForObject("select count(*) from transactions where user_id=?", Integer.class, quiet.id))
        .isEqualTo(1);
  }
}
