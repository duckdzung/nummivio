package com.nummivio.mcp;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.io.IOException;
import java.net.URI;
import java.net.http.HttpClient;
import java.time.Duration;
import java.time.Instant;
import java.util.Locale;
import java.util.Set;
import java.util.TreeSet;
import java.util.UUID;
import java.util.concurrent.Semaphore;
import org.springframework.dao.DuplicateKeyException;
import org.springframework.security.oauth2.core.AuthorizationGrantType;
import org.springframework.security.oauth2.core.ClientAuthenticationMethod;
import org.springframework.security.oauth2.server.authorization.client.JdbcRegisteredClientRepository;
import org.springframework.security.oauth2.server.authorization.client.RegisteredClient;
import org.springframework.security.oauth2.server.authorization.client.RegisteredClientRepository;
import org.springframework.security.oauth2.server.authorization.settings.ClientSettings;
import org.springframework.security.oauth2.server.authorization.settings.OAuth2TokenFormat;
import org.springframework.security.oauth2.server.authorization.settings.TokenSettings;
import org.springframework.web.client.RestClient;
import org.springframework.http.client.JdkClientHttpRequestFactory;

/** CIMD documents are fetched only from explicitly trusted HTTPS publishers, without redirects. */
final class McpClients implements RegisteredClientRepository {
  static final String READ = "nummivio.read";
  static final String WRITE = "nummivio.write";
  static final String OFFLINE_ACCESS = "offline_access";
  private static final String CHATGPT_CLIENT_ID = "https://chatgpt.com/oauth/client.json";
  private static final String CHATGPT_CALLBACK = "https://chatgpt.com/connector_platform_oauth_redirect";
  private static final int DOCUMENT_SIZE = 16_384;
  private final JdbcRegisteredClientRepository stored;
  private final Set<String> trustedHosts;
  private final ObjectMapper json;
  private final RestClient http;
  private final Semaphore fetchSlots = new Semaphore(4);

  McpClients(JdbcRegisteredClientRepository stored, Set<String> trustedHosts, ObjectMapper json) {
    this(stored, trustedHosts, json, metadataClient());
  }

  McpClients(JdbcRegisteredClientRepository stored, Set<String> trustedHosts, ObjectMapper json,
      RestClient http) {
    this.stored = stored;
    this.trustedHosts = trustedHosts;
    this.json = json;
    this.http = http;
  }

  private static RestClient metadataClient() {
    var client = HttpClient.newBuilder().connectTimeout(Duration.ofSeconds(3))
        .followRedirects(HttpClient.Redirect.NEVER).build();
    var factory = new JdkClientHttpRequestFactory(client);
    factory.setReadTimeout(Duration.ofSeconds(4));
    return RestClient.builder().requestFactory(factory).build();
  }

  @Override
  public void save(RegisteredClient client) {
    stored.save(client);
  }

  @Override
  public RegisteredClient findById(String id) {
    return withRefresh(stored.findById(id));
  }

  @Override
  public RegisteredClient findByClientId(String id) {
    if (id == null || id.length() > 500) return null;
    var existing = withRefresh(stored.findByClientId(id));
    if (!id.startsWith("https:")) return existing;
    try {
      var uri = URI.create(id);
      if (!trustedHttps(uri) || uri.getRawQuery() != null || uri.getRawPath().length() < 2
          || !uri.normalize().equals(uri)) return null;
      RegisteredClient client;
      if (CHATGPT_CLIENT_ID.equals(id)) {
        // shortcut: only ChatGPT's documented stable callback is registered here; update if OpenAI changes it.
        if (existing != null && existing.getRedirectUris().equals(Set.of(CHATGPT_CALLBACK))) return existing;
        client = publicClient(existing == null ? UUID.randomUUID().toString() : existing.getId(), id, "ChatGPT")
            .redirectUri(CHATGPT_CALLBACK).build();
      } else {
        if (existing != null && existing.getClientIdIssuedAt().isAfter(Instant.now().minusSeconds(3600)))
          return existing;
        client = fetchMetadata(uri, existing);
      }
      if (client != null) stored.save(client);
      return client;
    } catch (DuplicateKeyException e) {
      return withRefresh(stored.findByClientId(id));
    } catch (IllegalArgumentException | org.springframework.web.client.RestClientException e) {
      return null;
    }
  }

  private RegisteredClient fetchMetadata(URI uri, RegisteredClient existing) {
    if (!fetchSlots.tryAcquire()) return null;
    try {
      return http.get().uri(uri).exchange((request, response) -> {
        if (!response.getStatusCode().is2xxSuccessful()) return null;
        var bytes = response.getBody().readNBytes(DOCUMENT_SIZE + 1);
        if (bytes.length > DOCUMENT_SIZE) return null;
        return fromDocument(uri.toString(), json.readTree(bytes), existing);
      });
    } finally {
      fetchSlots.release();
    }
  }

  private RegisteredClient fromDocument(String id, JsonNode document, RegisteredClient existing)
      throws IOException {
    if (document == null || !id.equals(document.path("client_id").asText())) return null;
    var method = document.path("token_endpoint_auth_method").asText("none");
    boolean publicClient = method.equals("none");
    for (var supported : document.path("token_endpoint_auth_methods_supported"))
      publicClient |= "none".equals(supported.asText());
    if (!publicClient) return null;

    var redirects = new TreeSet<String>();
    for (var value : document.path("redirect_uris")) {
      if (!value.isTextual() || value.asText().contains(",")) return null;
      URI redirect = URI.create(value.asText());
      if (redirect.getRawUserInfo() != null || redirect.getRawFragment() != null
          || !(trustedHttps(redirect) || loopback(redirect))) return null;
      redirects.add(value.asText());
    }
    if (redirects.isEmpty() || String.join(",", redirects).length() > 1000) return null;
    var name = document.path("client_name").asText(URI.create(id).getHost()).strip();
    if (name.isEmpty() || name.length() > 150 || name.codePoints().anyMatch(Character::isISOControl))
      return null;
    return publicClient(existing == null ? UUID.randomUUID().toString() : existing.getId(), id, name)
        .redirectUris(uris -> uris.addAll(redirects)).build();
  }

  static RegisteredClient.Builder publicClient(String id, String clientId, String name) {
    return enableRefresh(RegisteredClient.withId(id).clientId(clientId).clientIdIssuedAt(Instant.now())
        .clientName(name).clientAuthenticationMethod(ClientAuthenticationMethod.NONE)
        .authorizationGrantType(AuthorizationGrantType.AUTHORIZATION_CODE)
        .scope(READ).scope(WRITE)
        .clientSettings(ClientSettings.builder().requireProofKey(true).requireAuthorizationConsent(true).build()),
        TokenSettings.builder().accessTokenFormat(OAuth2TokenFormat.REFERENCE)
            .accessTokenTimeToLive(Duration.ofHours(1)).authorizationCodeTimeToLive(Duration.ofMinutes(2)));
  }

  private static RegisteredClient withRefresh(RegisteredClient client) {
    if (client == null || client.getAuthorizationGrantTypes().contains(AuthorizationGrantType.REFRESH_TOKEN)
        || !client.getClientAuthenticationMethods().equals(Set.of(ClientAuthenticationMethod.NONE))
        || !client.getAuthorizationGrantTypes().contains(AuthorizationGrantType.AUTHORIZATION_CODE)
        || !client.getClientSettings().isRequireProofKey() || !client.getClientSettings().isRequireAuthorizationConsent())
      return client;
    // Clients cached before refresh support keep their ID and redirect URIs.
    return enableRefresh(RegisteredClient.from(client),
        TokenSettings.withSettings(client.getTokenSettings().getSettings())).build();
  }

  private static RegisteredClient.Builder enableRefresh(RegisteredClient.Builder client, TokenSettings.Builder tokens) {
    return client.authorizationGrantType(AuthorizationGrantType.REFRESH_TOKEN).scope(OFFLINE_ACCESS)
        .tokenSettings(tokens.refreshTokenTimeToLive(Duration.ofDays(30)).reuseRefreshTokens(false).build());
  }

  private boolean trustedHttps(URI uri) {
    return "https".equals(uri.getScheme()) && uri.getHost() != null
        && trustedHosts.contains(uri.getHost().toLowerCase(Locale.ROOT))
        && uri.getPort() == -1 && uri.getRawUserInfo() == null && uri.getRawFragment() == null;
  }

  private static boolean loopback(URI uri) {
    return "http".equals(uri.getScheme()) && uri.getHost() != null
        && Set.of("127.0.0.1", "[::1]", "localhost").contains(uri.getHost());
  }
}
