package com.nummivio;

import static org.assertj.core.api.Assertions.*;

import com.fasterxml.jackson.databind.*;
import io.zonky.test.db.postgres.embedded.EmbeddedPostgres;
import java.io.IOException;
import java.net.URI;
import java.net.http.*;
import java.util.*;
import java.util.concurrent.*;
import org.junit.jupiter.api.*;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.web.server.LocalServerPort;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.mail.SimpleMailMessage;
import org.springframework.test.annotation.DirtiesContext;
import org.springframework.test.context.*;

@org.springframework.context.annotation.Import(ApiIntegrationTest.TestMail.class)
@DirtiesContext(classMode = DirtiesContext.ClassMode.AFTER_CLASS)
@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT, properties = {
    "app.registration.mode=open", "app.registration.verify-email=true", "spring.mail.host=smtp.example.invalid",
    "app.mail.from=noreply@example.invalid", "app.auth-throttle.enabled=true", "app.auth-throttle.trust-proxy=true"})
class EmailVerificationIntegrationTest {
  static final BlockingQueue<SimpleMailMessage> MAIL = ApiIntegrationTest.TestMail.mail;
  static EmbeddedPostgres pg;
  static int addresses;
  @LocalServerPort int port;
  @Autowired JdbcTemplate db;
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

  @BeforeEach
  void emptyMailbox() {
    MAIL.clear();
  }

  record Reply(int status, JsonNode body) {}

  Reply post(String path, Object body) throws Exception {
    var request = HttpRequest.newBuilder(URI.create("http://127.0.0.1:" + port + "/api/v1/auth/" + path))
        .header("Content-Type", "application/json").header("X-Real-IP", "198.51.100." + ++addresses % 250)
        .POST(HttpRequest.BodyPublishers.ofString(json.writeValueAsString(body))).build();
    var reply = http.send(request, HttpResponse.BodyHandlers.ofString());
    return new Reply(reply.statusCode(), reply.body().isEmpty() ? null : json.readTree(reply.body()));
  }

  static String email() {
    return UUID.randomUUID() + "@example.com";
  }

  String signUp(String email, String password) throws Exception {
    var reply = post("register", Map.of("email", email, "displayName", "Demo", "password", password));
    assertThat(reply.status).isEqualTo(202);
    // Nothing else may be returned: a different shape would reveal registered emails.
    assertThat(json.convertValue(reply.body, Map.class)).containsOnlyKeys("verificationId");
    return reply.body.get("verificationId").asText();
  }

  static SimpleMailMessage mail() throws Exception {
    var message = MAIL.poll(5, TimeUnit.SECONDS);
    assertThat(message).isNotNull();
    return message;
  }

  static String code() throws Exception {
    String code = mail().getText().split("\\n\\n")[1];
    assertThat(code).matches("[0-9]{6}");
    return code;
  }

  Reply confirm(String id, String code) throws Exception {
    return post("verify-email", Map.of("verificationId", id, "code", code));
  }

  int users(String email) {
    return db.queryForObject("select count(*) from users where email=?", Integer.class, email);
  }

  static String wrong(String code) {
    return code.equals("000000") ? "000001" : "000000";
  }

  @Test
  void accountExistsOnlyAfterTheEmailedCode() throws Exception {
    String email = email(), id = signUp(email.toUpperCase(Locale.ROOT), "example-only-password"), code = code();
    assertThat(users(email)).isZero();
    assertThat(post("login", Map.of("email", email, "password", "example-only-password")).status).isEqualTo(401);
    assertThat(confirm(id, wrong(code)).status).isEqualTo(400);
    var session = confirm(id, " " + code + " ");
    assertThat(session.status).isEqualTo(200);
    assertThat(session.body.get("accessToken").asText()).isNotBlank();
    assertThat(session.body.at("/user/email").asText()).isEqualTo(email);
    assertThat(confirm(id, code).status).isEqualTo(400);
    assertThat(users(email)).isEqualTo(1);
    assertThat(post("login", Map.of("email", email, "password", "example-only-password")).status).isEqualTo(200);
  }

  @Test
  void fiveWrongCodesEndTheAttempt() throws Exception {
    String email = email(), id = signUp(email, "example-only-password"), code = code();
    for (int i = 0; i < 5; i++) assertThat(confirm(id, wrong(code)).status).isEqualTo(400);
    assertThat(confirm(id, code).status).isEqualTo(400);
    assertThat(users(email)).isZero();
  }

  @Test
  void expiredAndUnknownCodesAreRefused() throws Exception {
    String email = email(), id = signUp(email, "example-only-password"), code = code();
    db.update("update pending_registrations set expires_at=now()-interval '1 second' where email=?", email);
    var expired = confirm(id, code);
    assertThat(expired.status).isEqualTo(400);
    assertThat(confirm(UUID.randomUUID().toString(), code)).isEqualTo(expired);
    assertThat(users(email)).isZero();
  }

  @Test
  void strangerCannotHijackAnotherPersonsSignUp() throws Exception {
    String email = email();
    String mine = signUp(email, "my-own-example-password"), myCode = code();
    String theirs = signUp(email, "attacker-example-password"), theirCode = code();
    // The owner reads the newest email but confirms their own sign-up.
    if (!theirCode.equals(myCode)) assertThat(confirm(mine, theirCode).status).isEqualTo(400);
    assertThat(confirm(mine, myCode).status).isEqualTo(200);
    assertThat(confirm(theirs, theirCode).status).isEqualTo(400);
    assertThat(post("login", Map.of("email", email, "password", "attacker-example-password")).status).isEqualTo(401);
    assertThat(post("login", Map.of("email", email, "password", "my-own-example-password")).status).isEqualTo(200);
  }

  @Test
  void registeredEmailGetsTheSameAnswerAndADifferentEmail() throws Exception {
    String email = email();
    assertThat(confirm(signUp(email, "example-only-password"), code()).status).isEqualTo(200);
    String id = signUp(email, "other-example-password");
    var notice = mail();
    assertThat(notice.getSubject()).contains("đã có tài khoản");
    assertThat(notice.getText()).doesNotContainPattern("[0-9]{6}");
    assertThat(confirm(id, "000000").status).isEqualTo(400);
    assertThat(post("login", Map.of("email", email, "password", "example-only-password")).status).isEqualTo(200);
  }

  @Test
  void oneMailboxCannotBeFlooded() throws Exception {
    String email = email();
    for (int i = 0; i < 5; i++) signUp(email, "example-only-password");
    assertThat(post("register", Map.of("email", email, "displayName", "Demo", "password", "example-only-password")).status)
        .isEqualTo(429);
  }

  @Test
  void openModeRefusesToStartWithoutSmtp() {
    var open = new com.nummivio.infrastructure.RegistrationPolicy("open", "", "");
    var none = new org.springframework.beans.factory.support.DefaultListableBeanFactory()
        .getBeanProvider(org.springframework.mail.javamail.JavaMailSender.class);
    assertThatThrownBy(() -> new com.nummivio.infrastructure.JdbcRegistration(
        db, null, null, null, open, none, true, "", "")).isInstanceOf(IllegalStateException.class)
        .hasMessageContaining("SMTP");
    var closed = new com.nummivio.infrastructure.RegistrationPolicy("closed", "", "");
    assertThat(new com.nummivio.infrastructure.JdbcRegistration(
        db, null, null, null, closed, none, true, "", "").verifiesEmail()).isFalse();
  }
}
