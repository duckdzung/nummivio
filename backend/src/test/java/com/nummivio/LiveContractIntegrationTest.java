package com.nummivio;

import static org.assertj.core.api.Assertions.*;
import io.zonky.test.db.postgres.embedded.EmbeddedPostgres;
import java.io.IOException;
import java.nio.file.Path;
import java.nio.file.Files;
import java.util.concurrent.TimeUnit;
import org.junit.jupiter.api.*;
import org.junit.jupiter.api.condition.EnabledIfSystemProperty;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.web.server.LocalServerPort;
import org.springframework.test.context.*;

@EnabledIfSystemProperty(named="nummivio.mobileContract",matches="true")
@ActiveProfiles("prod")
@org.springframework.test.annotation.DirtiesContext(classMode=org.springframework.test.annotation.DirtiesContext.ClassMode.AFTER_CLASS)
@SpringBootTest(webEnvironment=SpringBootTest.WebEnvironment.RANDOM_PORT,properties={"NUMMIVIO_SECRETS_DIR=./target/prod-test-secrets/"})
class LiveContractIntegrationTest {
 static EmbeddedPostgres pg;
 static final String INVITE="test-only-invite-never-deploy-125758";
 static {
  try {
   var dir=Files.createDirectories(Path.of("target","prod-test-secrets"));
   Files.writeString(dir.resolve("spring.datasource.password"),"");
   Files.writeString(dir.resolve("app.jwt-secret"),"test-only-very-long-signing-secret-xyz");
   Files.writeString(dir.resolve("app.registration.invite-code"),INVITE);
   Files.writeString(dir.resolve("spring.mail.password"),"");
  } catch(IOException e){throw new ExceptionInInitializerError(e);}
 }
 @DynamicPropertySource
 static void config(DynamicPropertyRegistry r) throws IOException {
  pg=EmbeddedPostgres.builder().setServerConfig("unix_socket_directories","").start();
  r.add("spring.datasource.url",()->pg.getJdbcUrl("postgres","postgres"));
  r.add("spring.datasource.username",()->"postgres");
  r.add("app.updates.directory",()->"target/test-no-app-updates");
  r.add("management.otlp.metrics.export.enabled",()->false);
  r.add("management.tracing.enabled",()->false);
 }
 @AfterAll static void stop() throws IOException {if(pg!=null)pg.close();}
 @LocalServerPort int port;
 @Test void protectedEndpointsRejectAnonymousAndForgedBearer() throws Exception {
  var client = java.net.http.HttpClient.newHttpClient();
  for (String route : java.util.List.of("/api/v1/transactions", "/api/v1/transactions/",
      "/api/v1/wallets", "/api/v1/backup", "/api/v1/me", "/api/v1/app-updates/android", "/api/v1/app-updates/android/100002/apk", "/actuator/env")) {
    var request = java.net.http.HttpRequest.newBuilder(java.net.URI.create("http://127.0.0.1:"+port+route)).GET();
    var unauth = client.send(request.build(), java.net.http.HttpResponse.BodyHandlers.discarding());
    if (route.endsWith("/") || route.startsWith("/actuator/")) assertThat(unauth.statusCode()).isIn(401,403,404);
    else assertThat(unauth.statusCode()).isIn(401,403);
    assertThat(unauth.headers().firstValue("set-cookie")).isEmpty();
    var invalid = client.send(request.header("Authorization","Bearer invalid-fixture-token").build(), java.net.http.HttpResponse.BodyHandlers.discarding());
    if (route.endsWith("/") || route.startsWith("/actuator/")) assertThat(invalid.statusCode()).isIn(401,403,404);
    else assertThat(invalid.statusCode()).isIn(401,403);
  }
 }
 @Test void exactMobileApiClientAgainstDisposableBackend() throws Exception {
  var script=Path.of("..","mobile","tests","live-contract-smoke.cjs").toAbsolutePath();
  var pb=new ProcessBuilder("node",script.toString()).inheritIO();
  pb.environment().put("EXPO_PUBLIC_API_URL","http://127.0.0.1:"+port);
  pb.environment().put("NUMMIVIO_TEST_FIXTURE","1");
  pb.environment().put("NUMMIVIO_TEST_INVITE",INVITE);
  var process=pb.start();
  if(!process.waitFor(90,TimeUnit.SECONDS)){process.destroyForcibly();fail("Mobile contract timed out");}
  assertThat(process.exitValue()).isZero();
 }
}
