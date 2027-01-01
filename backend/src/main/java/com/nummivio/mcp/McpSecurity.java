package com.nummivio.mcp;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.nummivio.infrastructure.AccountGuard;
import com.nummivio.infrastructure.JdbcAccounts;
import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import java.io.IOException;
import java.io.UncheckedIOException;
import java.net.URI;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.time.Instant;
import java.util.ArrayList;
import java.util.Base64;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.core.annotation.Order;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.authentication.AuthenticationProvider;
import org.springframework.security.authentication.BadCredentialsException;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.config.annotation.web.configurers.oauth2.server.authorization.OAuth2AuthorizationServerConfigurer;
import org.springframework.security.config.http.SessionCreationPolicy;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.GrantedAuthority;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.crypto.keygen.Base64StringKeyGenerator;
import org.springframework.security.oauth2.core.OAuth2AuthenticationException;
import org.springframework.security.oauth2.core.OAuth2Error;
import org.springframework.security.oauth2.core.OAuth2RefreshToken;
import org.springframework.security.oauth2.server.authorization.JdbcOAuth2AuthorizationService;
import org.springframework.security.oauth2.server.authorization.OAuth2AuthorizationConsent;
import org.springframework.security.oauth2.server.authorization.OAuth2AuthorizationConsentService;
import org.springframework.security.oauth2.server.authorization.OAuth2AuthorizationService;
import org.springframework.security.oauth2.server.authorization.OAuth2TokenType;
import org.springframework.security.oauth2.server.authorization.authentication.OAuth2AuthorizationCodeRequestAuthenticationToken;
import org.springframework.security.oauth2.server.authorization.authentication.OAuth2RefreshTokenAuthenticationProvider;
import org.springframework.security.oauth2.server.authorization.client.JdbcRegisteredClientRepository;
import org.springframework.security.oauth2.server.authorization.settings.AuthorizationServerSettings;
import org.springframework.security.oauth2.server.authorization.token.DelegatingOAuth2TokenGenerator;
import org.springframework.security.oauth2.server.authorization.token.OAuth2AccessTokenGenerator;
import org.springframework.security.oauth2.server.authorization.web.authentication.OAuth2AuthorizationCodeRequestAuthenticationConverter;
import org.springframework.security.oauth2.server.resource.introspection.BadOpaqueTokenException;
import org.springframework.security.oauth2.server.resource.introspection.OAuth2IntrospectionAuthenticatedPrincipal;
import org.springframework.security.oauth2.server.resource.web.BearerTokenAuthenticationEntryPoint;
import org.springframework.security.web.SecurityFilterChain;
import org.springframework.security.web.authentication.LoginUrlAuthenticationEntryPoint;
import org.springframework.security.web.authentication.SavedRequestAwareAuthenticationSuccessHandler;
import org.springframework.security.web.csrf.CsrfFilter;
import org.springframework.security.web.csrf.HttpSessionCsrfTokenRepository;
import org.springframework.security.web.csrf.XorCsrfTokenRequestAttributeHandler;
import org.springframework.security.web.savedrequest.HttpSessionRequestCache;
import org.springframework.transaction.support.TransactionTemplate;
import org.springframework.web.filter.OncePerRequestFilter;
import org.springframework.web.server.ResponseStatusException;
import org.springframework.web.util.UriComponentsBuilder;
import org.springframework.web.util.UriUtils;

@Configuration
@ConditionalOnProperty(name = "app.mcp.enabled", havingValue = "true")
class McpSecurity {
  static final String ENDPOINT = "/mcp";
  static final String METADATA = "/.well-known/oauth-protected-resource/mcp";
  static final String AUTHORIZE = "/oauth2/authorize";
  static final String TOKEN = "/oauth2/token";
  static final String LOGIN = "/mcp/login";
  static final String CONSENT = "/mcp/consent";
  static final String CONNECTIONS = "/mcp/connections";

  record Site(String origin) {
    Site {
      var uri = URI.create(origin);
      if (uri.getHost() == null || !("https".equals(uri.getScheme())
          || ("http".equals(uri.getScheme()) && "127.0.0.1".equals(uri.getHost())))
          || uri.getUserInfo() != null || !uri.getPath().isEmpty()
          || uri.getQuery() != null || uri.getFragment() != null)
        throw new IllegalArgumentException("app.mcp.origin must be a canonical HTTPS origin");
    }

    String resource() {
      return origin + ENDPOINT;
    }
  }

  @Bean
  Site mcpSite(@Value("${app.mcp.origin}") String origin) {
    return new Site(origin);
  }

  @Bean
  McpClients mcpClients(JdbcTemplate db, ObjectMapper json,
      @Value("${app.mcp.client-hosts:opencode.ai,chatgpt.com,claude.ai,claude.com,code.claude.com,auth.claude.com,api.claude.com,api.anthropic.com,auth.anthropic.com}") Set<String> hosts) {
    return new McpClients(new JdbcRegisteredClientRepository(db), hosts, json);
  }

  @Bean
  OAuth2AuthorizationService mcpAuthorizations(JdbcTemplate db, McpClients clients) {
    return new JdbcOAuth2AuthorizationService(db, clients);
  }

  @Bean
  @Order(10)
  SecurityFilterChain mcpResource(HttpSecurity http, Site site, JdbcTemplate db,
      OAuth2AuthorizationService authorizations) throws Exception {
    var challenge = new BearerTokenAuthenticationEntryPoint();
    challenge.setResourceMetadataParameterResolver(request -> site.origin() + METADATA);
    return http.securityMatcher(ENDPOINT, METADATA)
        .csrf(csrf -> csrf.disable())
        .sessionManagement(session -> session.sessionCreationPolicy(SessionCreationPolicy.STATELESS))
        .authorizeHttpRequests(requests -> requests.requestMatchers(METADATA).permitAll()
            .anyRequest().hasAuthority("SCOPE_" + McpClients.READ))
        .oauth2ResourceServer(server -> server.authenticationEntryPoint(challenge)
            .protectedResourceMetadata(metadata -> metadata.protectedResourceMetadataCustomizer(builder ->
                builder.resource(site.resource()).resourceName("Nummivio").authorizationServer(site.origin())
                    .bearerMethod("header").scope(McpClients.READ).scope(McpClients.WRITE)))
            .opaqueToken(opaque -> opaque.introspector(raw -> {
              if (!raw.matches("[A-Za-z0-9_-]{32,160}"))
                throw new BadOpaqueTokenException("Invalid MCP access token");
              var authorization = authorizations.findByToken(raw, OAuth2TokenType.ACCESS_TOKEN);
               if (authorization == null || authorization.getAccessToken() == null
                   || !authorization.getAccessToken().isActive()
                   || (authorization.getRefreshToken() != null && authorization.getRefreshToken().isInvalidated())
                   || !List.of(site.resource()).equals(authorization.getAccessToken().getClaims().get("aud"))
                   || !current(db, authorization.getPrincipalName()))
                 throw new BadOpaqueTokenException("Invalid MCP access token");
               var owner = authorization.getPrincipalName().substring(0, 36);
               var scopes = new HashSet<>(authorization.getAccessToken().getToken().getScopes());
               scopes.remove(McpClients.OFFLINE_ACCESS);
               return new OAuth2IntrospectionAuthenticatedPrincipal(owner,
                   Map.of("sub", owner, "scope", scopes),
                   scopes.stream()
                      .<GrantedAuthority>map(scope -> new SimpleGrantedAuthority("SCOPE_" + scope)).toList());
            })))
        .addFilterBefore(new OncePerRequestFilter() {
          @Override
          protected void doFilterInternal(HttpServletRequest request, HttpServletResponse response,
              FilterChain chain) throws ServletException, IOException {
            var origins = java.util.Collections.list(request.getHeaders("Origin"));
            if (!origins.isEmpty() && !origins.equals(List.of(site.origin()))) {
              response.sendError(403);
              return;
            }
            chain.doFilter(request, response);
          }
        }, org.springframework.security.oauth2.server.resource.web.authentication.BearerTokenAuthenticationFilter.class)
        .build();
  }

  @Bean
  @Order(20)
  SecurityFilterChain mcpAuthorizationServer(HttpSecurity http, Site site, McpClients clients,
      OAuth2AuthorizationService authorizations, JdbcAccounts accounts, AccountGuard guard,
      JdbcTemplate db, TransactionTemplate transactions) throws Exception {
    var server = new OAuth2AuthorizationServerConfigurer();
    var settings = AuthorizationServerSettings.builder().issuer(site.origin()).build();
    var accessTokens = new OAuth2AccessTokenGenerator();
    accessTokens.setAccessTokenCustomizer(context -> context.getClaims()
        .audience(new ArrayList<>(List.of(site.resource()))));
    var refreshKeys = new Base64StringKeyGenerator(Base64.getUrlEncoder().withoutPadding(), 32);
    // Spring's default generator skips public clients even after a verified PKCE exchange.
    var generator = new DelegatingOAuth2TokenGenerator(accessTokens, context -> {
      if (!OAuth2TokenType.REFRESH_TOKEN.equals(context.getTokenType())) return null;
      var now = Instant.now();
      return new OAuth2RefreshToken(refreshKeys.generateKey(), now,
          now.plus(context.getRegisteredClient().getTokenSettings().getRefreshTokenTimeToLive()));
    });
    var converter = new OAuth2AuthorizationCodeRequestAuthenticationConverter();
    var cache = new HttpSessionRequestCache();
    cache.setRequestMatcher(request -> "GET".equals(request.getMethod()) && AUTHORIZE.equals(request.getServletPath()));
    var loginSuccess = new SavedRequestAwareAuthenticationSuccessHandler();
    var csrfTokens = new HttpSessionCsrfTokenRepository();
    loginSuccess.setRequestCache(cache);
    loginSuccess.setDefaultTargetUrl(CONNECTIONS);
    // The reverse proxy terminates TLS; retain only the saved authorization path and query.
    loginSuccess.setRedirectStrategy((request, response, target) -> {
      var uri = URI.create(target);
      var location = AUTHORIZE.equals(uri.getRawPath()) ? AUTHORIZE + "?" + uri.getRawQuery() : CONNECTIONS;
      response.sendRedirect(location);
    });
    return http.securityMatcher(AUTHORIZE, TOKEN, "/.well-known/oauth-authorization-server",
            LOGIN, CONSENT, CONNECTIONS)
        .authorizeHttpRequests(requests -> requests
            .requestMatchers(LOGIN, TOKEN, "/.well-known/oauth-authorization-server").permitAll()
            .anyRequest().authenticated())
        .requestCache(c -> c.requestCache(cache))
        .csrf(csrf -> csrf.csrfTokenRepository(csrfTokens))
        .exceptionHandling(errors -> errors.authenticationEntryPoint(new LoginUrlAuthenticationEntryPoint(site.origin() + LOGIN)))
        .headers(headers -> headers
            .contentSecurityPolicy(c -> c.policyDirectives(McpPage.POLICY))
            .referrerPolicy(p -> p.policy(org.springframework.security.web.header.writers.ReferrerPolicyHeaderWriter.ReferrerPolicy.NO_REFERRER)))
        .formLogin(login -> login.loginPage(LOGIN).loginProcessingUrl(LOGIN)
            .authenticationDetailsSource(request -> request).successHandler(loginSuccess)
            .failureUrl(LOGIN + "?error"))
        .authenticationProvider(new AuthenticationProvider() {
          @Override
          public Authentication authenticate(Authentication authentication) {
            return browserLogin(authentication, accounts, guard);
          }

          @Override
          public boolean supports(Class<?> type) {
            return UsernamePasswordAuthenticationToken.class.isAssignableFrom(type);
          }
        })
        .with(server, oauth -> oauth
            .registeredClientRepository(clients).authorizationService(authorizations)
            .authorizationConsentService(new UnrememberedConsent())
            .authorizationServerSettings(settings).tokenGenerator(generator)
            .authorizationServerMetadataEndpoint(metadata -> metadata.authorizationServerMetadataCustomizer(builder ->
                builder.claim("client_id_metadata_document_supported", true)
                    .claim("authorization_response_iss_parameter_supported", true)
                     .claim("scopes_supported", List.of(McpClients.READ, McpClients.WRITE, McpClients.OFFLINE_ACCESS))
                     .claim("grant_types_supported", List.of("authorization_code", "refresh_token"))
                    .claim("token_endpoint_auth_methods_supported", List.of("none"))
                    .claims(claims -> Set.of("jwks_uri", "revocation_endpoint", "revocation_endpoint_auth_methods_supported",
                        "introspection_endpoint", "introspection_endpoint_auth_methods_supported",
                         "tls_client_certificate_bound_access_tokens", "dpop_signing_alg_values_supported")
                         .forEach(claims::remove))))
            .tokenEndpoint(endpoint -> endpoint.authenticationProviders(providers ->
                providers.replaceAll(provider -> provider instanceof OAuth2RefreshTokenAuthenticationProvider refresh
                    ? new McpRefreshTokens(refresh, db, transactions, clients, authorizations) : provider)))
            .authorizationEndpoint(endpoint -> endpoint.consentPage(site.origin() + CONSENT)
                .authorizationRequestConverter(request -> {
                   var authorization = (OAuth2AuthorizationCodeRequestAuthenticationToken) converter.convert(request);
                   if (authorization == null) return null;
                   var scopes = new HashSet<>(authorization.getScopes());
                   if (!scopes.isEmpty() && !scopes.equals(Set.of(McpClients.OFFLINE_ACCESS))) return authorization;
                   scopes.addAll(Set.of(McpClients.READ, McpClients.WRITE));
                   return new OAuth2AuthorizationCodeRequestAuthenticationToken(authorization.getAuthorizationUri(),
                       authorization.getClientId(), (Authentication) authorization.getPrincipal(),
                       authorization.getRedirectUri(), authorization.getState(), scopes,
                       authorization.getAdditionalParameters());
                })
                .authorizationResponseHandler((request, response, authentication) -> {
                  var result = (OAuth2AuthorizationCodeRequestAuthenticationToken) authentication;
                  var redirect = UriComponentsBuilder.fromUriString(result.getRedirectUri())
                      .queryParam("code", encode(result.getAuthorizationCode().getTokenValue()))
                      .queryParam("iss", encode(site.origin()));
                  if (result.getState() != null) redirect.queryParam("state", encode(result.getState()));
                  response.sendRedirect(redirect.build(true).toUriString());
                })
                .errorResponseHandler((request, response, failure) -> {
                  var error = ((OAuth2AuthenticationException) failure).getError();
                  if (failure instanceof org.springframework.security.oauth2.server.authorization.authentication.OAuth2AuthorizationCodeRequestAuthenticationException invalid
                      && invalid.getAuthorizationCodeRequestAuthentication() != null
                      && invalid.getAuthorizationCodeRequestAuthentication().getRedirectUri() != null) {
                    var result = invalid.getAuthorizationCodeRequestAuthentication();
                    var redirect = UriComponentsBuilder.fromUriString(result.getRedirectUri())
                        .queryParam("error", encode(error.getErrorCode())).queryParam("iss", encode(site.origin()));
                    if (result.getState() != null) redirect.queryParam("state", encode(result.getState()));
                    response.sendRedirect(redirect.build(true).toUriString());
                  } else {
                    response.sendError(400, error.getErrorCode());
                  }
                })))
        .addFilterAfter(new OAuthRequests(site, db, transactions, csrfTokens), CsrfFilter.class)
        .build();
  }

  private static Authentication browserLogin(Authentication authentication, JdbcAccounts accounts, AccountGuard guard) {
    var email = authentication.getName();
    var password = authentication.getCredentials().toString();
    if (email.isBlank() || email.length() > 254 || password.isBlank() || password.length() > 72)
      throw new BadCredentialsException("Invalid credentials");
    try {
      var account = guard.login(email, (HttpServletRequest) authentication.getDetails(),
          () -> accounts.verifyCredentials(email, password));
      var principal = UsernamePasswordAuthenticationToken.authenticated(
          account.id() + ":" + account.version(), null, List.of());
      // A non-null detail keeps ProviderManager from copying the live HTTP request.
      principal.setDetails("");
      return principal;
    } catch (ResponseStatusException | com.nummivio.infrastructure.RateLimits.Exceeded
        | com.nummivio.infrastructure.PasswordWork.Busy e) {
      throw new BadCredentialsException("Unable to sign in");
    }
  }

  static boolean current(JdbcTemplate db, String principal) {
    if (principal.length() < 38 || principal.charAt(36) != ':') return false;
    try {
      return Boolean.TRUE.equals(db.queryForObject(
          "select exists(select 1 from users where id=? and token_version=?)", Boolean.class,
          UUID.fromString(principal.substring(0, 36)), Integer.parseInt(principal.substring(37))));
    } catch (IllegalArgumentException invalid) {
      return false;
    }
  }

  private static String encode(String parameter) {
    return UriUtils.encode(parameter, StandardCharsets.UTF_8);
  }

  /** Require fresh explicit consent for each new authorization. */
  private static final class UnrememberedConsent implements OAuth2AuthorizationConsentService {
    @Override public void save(OAuth2AuthorizationConsent consent) {}
    @Override public void remove(OAuth2AuthorizationConsent consent) {}
    @Override public OAuth2AuthorizationConsent findById(String client, String principal) { return null; }
  }

  private static final class OAuthRequests extends OncePerRequestFilter {
    private final Site site;
    private final JdbcTemplate db;
    private final TransactionTemplate transactions;
    private final HttpSessionCsrfTokenRepository csrfTokens;

    private OAuthRequests(Site site, JdbcTemplate db, TransactionTemplate transactions,
        HttpSessionCsrfTokenRepository csrfTokens) {
      this.site = site;
      this.db = db;
      this.transactions = transactions;
      this.csrfTokens = csrfTokens;
    }

    @Override
    protected void doFilterInternal(HttpServletRequest request, HttpServletResponse response, FilterChain chain)
        throws ServletException, IOException {
      String path = request.getServletPath();
      boolean token = TOKEN.equals(path) && "POST".equals(request.getMethod());
      boolean consent = AUTHORIZE.equals(path) && "POST".equals(request.getMethod());
      if (AUTHORIZE.equals(path) || token) {
        var resource = request.getParameterValues("resource");
        if (resource != null && !List.of(resource).equals(List.of(site.resource()))) {
          response.setStatus(400);
          response.setContentType("application/json");
          response.getWriter().write("{\"error\":\"invalid_target\"}");
          return;
        }
      }
      if (consent && request.getParameter("response_type") == null && !validCsrf(request)) {
        response.sendError(403);
        return;
      }
      // Refresh locks its own grant inside McpRefreshTokens.
      boolean codeExchange = token && "authorization_code".equals(request.getParameter("grant_type"));
      var key = codeExchange ? request.getParameter("code")
          : consent && request.getParameter("response_type") == null ? request.getParameter("state") : null;
      if (key == null || key.length() > 500) {
        chain.doFilter(request, response);
        return;
      }
      var column = codeExchange ? "authorization_code_value" : "state";
      try {
        transactions.executeWithoutResult(status -> {
          db.queryForList("select id from oauth2_authorization where " + column + "=? for update", String.class, key);
          try {
            chain.doFilter(request, response);
          } catch (IOException e) {
            throw new UncheckedIOException(e);
          } catch (ServletException e) {
            throw new IllegalStateException(e);
          }
        });
      } catch (UncheckedIOException e) {
        throw e.getCause();
      }
    }

    private boolean validCsrf(HttpServletRequest request) {
      var token = csrfTokens.loadToken(request);
      if (token == null) return false;
      var value = new XorCsrfTokenRequestAttributeHandler().resolveCsrfTokenValue(request, token);
      return value != null && MessageDigest.isEqual(value.getBytes(StandardCharsets.UTF_8),
          token.getToken().getBytes(StandardCharsets.UTF_8));
    }
  }
}
