package com.nummivio.mcp;

import static com.nummivio.mcp.McpPage.page;
import static com.nummivio.mcp.McpSecurity.AUTHORIZE;
import static com.nummivio.mcp.McpSecurity.CONNECTIONS;
import static com.nummivio.mcp.McpSecurity.CONSENT;
import static com.nummivio.mcp.McpSecurity.LOGIN;
import static com.nummivio.mcp.McpSecurity.current;
import static org.springframework.web.util.HtmlUtils.htmlEscape;

import jakarta.servlet.RequestDispatcher;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import java.io.IOException;
import java.net.URI;
import java.security.Principal;
import java.util.Map;
import java.util.Set;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.boot.webmvc.autoconfigure.error.ErrorViewResolver;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.oauth2.core.endpoint.OAuth2AuthorizationRequest;
import org.springframework.security.oauth2.server.authorization.OAuth2Authorization;
import org.springframework.security.oauth2.server.authorization.OAuth2AuthorizationService;
import org.springframework.security.oauth2.server.authorization.OAuth2TokenType;
import org.springframework.security.web.csrf.CsrfToken;
import org.springframework.util.StringUtils;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.server.ResponseStatusException;
import org.springframework.web.servlet.ModelAndView;
import org.springframework.web.servlet.view.RedirectView;

@RestController
@ConditionalOnProperty(name = "app.mcp.enabled", havingValue = "true")
class McpBrowser implements ErrorViewResolver {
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
    var alert = error == null ? "" : """
        <p role="alert">Không đăng nhập được. Hãy kiểm tra email và mật khẩu hoặc thử lại sau.</p>
        """;
    return page("Đăng nhập", McpPage.LOGIN_ART, """
        <p>Dùng tài khoản Nummivio để quản lý kết nối MCP.</p>
        <form class="stack" method="post" action="/mcp/login">
          %s%s
          <label>Email
            <input type="email" name="username" maxlength="254" autocomplete="username" required>
          </label>
          <div>
            <label for="password">Mật khẩu</label>
            <div class="password">
              <input id="password" type="password" name="password" maxlength="72" autocomplete="current-password" required>
              <button type="button" hidden aria-label="Hiện mật khẩu">
                <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor"
                     stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                  <path d="M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12zM15 12a3 3 0 1 1-6 0 3 3 0 0 1 6 0z"/>
                  <path d="M3 3l18 18"/>
                </svg>
              </button>
            </div>
          </div>
          <button>Đăng nhập</button>
        </form>
        """.formatted(csrf(csrf), alert));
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
    var policy = McpPage.POLICY + " " + callback.getScheme() + "://" + callback.getRawAuthority();
    Set<String> scopes = request.getScopes();
    var name = htmlEscape(client.getClientName());
    var host = clientId.startsWith("https:") ? URI.create(clientId).getHost() : null;
    var publisher = host == null ? htmlEscape(clientId) : """
        <details><summary>%s</summary><code>%s</code></details>
        """.formatted(htmlEscape(host), htmlEscape(clientId));
    var read = scopes.contains(McpClients.READ) ? """
        <label class="permission">
          %s<input type="checkbox" checked disabled>
          <span><strong>Xem dữ liệu <small>Bắt buộc</small></strong>Đọc thông tin tài chính và cài đặt tài khoản.</span>
        </label>
        """.formatted(hidden("scope", McpClients.READ)) : "";
    var write = scopes.contains(McpClients.WRITE) ? """
        <label class="permission">
          <input type="checkbox" name="scope" value="%s" autocomplete="off">
          <span><strong>Cho phép chỉnh sửa</strong>Thêm, sửa, xóa dữ liệu tài chính và thay đổi cài đặt tài khoản.</span>
        </label>
        """.formatted(McpClients.WRITE) : "";
    var fields = csrf(csrf) + hidden("client_id", clientId) + hidden("state", state);
    var offline = scopes.contains(McpClients.OFFLINE_ACCESS) ? hidden("scope", McpClients.OFFLINE_ACCESS) : "";
    return ResponseEntity.ok().header("Content-Security-Policy", policy).body(page(
        "Kết nối với " + name + "?", McpPage.CONSENT_ART, """
        %s
        <form id="connect" method="post" action="/oauth2/authorize">
          %s%s<div class="permissions">%s%s</div>
        </form>
        <p class="note">Ứng dụng có thể tự gia hạn quyền truy cập. Kết nối hết hạn sau 30 ngày kể từ lần gia hạn gần nhất. Bạn có thể ngắt kết nối bất cứ lúc nào.</p>
        <div class="actions">
          <form method="post" action="/oauth2/authorize">%s<button class="secondary">Từ chối</button></form>
          <button form="connect">Kết nối</button>
        </div>
        """.formatted(publisher, fields, offline, read, write, fields)));
  }

  @GetMapping(path = CONNECTIONS, produces = MediaType.TEXT_HTML_VALUE)
  String connections(Principal user, CsrfToken csrf) {
    requireCurrent(user);
    var rows = db.queryForList("""
        select distinct c.id, c.client_name
        from oauth2_authorization a join oauth2_registered_client c on a.registered_client_id=c.id
        where a.principal_name=?
          and a.refresh_token_metadata::jsonb ->> ? is distinct from 'true'
          and (a.refresh_token_expires_at > now()
               or (a.access_token_expires_at > now()
                   and a.access_token_metadata::jsonb ->> ? is distinct from 'true'))
        order by c.client_name
        """, user.getName(), OAuth2Authorization.Token.INVALIDATED_METADATA_NAME,
        OAuth2Authorization.Token.INVALIDATED_METADATA_NAME);
    var body = new StringBuilder(rows.isEmpty()
        ? "<p>Chưa có ứng dụng nào kết nối. Hãy bắt đầu từ ứng dụng bạn muốn dùng với Nummivio.</p>"
        : "<p>Ngắt kết nối để thu hồi quyền truy cập của ứng dụng ngay lập tức.</p>");
    for (var row : rows) body.append("""
        <form class="connection" method="post" action="/mcp/connections">%s%s
          <strong>%s</strong><button class="secondary">Ngắt kết nối</button>
        </form>
        """.formatted(csrf(csrf), hidden("client", (String) row.get("id")), htmlEscape((String) row.get("client_name"))));
    return page("Kết nối MCP", McpPage.CONNECTIONS_ART, body.toString());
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

  @ExceptionHandler(produces = MediaType.TEXT_HTML_VALUE)
  void browserError(ResponseStatusException error, HttpServletResponse response) throws IOException {
    response.sendError(error.getStatusCode().value());
  }

  @Override
  public ModelAndView resolveErrorView(HttpServletRequest request, HttpStatus status, Map<String, Object> model) {
    var path = request.getAttribute(RequestDispatcher.ERROR_REQUEST_URI);
    if (!(path instanceof String uri) || !Set.of(AUTHORIZE, LOGIN, CONSENT, CONNECTIONS).contains(uri))
      return null;
    return new ModelAndView((ignored, req, response) -> {
      response.setContentType("text/html;charset=UTF-8");
      response.setHeader("Content-Security-Policy", McpPage.POLICY);
      response.getWriter().write(page("Không thể tiếp tục", McpPage.ERROR_ART, """
          <p>Yêu cầu có thể đã hết hạn hoặc đã được dùng. Hãy quay lại ứng dụng và bắt đầu kết nối mới.</p>
          <a class="button" href="/mcp/connections">Xem kết nối MCP</a>
          """));
    });
  }

  private static String csrf(CsrfToken csrf) {
    return hidden(csrf.getParameterName(), csrf.getToken());
  }

  private static String hidden(String name, String value) {
    return "<input type=\"hidden\" name=\"" + htmlEscape(name) + "\" value=\"" + htmlEscape(value) + "\">";
  }
}
