package com.nummivio.mcp;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.client.ExpectedCount.manyTimes;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.requestTo;
import static org.springframework.test.web.client.response.MockRestResponseCreators.withServiceUnavailable;
import static org.springframework.test.web.client.response.MockRestResponseCreators.withSuccess;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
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
import java.util.Base64;
import java.util.LinkedHashMap;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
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
    assertThat(get(http, McpSecurity.METADATA).path("resource").asText()).isEqualTo(RESOURCE);
    assertThat(get(http, "/.well-known/oauth-authorization-server")
        .path("client_id_metadata_document_supported").asBoolean()).isTrue();

    var alice = "alice@example.com";
    var bob = "bob@example.com";
    var aliceSession = register(alice);
    register(bob);
    var replayed = authorize(alice, true);
    assertThat(send(http, form("/oauth2/token", replayed.exchange())).statusCode()).isEqualTo(400);
    assertThat(send(http, request("/mcp").header("Authorization", "Bearer " + replayed.token()).GET())
        .statusCode()).isEqualTo(401);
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
    assertThat(writerTools.size()).isEqualTo(37);
    var readerTools = rpc(reader.token(), "tools/list", Map.of()).path("result").path("tools");
    assertThat(readerTools.size()).isLessThan(37).isPositive();
    for (var tool : readerTools) assertThat(tool.path("annotations").path("readOnlyHint").asBoolean()).isTrue();

    Map<String, Object> walletInput = Map.of("body", Map.of("name", "E2E Cash", "type", "CASH", "openingBalance", 200000));
    var blocked = call(reader.token(), "create_wallet", walletInput);
    assertThat(blocked.path("isError").asBoolean()).isTrue();
    var wallet = contents(call(writer.token(), "create_wallet", walletInput)).path("id").asText();
    assertThat(UUID.fromString(wallet)).isNotNull();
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

    var modern = send(http, request("/mcp").header("Authorization", "Bearer " + writer.token())
        .header("Accept", "application/json, text/event-stream").header("Content-Type", "application/json")
        .header("Mcp-Protocol-Version", "2026-07-28").header("Mcp-Method", "tools/list")
        .POST(HttpRequest.BodyPublishers.ofString("""
            {"jsonrpc":"2.0","id":2,"method":"tools/list","params":{"_meta":{
              "io.modelcontextprotocol/protocolVersion":"2026-07-28",
              "io.modelcontextprotocol/clientCapabilities":{}}}}
            """)));
    assertThat(modern.statusCode()).as(modern.body()).isEqualTo(200);
    assertThat(json.readTree(modern.body()).path("result").path("tools").size()).isEqualTo(37);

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
    db.update("update users set token_version=token_version+1 where email=?", bob);
    assertThat(send(http, request("/mcp").header("Authorization", "Bearer " + reader.token()).GET())
        .statusCode()).isEqualTo(401);
  }

  @Test
  void connectsChatGptWhenItsMetadataIsUnavailable() throws Exception {
    var email = "chatgpt-fixture@example.com";
    register(email);
    var grant = authorize(email, false, CHATGPT_CLIENT, CHATGPT_CALLBACK, "ChatGPT");
    assertThat(contents(call(grant.token(), "get_profile", Map.of())).path("email").asText()).isEqualTo(email);
  }

  private record Grant(String token, HttpClient browser, Map<String, String> exchange) {}

  private Grant authorize(String email, boolean write) throws Exception {
    return authorize(email, write, CLIENT, CALLBACK, "E2E client");
  }

  private Grant authorize(String email, boolean write, String client, String callback, String clientName)
      throws Exception {
    var browser = HttpClient.newBuilder().cookieHandler(new CookieManager()).build();
    var pkce = Base64.getUrlEncoder().withoutPadding().encodeToString(
        MessageDigest.getInstance("SHA-256").digest(VERIFIER.getBytes(StandardCharsets.US_ASCII)));
    var state = UUID.randomUUID().toString();
    var params = new LinkedHashMap<>(Map.of("response_type", "code", "client_id", client,
        "redirect_uri", callback, "state", state, "code_challenge", pkce, "code_challenge_method", "S256"));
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
    var consentBody = encode(form) + (write ? "&scope=" + McpClients.WRITE : "");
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
    var exchange = send(http, form("/oauth2/token", token));
    assertThat(exchange.statusCode()).as(exchange.body()).isEqualTo(200);
    var issued = json.readTree(exchange.body());
    assertThat(issued.path("access_token").asText()).isNotEmpty();
    assertThat(issued.path("scope").asText().contains(McpClients.WRITE)).isEqualTo(write);
    return new Grant(issued.path("access_token").asText(), browser, Map.copyOf(token));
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
        + (uri.getRawQuery() == null ? "" : "?" + uri.getRawQuery())));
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
