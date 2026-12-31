package com.nummivio.infrastructure;

import com.nummivio.infrastructure.RateLimits.Rule;
import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import java.io.IOException;
import java.util.Map;
import org.springframework.core.Ordered;
import org.springframework.core.annotation.Order;
import org.springframework.stereotype.Component;
import org.springframework.web.filter.OncePerRequestFilter;

/** Limits by caller address, before any token or password work. Nothing from the request is logged. */
@Component
@Order(Ordered.HIGHEST_PRECEDENCE + 50)
public final class AuthThrottleFilter extends OncePerRequestFilter {
  private static final Map<String, Rule> RULES = Map.of(
      "/api/v1/auth/login", Rule.LOGIN_BY_ADDRESS,
      "/api/v1/auth/register", Rule.REGISTER_BY_ADDRESS,
      "/api/v1/auth/forgot-password", Rule.FORGOT_BY_ADDRESS,
      "/api/v1/auth/reset-password", Rule.RESET_BY_ADDRESS,
      "/api/v1/auth/verify-email", Rule.VERIFY_BY_ADDRESS,
      "/api/v1/auth/refresh", Rule.REFRESH_BY_ADDRESS,
      "/mcp/login", Rule.LOGIN_BY_ADDRESS,
      "/oauth2/token", Rule.REFRESH_BY_ADDRESS);
  private final RateLimits limits;
  private final ClientAddress clients;

  public AuthThrottleFilter(RateLimits limits, ClientAddress clients) {
    this.limits = limits;
    this.clients = clients;
  }

  @Override
  protected void doFilterInternal(HttpServletRequest request, HttpServletResponse response, FilterChain chain)
      throws ServletException, IOException {
    String path = request.getServletPath();
    // The proxy and container health checks share one address and must keep working.
    if (path.startsWith("/api/") || path.equals("/mcp") || path.startsWith("/mcp/")
        || path.startsWith("/oauth2/") || path.startsWith("/.well-known/oauth-")) {
      String address = clients.key(request);
      long retry = limits.use(Rule.ANY_BY_ADDRESS, address);
      Rule rule = "POST".equals(request.getMethod()) ? RULES.get(path) : null;
      if (retry == 0 && rule != null) retry = limits.use(rule, address);
      if (retry > 0) {
        reject(response, retry);
        return;
      }
    }
    chain.doFilter(request, response);
  }

  static void reject(HttpServletResponse response, long retry) throws IOException {
    response.setStatus(429);
    response.setHeader("Retry-After", Long.toString(retry));
    response.setHeader("Cache-Control", "no-store");
    response.setContentType("application/json;charset=UTF-8");
    response.getWriter().write("{\"code\":\"TOO_MANY_REQUESTS\",\"message\":\"" + RateLimits.MESSAGE + "\"}");
  }
}
