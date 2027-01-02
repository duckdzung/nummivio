package com.nummivio.mcp;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.client.ExpectedCount.manyTimes;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.requestTo;
import static org.springframework.test.web.client.response.MockRestResponseCreators.withServiceUnavailable;
import static org.springframework.test.web.client.response.MockRestResponseCreators.withSuccess;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.nummivio.infrastructure.TokenCleanup;
import io.zonky.test.db.postgres.embedded.EmbeddedPostgres;
import java.io.IOException;
import java.net.CookieManager;
import java.net.URI;
import java.net.URLDecoder;
import java.net.URLEncoder;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.time.Duration;
import java.util.Base64;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import java.util.concurrent.TimeUnit;
import java.util.regex.Pattern;
import java.util.stream.Collectors;
import org.junit.jupiter.api.AfterAll;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.context.TestConfiguration;
import org.springframework.boot.test.web.server.LocalServerPort;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Primary;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.oauth2.core.AuthorizationGrantType;
import org.springframework.security.oauth2.server.authorization.client.JdbcRegisteredClientRepository;
import org.springframework.test.annotation.DirtiesContext;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.test.web.client.MockRestServiceServer;
import org.springframework.web.client.RestClient;

@DirtiesContext
@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT, properties = {
    "app.mcp.enabled=true", "app.mcp.origin=http://127.0.0.1",
    "app.jwt-secret=test-only-not-deployable-secret-987654321",
    "management.otlp.metrics.export.enabled=false", "management.tracing.enabled=false",
    "management.opentelemetry.enabled=false"
})
class McpIntegrationTest {
  private static final String ORIGIN = "http://127.0.0.1";
  private static final String RESOURCE = ORIGIN + "/mcp";
  private static final String CLIENT = "https://client.example.com/client.json";
  private static final String CALLBACK = "http://127.0.0.1:8876/callback";
  private static final String CHATGPT_CLIENT = "https://chatgpt.com/oauth/client.json";
  private static final String CHATGPT_CALLBACK = "https://chatgpt.com/connector_platform_oauth_redirect";
  private static final String PASSWORD = "example-only-password";
  private static final String VERIFIER = "independent-oauth-integration-test-pkce-verifier-1";
  private static EmbeddedPostgres postgres;

  @LocalServerPort int port;
  @Autowired ObjectMapper json;
  @Autowired JdbcTemplate db;
  @Autowired TokenCleanup cleanup;
  private final HttpClient http = HttpClient.newHttpClient();

  @TestConfiguration(proxyBeanMethods = false)
  static class ClientMetadata {
    @Bean
    @Primary
    McpClients fixtureClients(JdbcTemplate db, ObjectMapper json) {
      var http = RestClient.builder();
      var metadata = MockRestServiceServer.bindTo(http).ignoreExpectOrder(true).build();
      metadata.expect(requestTo(CLIENT))
          .andRespond(withSuccess("""
              {"client_id":"%s","client_name":"E2E client","token_endpoint_auth_method":"none",
               "redirect_uris":["http://127.0.0.1/callback"]}
              """.formatted(CLIENT), MediaType.APPLICATION_JSON));
      metadata.expect(manyTimes(), requestTo(CHATGPT_CLIENT)).andRespond(withServiceUnavailable());
      return new McpClients(new JdbcRegisteredClientRepository(db), Set.of("client.example.com", "chatgpt.com"),
          json, http.build());
    }
  }

  @DynamicPropertySource
  static void database(DynamicPropertyRegistry registry) throws IOException {
    postgres = EmbeddedPostgres.builder().setServerConfig("unix_socket_directories", "").start();
    registry.add("spring.datasource.url", () -> postgres.getJdbcUrl("postgres", "postgres"));
    registry.add("spring.datasource.username", () -> "postgres");
    registry.add("spring.datasource.password", () -> "");
  }

  @AfterAll
  static void stopDatabase() throws IOException {
    if (postgres != null) postgres.close();
  }

  @Test
  void connectsAndCallsToolsUsingSeparateRevocableAccountGrants() throws Exception {
    var challenge = send(http, request("/mcp").GET());
    assertThat(challenge.statusCode()).isEqualTo(401);
    assertThat(challenge.headers().firstValue("WWW-Authenticate"))
        .hasValueSatisfying(header -> assertThat(header).contains(ORIGIN + McpSecurity.METADATA));
    var resource = get(http, McpSecurity.METADATA);
    assertThat(resource.path("resource").asText()).isEqualTo(RESOURCE);
    assertThat(resource.path("scopes_supported").toString()).doesNotContain(McpClients.OFFLINE_ACCESS);
    var metadata = get(http, "/.well-known/oauth-authorization-server");
    assertThat(metadata.path("client_id_metadata_document_supported").asBoolean()).isTrue();
    assertThat(metadata.path("scopes_supported").toString()).contains(McpClients.OFFLINE_ACCESS);
    assertThat(metadata.path("grant_types_supported").toString()).contains("\"refresh_token\"");

    var alice = "alice@example.com";
    var bob = "bob@example.com";
    var aliceSession = register(alice);
    register(bob);
    var replayed = authorize(alice, true);
    assertThat(send(http, form("/oauth2/token", replayed.exchange())).statusCode()).isEqualTo(400);
    assertThat(send(http, request("/mcp").header("Authorization", "Bearer " + replayed.token()).GET())
        .statusCode()).isEqualTo(401);
    assertRefreshError(refresh(replayed), "invalid_grant");
    var writer = authorize(alice, true);
    var reader = authorize(bob, false);
    assertThat(send(http, request("/api/v1/me").header("Authorization", "Bearer " + writer.token()).GET())
        .statusCode()).isEqualTo(401);
    assertThat(send(http, request("/mcp").header("Authorization", "Bearer " + aliceSession).GET())
        .statusCode()).isEqualTo(401);
    assertThat(send(http, request("/mcp").header("Authorization", "Bearer " + writer.token())
        .header("Origin", "https://example.invalid").GET()).statusCode()).isEqualTo(403);

    var initialized = rpc(writer.token(), "initialize",
        Map.of("protocolVersion", "2025-11-25", "capabilities", Map.of(), "clientInfo", Map.of("name", "e2e", "version", "1")));
    assertThat(initialized.path("result").path("protocolVersion").asText()).isEqualTo("2025-11-25");
    var writerTools = rpc(writer.token(), "tools/list", Map.of()).path("result").path("tools");
    assertThat(writerTools.size()).isEqualTo(40);
    var readerTools = rpc(reader.token(), "tools/list", Map.of()).path("result").path("tools");
    assertThat(readerTools.size()).isLessThan(writerTools.size()).isPositive();
    for (var tool : readerTools) assertThat(tool.path("annotations").path("readOnlyHint").asBoolean()).isTrue();

    Map<String, Object> walletInput = Map.of("body", Map.of("name", "E2E Cash", "type", "CASH", "openingBalance", 200000));
    var blocked = call(reader.token(), "create_wallet", walletInput);
    assertThat(blocked.path("isError").asBoolean()).isTrue();
    var wallet = contents(call(writer.token(), "create_wallet", walletInput)).path("id").asText();
    assertThat(UUID.fromString(wallet)).isNotNull();
    var open = Map.<String,Object>of("body", Map.of("name","Test","bankName","Bank","principal",100000,
        "rateBps",400,"termMonths",12,"startDate","2024-01-01","existing",false,
        "sourceWalletId",wallet,"clientRequestId",UUID.randomUUID().toString()));
    assertThat(call(reader.token(),"open_savings",open).path("isError").asBoolean()).isTrue();
    var term = contents(call(writer.token(),"open_savings",open));
    assertThat(term.path("balance").asInt()).isEqualTo(100000);
    var settled = contents(call(writer.token(),"close_savings",Map.of("id",term.path("id").asText(),
        "body",Map.of("action","SETTLE","date","2024-02-01","actualInterest",0,
            "destinationWalletId",wallet,"clientRequestId",UUID.randomUUID().toString()))));
    assertThat(settled.path("archived").asBoolean()).isTrue();
    assertThat(contents(call(reader.token(), "list_wallets", Map.of())).size()).isZero();
    assertThat(contents(call(writer.token(), "get_profile", Map.of())).path("email").asText()).isEqualTo(alice);

    var goal = contents(call(writer.token(), "create_goal", Map.of("body", Map.of(
        "name", "Trip", "targetAmount", 5000, "targetDate", "2027-04-01"))));
    var goalId = goal.path("id").asText();
    var saved = contents(call(writer.token(), "add_contribution", Map.of(
        "goalId", goalId, "body", Map.of("amount", 1000, "date", "2027-01-01"))));
    assertThat(saved.path("savedAmount").asInt()).isEqualTo(1000);
    var query = Map.<String, Object>of("goalId", goalId);
    var denied = call(reader.token(), "list_contributions", query);
    assertThat(denied.path("isError").asBoolean()).isTrue();
    assertThat(denied.path("content").get(0).path("text").asText()).contains("404: Not found");
    var contributions = contents(call(writer.token(), "list_contributions", query));
    var contributionId = contributions.get(0).path("id").asText();
    contents(call(writer.token(), "delete_contribution",
        Map.of("goalId", goalId, "contributionId", contributionId)));
    assertThat(contents(call(writer.token(), "list_contributions", query)).size()).isZero();

    var entry = Map.of("type", "ADJUSTMENT", "amount", -12000, "walletId", wallet,
        "date", "2027-01-01", "clientRequestId", UUID.randomUUID().toString());
    var first = contents(call(writer.token(), "create_transaction", Map.of("body", entry)));
    assertThat(first.path("amount").asInt()).isEqualTo(-12000);
    assertThat(contents(call(writer.token(), "create_transaction", Map.of("body", entry)))
        .path("id").asText()).isEqualTo(first.path("id").asText());
    assertThat(call(reader.token(), "get_transaction", Map.of("id", first.path("id").asText()))
        .path("isError").asBoolean()).isTrue();
    var handoff = call(writer.token(), "restore_backup", Map.of());
    assertThat(handoff.path("content").get(0).path("text").asText()).contains("preview", "confirm");
    assertThat(contents(call(writer.token(), "list_transactions", Map.of("from", "2027-01-01"))).size()).isEqualTo(1);
    var anchor = contents(call(writer.token(), "create_transaction", Map.of("body", Map.of(
        "type", "ADJUSTMENT", "amount", 500, "walletId", wallet, "date", "2027-01-01",
        "clientRequestId", UUID.randomUUID().toString()))));
    var move = Map.of("id", first.path("id").asText(), "body",
        Map.of("anchorId", anchor.path("id").asText(), "placement", "BEFORE"));
    assertThat(call(reader.token(), "move_transaction", move).path("isError").asBoolean()).isTrue();
    var ordered = contents(call(writer.token(), "move_transaction", move));
    assertThat(ordered.get(0).path("id").asText()).isEqualTo(first.path("id").asText());
    assertThat(ordered.get(1).path("id").asText()).isEqualTo(anchor.path("id").asText());

    var modern = send(http, request("/mcp").header("Authorization", "Bearer " + writer.token())
        .header("Accept", "application/json, text/event-stream").header("Content-Type", "application/json")
        .header("Mcp-Protocol-Version", "2026-07-28").header("Mcp-Method", "tools/list")
        .POST(HttpRequest.BodyPublishers.ofString("""
            {"jsonrpc":"2.0","id":2,"method":"tools/list","params":{"_meta":{
              "io.modelcontextprotocol/protocolVersion":"2026-07-28",
              "io.modelcontextprotocol/clientCapabilities":{}}}}
            """)));
    assertThat(modern.statusCode()).as(modern.body()).isEqualTo(200);
    assertThat(json.readTree(modern.body()).path("result").path("tools").size()).isEqualTo(40);

    var page = send(writer.browser(), request("/mcp/connections").GET());
    assertThat(page.body()).contains("E2E client");
    var clientId = hidden(page.body(), "client");
    assertThat(send(writer.browser(), form("/mcp/connections", Map.of("client", clientId))).statusCode())
        .isEqualTo(403);
    assertThat(send(writer.browser(), form("/mcp/connections",
        Map.of("client", clientId, "_csrf", hidden(page.body(), "_csrf")))).statusCode()).isEqualTo(302);
    assertThat(send(http, request("/mcp").header("Authorization", "Bearer " + writer.token()).GET())
        .statusCode()).isEqualTo(401);
    assertThat(contents(call(reader.token(), "get_profile", Map.of())).path("email").asText()).isEqualTo(bob);
  }

  @Test
  void connectsChatGptWhenItsMetadataIsUnavailable() throws Exception {
    var email = "chatgpt-fixture@example.com";
    register(email);
    var cached = McpClients.publicClient("cached-chatgpt", CHATGPT_CLIENT, "ChatGPT")
        .redirectUri(CHATGPT_CALLBACK)
        .authorizationGrantTypes(types -> types.remove(AuthorizationGrantType.REFRESH_TOKEN))
        .scopes(scopes -> scopes.remove(McpClients.OFFLINE_ACCESS))
        .build();
    new JdbcRegisteredClientRepository(db).save(cached);
    var grant = authorize(email, false, CHATGPT_CLIENT, CHATGPT_CALLBACK, "ChatGPT", true);
    assertThat(scopeSet(grant.tokens())).containsExactlyInAnyOrder(McpClients.READ, McpClients.OFFLINE_ACCESS);
    assertRefreshError(refresh(grant, Map.of("scope", McpClients.WRITE)), "invalid_scope");
    var renewed = tokens(send(http, refresh(grant, Map.of("scope", grant.tokens().path("scope").asText()))));
    assertThat(contents(call(access(renewed), "get_profile", Map.of())).path("email").asText()).isEqualTo(email);
  }

  @Test
  void renewsAfterAccessExpiresAndKeepsOnlyTheGrantedPermissions() throws Exception {
    var email = "renew@example.com";
    register(email);
    var grant = authorize(email, true);
    var id = authorizationId(grant);
    db.update("""
        update oauth2_authorization set access_token_issued_at=now()-interval '2 hours',
            access_token_expires_at=now()-interval '1 hour',
            refresh_token_issued_at=now()-interval '25 days',
            refresh_token_expires_at=now()+interval '5 days' where id=?
        """, id);
    assertMcpUnauthorized(grant.token());
    cleanup.purgeExpired();
    assertThat(send(grant.browser(), request("/mcp/connections").GET()).body()).contains("E2E client");
    assertRefreshError(refresh(grant, Map.of("resource", RESOURCE + "/wrong")), "invalid_target");
    assertRefreshError(refresh(grant, Map.of("client_id", CHATGPT_CLIENT)), "invalid_grant");
    assertRefreshError(refresh(grant, Map.of("scope", "ungranted")), "invalid_scope");
    assertRefreshError(refresh(grant, Map.of("refresh_token", grant.token())), "invalid_grant");
    assertRefreshError(form("/oauth2/token", Map.of("grant_type", "refresh_token",
        "refresh_token", refreshValue(grant.tokens()))), "invalid_request");
    assertRefreshError(form("/oauth2/token", encode(refreshFields(grant.tokens(), CLIENT))
        + "&client_id=" + CLIENT), "invalid_request");
    assertRefreshError(form("/oauth2/token", encode(refreshFields(grant.tokens(), CLIENT))
        + "&refresh_token=" + refreshValue(grant.tokens())), "invalid_request");
    assertThat(db.queryForObject("select count(*) from mcp_used_refresh_tokens where authorization_id=?",
        Integer.class, id)).isZero();

    var narrowed = tokens(send(http, refresh(grant, Map.of("scope", McpClients.READ, "resource", RESOURCE))));
    assertThat(access(narrowed)).isNotEqualTo(grant.token());
    assertThat(refreshValue(narrowed)).isNotEqualTo(refreshValue(grant.tokens()));
    assertThat(scopeSet(narrowed)).containsExactly(McpClients.READ);
    assertThirtyDayExpiry(refreshValue(narrowed));
    assertThat(contents(call(access(narrowed), "get_profile", Map.of())).path("email").asText()).isEqualTo(email);
    assertThat(call(access(narrowed), "create_wallet", Map.of("body",
        Map.of("name", "Blocked", "type", "CASH", "openingBalance", 0))).path("isError").asBoolean()).isTrue();
    var full = tokens(send(http, form("/oauth2/token", refreshFields(narrowed, CLIENT))));
    assertThat(scopeSet(full)).containsExactlyInAnyOrder(McpClients.READ, McpClients.WRITE);
    assertMcpUnauthorized(access(narrowed));
    assertThat(contents(call(access(full), "create_wallet", Map.of("body",
        Map.of("name", "Allowed", "type", "CASH", "openingBalance", 0)))).path("id").asText()).isNotBlank();

    assertRefreshError(refresh(grant, Map.of("client_id", CHATGPT_CLIENT)), "invalid_grant");
    assertThat(contents(call(access(full), "get_profile", Map.of())).path("email").asText()).isEqualTo(email);
    assertRefreshError(refresh(grant), "invalid_grant");
    assertMcpUnauthorized(access(full));
    assertRefreshError(form("/oauth2/token", refreshFields(full, CLIENT)), "invalid_grant");
    assertGrantRemoved(id);
  }

  @Test
  void revokesTheGrantWhenTwoRequestsUseTheSameRefreshToken() throws Exception {
    var email = "concurrent-refresh@example.com";
    register(email);
    var grant = authorize(email, false);
    var separateGrant = authorize(email, false);
    var id = authorizationId(grant);
    var first = http.sendAsync(refresh(grant).build(), HttpResponse.BodyHandlers.ofString());
    var second = http.sendAsync(refresh(grant).build(), HttpResponse.BodyHandlers.ofString());
    var responses = List.of(first.get(10, TimeUnit.SECONDS), second.get(10, TimeUnit.SECONDS));
    assertThat(responses).extracting(HttpResponse::statusCode).containsExactlyInAnyOrder(200, 400);
    var issued = tokens(responses.stream().filter(response -> response.statusCode() == 200).findFirst().orElseThrow());
    var rejected = responses.stream().filter(response -> response.statusCode() == 400).findFirst().orElseThrow();
    assertThat(json.readTree(rejected.body()).path("error").asText()).isEqualTo("invalid_grant");
    assertMcpUnauthorized(access(issued));
    assertRefreshError(form("/oauth2/token", refreshFields(issued, CLIENT)), "invalid_grant");
    assertGrantRemoved(id);
    assertThat(contents(call(separateGrant.token(), "get_profile", Map.of())).path("email").asText()).isEqualTo(email);
  }

  @Test
  void keepsRenewableConnectionsRevocableAndPurgesExpiredGrants() throws Exception {
    var email = "disconnect@example.com";
    register(email);
    var grant = authorize(email, false);
    var initial = tokens(send(http, refresh(grant)));
    var id = authorizationId(grant);
    db.update("""
        update oauth2_authorization set access_token_issued_at=now()-interval '2 hours',
          access_token_expires_at=now()-interval '1 hour' where id=?
        """, id);
    var page = send(grant.browser(), request("/mcp/connections").GET());
    assertThat(page.body()).contains("E2E client");
    assertThat(send(grant.browser(), form("/mcp/connections", Map.of("client", hidden(page.body(), "client"),
        "_csrf", hidden(page.body(), "_csrf")))).statusCode()).isEqualTo(302);
    assertRefreshError(form("/oauth2/token", refreshFields(initial, CLIENT)), "invalid_grant");
    assertGrantRemoved(id);

    var expired = authorize(email, false);
    var expiredId = authorizationId(expired);
    db.update("""
        update oauth2_authorization set access_token_issued_at=now()-interval '32 days',
          access_token_expires_at=now()-interval '32 days'+interval '1 hour',
          refresh_token_issued_at=now()-interval '32 days',
          refresh_token_expires_at=now()-interval '2 days' where id=?
        """, expiredId);
    assertRefreshError(refresh(expired), "invalid_grant");
    assertThat(send(expired.browser(), request("/mcp/connections").GET()).body()).doesNotContain("E2E client");
    cleanup.purgeExpired();
    assertGrantRemoved(expiredId);
  }

  @Test
  void allowsOldAccessTokensUntilExpiry() throws Exception {
    var email = "old-oauth@example.com";
    register(email);
    var grant = authorize(email, false);
    var id = authorizationId(grant);
    db.update("""
        update oauth2_authorization set refresh_token_value=null, refresh_token_issued_at=null,
          refresh_token_expires_at=null, refresh_token_metadata=null where id=?
        """, id);
    cleanup.purgeExpired();
    assertThat(contents(call(grant.token(), "get_profile", Map.of())).path("email").asText()).isEqualTo(email);
    assertThat(send(grant.browser(), request("/mcp/connections").GET()).body()).contains("E2E client");
    db.update("""
        update oauth2_authorization set access_token_issued_at=now()-interval '2 hours',
          access_token_expires_at=now()-interval '1 hour' where id=?
        """, id);
    cleanup.purgeExpired();
    assertGrantRemoved(id);
    assertMcpUnauthorized(grant.token());
  }

  @Test
  void cannotRefreshAfterAccountVersionChangesOrTheAccountIsDeleted() throws Exception {
    var resetEmail = "reset-mcp@example.com";
    register(resetEmail);
    var resetGrant = authorize(resetEmail, false);
    db.update("update users set token_version=token_version+1 where email=?", resetEmail);
    assertMcpUnauthorized(resetGrant.token());
    assertRefreshError(refresh(resetGrant), "invalid_grant");

    var deletedEmail = "deleted-mcp@example.com";
    var session = register(deletedEmail);
    var deletedGrant = authorize(deletedEmail, false);
    assertThat(send(http, request("/api/v1/me").header("Authorization", "Bearer " + session).DELETE())
        .statusCode()).isEqualTo(204);
    assertMcpUnauthorized(deletedGrant.token());
    assertRefreshError(refresh(deletedGrant), "invalid_grant");
  }

  private record Grant(JsonNode tokens, HttpClient browser, Map<String, String> exchange) {
    String token() { return access(tokens); }
  }

  private Grant authorize(String email, boolean write) throws Exception {
    return authorize(email, write, CLIENT, CALLBACK, "E2E client", false);
  }

  private Grant authorize(String email, boolean write, String client, String callback, String clientName, boolean offline)
      throws Exception {
    var browser = HttpClient.newBuilder().cookieHandler(new CookieManager()).build();
    var pkce = Base64.getUrlEncoder().withoutPadding().encodeToString(
        MessageDigest.getInstance("SHA-256").digest(VERIFIER.getBytes(StandardCharsets.US_ASCII)));
    var state = UUID.randomUUID().toString();
    var params = new LinkedHashMap<>(Map.of("response_type", "code", "client_id", client,
        "redirect_uri", callback, "state", state, "code_challenge", pkce, "code_challenge_method", "S256"));
    if (offline) params.put("scope", McpClients.OFFLINE_ACCESS);
    params.put("resource", RESOURCE + "/wrong");
    assertThat(send(browser, request("/oauth2/authorize?" + encode(params)).GET()).statusCode()).isEqualTo(400);
    params.put("resource", RESOURCE);
    params.put("redirect_uri", callback + "/other");
    assertThat(send(browser, request("/oauth2/authorize?" + encode(params)).GET()).statusCode()).isEqualTo(400);
    params.put("redirect_uri", callback);
    var start = send(browser, request("/oauth2/authorize?" + encode(params)).GET());
    assertThat(location(start)).contains("/mcp/login");
    var page = send(browser, request("/mcp/login").GET());
    assertThat(page.headers().firstValue("Content-Security-Policy"))
        .hasValueSatisfying(policy -> assertThat(policy).endsWith("form-action 'self'"));
    var login = send(browser, form("/mcp/login",
        Map.of("username", email, "password", PASSWORD, "_csrf", hidden(page.body(), "_csrf"))));
    assertThat(location(login)).startsWith("/oauth2/authorize");
    var consent = send(browser, request(location(login)).GET());
    assertThat(location(consent)).contains("/mcp/consent");
    var approval = send(browser, request(location(consent)
        + "&redirect_uri=https%3A%2F%2Fexample.invalid%2Fcallback").GET());
    assertThat(approval.statusCode()).as(approval.body()).isEqualTo(200);
    assertThat(approval.body()).contains(clientName, "Cho phép chỉnh sửa");
    assertThat(approval.body().contains("name=\"scope\" value=\"" + McpClients.OFFLINE_ACCESS + "\"")).isEqualTo(offline);
    var callbackUri = URI.create(callback);
    assertThat(approval.headers().firstValue("Content-Security-Policy"))
        .hasValueSatisfying(policy -> assertThat(policy)
            .endsWith("form-action 'self' " + callbackUri.getScheme() + "://" + callbackUri.getAuthority())
            .doesNotContain("example.invalid"));

    var form = new LinkedHashMap<String, String>();
    form.put("client_id", client);
    form.put("state", hidden(approval.body(), "state"));
    form.put("scope", McpClients.READ);
    assertThat(send(browser, form("/oauth2/authorize", form)).statusCode()).isEqualTo(403);
    form.put("_csrf", hidden(approval.body(), "_csrf"));
    var consentBody = encode(form) + (write ? "&scope=" + McpClients.WRITE : "")
        + (offline ? "&scope=" + McpClients.OFFLINE_ACCESS : "");
    var approved = send(browser, form("/oauth2/authorize", consentBody));
    assertThat(location(approved)).startsWith(callback + "?");
    var stale = send(browser, form("/oauth2/authorize", consentBody).header("Accept", "text/html"));
    assertThat(stale.statusCode()).isEqualTo(400);
    assertThat(stale.body()).contains("bắt đầu kết nối mới").doesNotContain("Whitelabel", form.get("state"));
    var reopened = send(browser, request(location(consent)).header("Accept", "text/html").GET());
    assertThat(reopened.statusCode()).isEqualTo(400);
    assertThat(reopened.body()).contains("bắt đầu kết nối mới");
    var redirect = query(location(approved));
    assertThat(redirect).containsEntry("state", state).containsEntry("iss", ORIGIN).containsKey("code");

    var token = new LinkedHashMap<>(Map.of("grant_type", "authorization_code", "client_id", client, "redirect_uri", callback,
        "code", redirect.get("code"), "code_verifier", VERIFIER + "wrong", "resource", RESOURCE));
    assertThat(send(http, form("/oauth2/token", token)).statusCode()).isEqualTo(400);
    token.put("code_verifier", VERIFIER);
    var issued = tokens(send(http, form("/oauth2/token", token)));
    assertThat(scopeSet(issued).contains(McpClients.WRITE)).isEqualTo(write);
    assertThat(scopeSet(issued).contains(McpClients.OFFLINE_ACCESS)).isEqualTo(offline);
    assertThirtyDayExpiry(refreshValue(issued));
    return new Grant(issued, browser, Map.copyOf(token));
  }

  private JsonNode tokens(HttpResponse<String> response) throws IOException {
    assertThat(response.statusCode()).isEqualTo(200);
    var tokens = json.readTree(response.body());
    assertThat(access(tokens).length()).isPositive();
    assertThat(refreshValue(tokens).length()).isPositive();
    assertThat(tokens.path("token_type").asText()).isEqualToIgnoringCase("Bearer");
    assertThat(tokens.path("expires_in").asInt()).isBetween(3598, 3600);
    assertThat(response.headers().firstValue("Cache-Control")).hasValueSatisfying(value -> assertThat(value).contains("no-store"));
    return tokens;
  }

  private static String access(JsonNode tokens) {
    return tokens.path("access_token").asText();
  }

  private static String refreshValue(JsonNode tokens) {
    return tokens.path("refresh_token").asText();
  }

  private static Set<String> scopeSet(JsonNode tokens) {
    return Set.of(tokens.path("scope").asText().split(" "));
  }

  private static Map<String, String> refreshFields(JsonNode tokens, String client) {
    return Map.of("grant_type", "refresh_token", "client_id", client, "refresh_token", refreshValue(tokens));
  }

  private HttpRequest.Builder refresh(Grant grant, Map<String, String> additional) {
    var fields = new LinkedHashMap<>(refreshFields(grant.tokens(), grant.exchange().get("client_id")));
    fields.putAll(additional);
    return form("/oauth2/token", fields);
  }

  private HttpRequest.Builder refresh(Grant grant) {
    return refresh(grant, Map.of());
  }

  private void assertRefreshError(HttpRequest.Builder request, String error) throws Exception {
    var response = send(http, request);
    assertThat(response.statusCode()).isEqualTo(400);
    assertThat(json.readTree(response.body()).path("error").asText()).isEqualTo(error);
  }

  private void assertMcpUnauthorized(String access) throws Exception {
    assertThat(send(http, request("/mcp").header("Authorization", "Bearer " + access).GET())
        .statusCode()).isEqualTo(401);
  }

  private void assertThirtyDayExpiry(String refresh) {
    assertThat(db.queryForObject("""
        select extract(epoch from refresh_token_expires_at - refresh_token_issued_at)::bigint
        from oauth2_authorization where refresh_token_value=?
        """, Long.class, refresh)).isEqualTo(Duration.ofDays(30).toSeconds());
  }

  private String authorizationId(Grant grant) {
    return db.queryForObject("select id from oauth2_authorization where authorization_code_value=?",
        String.class, grant.exchange().get("code"));
  }

  private void assertGrantRemoved(String id) {
    assertThat(db.queryForObject("select count(*) from oauth2_authorization where id=?", Integer.class, id)).isZero();
    assertThat(db.queryForObject("select count(*) from mcp_used_refresh_tokens where authorization_id=?",
        Integer.class, id)).isZero();
  }

  private String register(String email) throws Exception {
    var response = send(http, request("/api/v1/auth/register").header("Content-Type", "application/json")
        .POST(HttpRequest.BodyPublishers.ofString(json.writeValueAsString(
            Map.of("email", email, "password", PASSWORD, "displayName", "Fixture")))));
    assertThat(response.statusCode()).as(response.body()).isEqualTo(200);
    var access = json.readTree(response.body()).path("accessToken").asText();
    assertThat(access).isNotBlank();
    return access;
  }

  private JsonNode contents(JsonNode result) throws IOException {
    assertThat(result.path("isError").asBoolean()).as(result.toString()).isFalse();
    return json.readTree(result.path("content").get(0).path("text").asText());
  }

  private JsonNode call(String token, String tool, Map<String, Object> arguments) throws Exception {
    return rpc(token, "tools/call", Map.of("name", tool, "arguments", arguments)).path("result");
  }

  private JsonNode rpc(String token, String method, Map<String, Object> params) throws Exception {
    var body = json.writeValueAsString(Map.of("jsonrpc", "2.0", "id", 1, "method", method, "params", params));
    var response = send(http, request("/mcp").header("Authorization", "Bearer " + token)
        .header("Accept", "application/json, text/event-stream").header("Content-Type", "application/json")
        .header("MCP-Protocol-Version", "2025-11-25").POST(HttpRequest.BodyPublishers.ofString(body)));
    assertThat(response.statusCode()).as(response.body()).isEqualTo(200);
    return json.readTree(response.body());
  }

  private JsonNode get(HttpClient client, String path) throws Exception {
    var response = send(client, request(path).GET());
    assertThat(response.statusCode()).as(response.body()).isEqualTo(200);
    return json.readTree(response.body());
  }

  private HttpRequest.Builder request(String location) {
    var uri = URI.create(location);
    return HttpRequest.newBuilder(URI.create(ORIGIN + ":" + port + uri.getRawPath()
        + (uri.getRawQuery() == null ? "" : "?" + uri.getRawQuery()))).timeout(Duration.ofSeconds(10));
  }

  private HttpRequest.Builder form(String path, Map<String, String> fields) {
    return form(path, encode(fields));
  }

  private HttpRequest.Builder form(String path, String fields) {
    return request(path).header("Content-Type", "application/x-www-form-urlencoded")
        .POST(HttpRequest.BodyPublishers.ofString(fields));
  }

  private static HttpResponse<String> send(HttpClient client, HttpRequest.Builder request) throws Exception {
    return client.send(request.build(), HttpResponse.BodyHandlers.ofString());
  }

  private static String location(HttpResponse<String> response) {
    assertThat(response.statusCode()).as(response.body()).isIn(302, 303);
    return response.headers().firstValue("Location").orElseThrow();
  }

  private static String hidden(String html, String name) {
    var match = Pattern.compile("name=\"" + name + "\" value=\"([^\"]+)\"").matcher(html);
    assertThat(match.find()).as("hidden %s", name).isTrue();
    return match.group(1);
  }

  private static Map<String, String> query(String uri) {
    var result = new LinkedHashMap<String, String>();
    for (var pair : URI.create(uri).getRawQuery().split("&")) {
      var parts = pair.split("=", 2);
      result.put(parts[0], URLDecoder.decode(parts[1], StandardCharsets.UTF_8));
    }
    return result;
  }

  private static String encode(Map<String, String> fields) {
    return fields.entrySet().stream()
        .map(field -> field.getKey() + "=" + URLEncoder.encode(field.getValue(), StandardCharsets.UTF_8))
        .collect(Collectors.joining("&"));
  }
}
