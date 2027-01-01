package com.nummivio.mcp;

import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.authentication.AuthenticationProvider;
import org.springframework.security.core.Authentication;
import org.springframework.security.oauth2.core.ClientAuthenticationMethod;
import org.springframework.security.oauth2.core.OAuth2AuthenticationException;
import org.springframework.security.oauth2.server.authorization.OAuth2AuthorizationService;
import org.springframework.security.oauth2.server.authorization.authentication.OAuth2ClientAuthenticationToken;
import org.springframework.security.oauth2.server.authorization.authentication.OAuth2RefreshTokenAuthenticationProvider;
import org.springframework.security.oauth2.server.authorization.authentication.OAuth2RefreshTokenAuthenticationToken;
import org.springframework.transaction.support.TransactionTemplate;

/** Bind public refresh requests to the original grant and serialize rotation and replay handling. */
final class McpRefreshTokens implements AuthenticationProvider {
  private final OAuth2RefreshTokenAuthenticationProvider delegate;
  private final JdbcTemplate db;
  private final TransactionTemplate transactions;
  private final McpClients clients;
  private final OAuth2AuthorizationService authorizations;

  McpRefreshTokens(OAuth2RefreshTokenAuthenticationProvider delegate, JdbcTemplate db,
      TransactionTemplate transactions, McpClients clients, OAuth2AuthorizationService authorizations) {
    this.delegate = delegate;
    this.db = db;
    this.transactions = transactions;
    this.clients = clients;
    this.authorizations = authorizations;
  }

  @Override
  public Authentication authenticate(Authentication authentication) {
    var request = (OAuth2RefreshTokenAuthenticationToken) authentication;
    if (!(request.getAdditionalParameters().get("client_id") instanceof String clientId)
        || clientId.isBlank() || clientId.length() > 500)
      throw new OAuth2AuthenticationException("invalid_request");
    if (!request.getRefreshToken().matches("[A-Za-z0-9_-]{43}"))
      throw new OAuth2AuthenticationException("invalid_grant");

    var result = transactions.execute(status -> rotate(request, clientId));
    // Commit replay revocation before sending the OAuth error.
    if (result == null) throw new OAuth2AuthenticationException("invalid_grant");
    return result;
  }

  private Authentication rotate(OAuth2RefreshTokenAuthenticationToken request, String clientId) {
    var raw = request.getRefreshToken();
    // The same snapshot finds either the current token or its consumed digest.
    var ids = db.queryForList("""
        select id from oauth2_authorization
        where id in (
          select id from oauth2_authorization where refresh_token_value=?
          union all
          select authorization_id from mcp_used_refresh_tokens where token_digest=sha256(convert_to(?, 'UTF8'))
        )
        for update
        """, String.class, raw, raw);
    if (ids.isEmpty()) return null;
    var grant = authorizations.findById(ids.getFirst());
    var client = clients.findById(grant.getRegisteredClientId());
    if (client == null || !client.getClientId().equals(clientId)
        || !client.getClientAuthenticationMethods().contains(ClientAuthenticationMethod.NONE)
        || !McpSecurity.current(db, grant.getPrincipalName())) return null;

    var refresh = grant.getRefreshToken();
    if (refresh == null || !refresh.getToken().getTokenValue().equals(raw)) {
      authorizations.remove(grant);
      return null;
    }

    // A public refresh uses token possession and the bound client ID, without another PKCE exchange.
    var principal = new OAuth2ClientAuthenticationToken(client, ClientAuthenticationMethod.NONE, null);
    var result = delegate.authenticate(new OAuth2RefreshTokenAuthenticationToken(
        raw, principal, request.getScopes(), request.getAdditionalParameters()));
    db.update("""
        insert into mcp_used_refresh_tokens (token_digest, authorization_id)
        values (sha256(convert_to(?, 'UTF8')), ?)
        """, raw, grant.getId());
    return result;
  }

  @Override
  public boolean supports(Class<?> type) {
    return delegate.supports(type);
  }
}
