package com.nummivio.mcp;

import static com.nummivio.mcp.McpSecurity.*;
import static org.springframework.web.util.HtmlUtils.htmlEscape;

import java.net.URI;
import java.security.Principal;
import java.util.Set;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.oauth2.core.endpoint.OAuth2AuthorizationRequest;
import org.springframework.security.oauth2.server.authorization.OAuth2AuthorizationService;
import org.springframework.security.oauth2.server.authorization.OAuth2TokenType;
import org.springframework.security.web.csrf.CsrfToken;
import org.springframework.util.StringUtils;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.server.ResponseStatusException;
import org.springframework.web.servlet.view.RedirectView;

@RestController
@ConditionalOnProperty(name = "app.mcp.enabled", havingValue = "true")
class McpBrowser {
  private final McpClients clients;
  private final OAuth2AuthorizationService authorizations;
  private final JdbcTemplate db;

  McpBrowser(McpClients clients, OAuth2AuthorizationService authorizations, JdbcTemplate db) {
    this.clients = clients;
    this.authorizations = authorizations;
    this.db = db;
  }

  @GetMapping(path = LOGIN, produces = MediaType.TEXT_HTML_VALUE)
  String login(CsrfToken csrf, @RequestParam(required = false) String error) {
    return page("Sign in to Nummivio", (error == null ? "" : "<p>Could not sign in. Check your details or try again later.</p>")
        + """
        <form method="post" action="/mcp/login">
          %s
          <p><label>Email <input type="email" name="username" maxlength="254" autocomplete="username" required></label></p>
          <p><label>Password <input type="password" name="password" maxlength="72" autocomplete="current-password" required></label></p>
          <button>Sign in</button>
        </form>
        """.formatted(csrf(csrf)));
  }

  @GetMapping(path = CONSENT, produces = MediaType.TEXT_HTML_VALUE)
  ResponseEntity<String> consent(Principal user, CsrfToken csrf, @RequestParam("client_id") String clientId,
      @RequestParam String state) {
    requireCurrent(user);
    var pending = state.length() > 500 ? null : authorizations.findByToken(state, new OAuth2TokenType("state"));
    if (pending == null || !pending.getPrincipalName().equals(user.getName()))
      throw new ResponseStatusException(HttpStatus.BAD_REQUEST);
    var client = clients.findById(pending.getRegisteredClientId());
    if (client == null || !client.getClientId().equals(clientId))
      throw new ResponseStatusException(HttpStatus.BAD_REQUEST);
    var request = (OAuth2AuthorizationRequest) pending.getAttribute(OAuth2AuthorizationRequest.class.getName());
    var redirect = request.getRedirectUri();
    var callback = URI.create(StringUtils.hasText(redirect) ? redirect : client.getRedirectUris().iterator().next());
    // Chromium applies form-action to the redirect from the consent submission.
    var policy = BROWSER_POLICY + " " + callback.getScheme() + "://" + callback.getRawAuthority();
    Set<String> scopes = request.getScopes();
    var name = htmlEscape(client.getClientName());
    var publisher = htmlEscape(client.getClientId());
    var read = scopes.contains(McpClients.READ)
        ? hidden("scope", McpClients.READ) + "<p>Read financial data and account settings.</p>" : "";
    var write = scopes.contains(McpClients.WRITE)
        ? "<p><label><input type=\"checkbox\" name=\"scope\" value=\"" + McpClients.WRITE
            + "\"> Also allow changes to financial data and account settings.</label></p>" : "";
    var fields = csrf(csrf) + hidden("client_id", clientId) + hidden("state", state);
    return ResponseEntity.ok().header("Content-Security-Policy", policy).body(page("Connect " + name, """
        <p>Client ID: <code>%s</code></p>
        <form method="post" action="/oauth2/authorize">%s%s%s<button>Connect</button></form>
        <form method="post" action="/oauth2/authorize">%s<button>Deny</button></form>
        """.formatted(publisher, fields, read, write, fields)));
  }

  @GetMapping(path = CONNECTIONS, produces = MediaType.TEXT_HTML_VALUE)
  String connections(Principal user, CsrfToken csrf) {
    requireCurrent(user);
    var rows = db.queryForList("""
        select distinct c.id, c.client_name
        from oauth2_authorization a join oauth2_registered_client c on a.registered_client_id=c.id
        where a.principal_name=? and a.access_token_expires_at > now()
        order by c.client_name
        """, user.getName());
    var body = new StringBuilder("<p>Choose a client to revoke its Nummivio access.</p>");
    if (rows.isEmpty()) body.append("<p>No active connections.</p>");
    for (var row : rows) body.append("""
        <form method="post" action="/mcp/connections">%s%s
          <p>%s <button>Disconnect</button></p>
        </form>
        """.formatted(csrf(csrf), hidden("client", (String) row.get("id")), htmlEscape((String) row.get("client_name"))));
    return page("MCP connections", body.toString());
  }

  @PostMapping(CONNECTIONS)
  RedirectView revoke(Principal user, @RequestParam String client) {
    requireCurrent(user);
    db.update("delete from oauth2_authorization where principal_name=? and registered_client_id=?",
        user.getName(), client);
    return new RedirectView(CONNECTIONS);
  }

  private void requireCurrent(Principal principal) {
    if (!current(db, principal.getName())) throw new ResponseStatusException(HttpStatus.UNAUTHORIZED);
  }

  private static String page(String title, String content) {
    return """
        <!doctype html><html lang="en"><head><meta charset="utf-8">
        <meta name="viewport" content="width=device-width,initial-scale=1">
        <title>%s</title></head><body><main><h1>%s</h1>%s</main></body></html>
        """.formatted(title, title, content);
  }

  private static String csrf(CsrfToken csrf) {
    return hidden(csrf.getParameterName(), csrf.getToken());
  }

  private static String hidden(String name, String value) {
    return "<input type=\"hidden\" name=\"" + htmlEscape(name) + "\" value=\"" + htmlEscape(value) + "\">";
  }
}
