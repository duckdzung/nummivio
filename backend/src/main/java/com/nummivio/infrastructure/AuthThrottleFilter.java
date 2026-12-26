package com.nummivio.infrastructure;

import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import java.io.IOException;
import java.time.Clock;
import java.time.Duration;
import java.util.Map;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.core.Ordered;
import org.springframework.core.annotation.Order;
import org.springframework.stereotype.Component;
import org.springframework.web.filter.OncePerRequestFilter;

/** No credentials, request bodies or tokens are logged or retained. Proxy must replace client forwarding headers. */
@Component
@Order(Ordered.HIGHEST_PRECEDENCE + 50)
@ConditionalOnProperty(name = "app.auth-throttle.enabled", havingValue = "true")
public final class AuthThrottleFilter extends OncePerRequestFilter {
  private static final Map<String, Integer> LIMITS = Map.of(
      "/api/v1/auth/login", 12,
      "/api/v1/auth/register", 5,
      "/api/v1/auth/forgot-password", 5,
      "/api/v1/auth/reset-password", 10,
      "/api/v1/auth/refresh", 120);
  private final AuthThrottle throttle = new AuthThrottle(Clock.systemUTC(), Duration.ofMinutes(5), 10000);

  @Override
  protected void doFilterInternal(HttpServletRequest request, HttpServletResponse response, FilterChain chain)
      throws ServletException, IOException {
    String path = request.getServletPath();
    Integer limit = LIMITS.get(path);
    if (limit != null && "POST".equals(request.getMethod())) {
      // The production proxy overwrites X-Real-IP; backend is not published. Direct
      // local requests use the servlet's peer address. Never trust arbitrary XFF chains.
      String ip = request.getRemoteAddr();
      String forwarded = request.getHeader("X-Real-IP");
      // Only trust the dedicated reverse-proxy header when the explicit topology flag is enabled below.
      if (trustProxy && forwarded != null && forwarded.length() <= 64 && forwarded.matches("[0-9A-Fa-f.:]+")) ip = forwarded;
      long retry = throttle.use(ip + "|" + path, limit);
      if (retry > 0) {
        response.setStatus(429);
        response.setHeader("Retry-After", Long.toString(retry));
        response.setHeader("Cache-Control", "no-store");
        response.setContentType("application/json;charset=UTF-8");
        response.getWriter().write("{\"code\":\"TOO_MANY_REQUESTS\",\"message\":\"Quá nhiều yêu cầu. Vui lòng thử lại sau.\"}");
        return;
      }
    }
    chain.doFilter(request, response);
  }
  private final boolean trustProxy;
  public AuthThrottleFilter(@org.springframework.beans.factory.annotation.Value("${app.auth-throttle.trust-proxy:false}") boolean trustProxy) {
    this.trustProxy = trustProxy;
  }
}
