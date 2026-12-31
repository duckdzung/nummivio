package com.nummivio.infrastructure;

import com.nummivio.infrastructure.RateLimits.Rule;
import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import java.io.IOException;
import java.security.Principal;
import org.springframework.web.filter.OncePerRequestFilter;

/** Limits by signed-in user. Runs inside the security chain, so it is not a component. */
public final class UserThrottleFilter extends OncePerRequestFilter {
  private final RateLimits limits;

  UserThrottleFilter(RateLimits limits) {
    this.limits = limits;
  }

  public static Rule rule(String method, String path) {
    if (method.equals("GET") || method.equals("HEAD")) {
      if (path.equals("/api/v1/backup")) return Rule.BACKUP_BY_USER;
      return path.startsWith("/api/v1/app-updates/") && path.endsWith("/apk")
          ? Rule.APP_DOWNLOAD_BY_USER : Rule.READ_BY_USER;
    }
    if (path.equals("/api/v1/backup/restore")) return Rule.RESTORE_BY_USER;
    return method.equals("POST") && path.equals("/api/v1/transactions")
        ? Rule.ENTRY_BY_USER : Rule.WRITE_BY_USER;
  }

  @Override
  protected void doFilterInternal(HttpServletRequest request, HttpServletResponse response, FilterChain chain)
      throws ServletException, IOException {
    Principal user = request.getUserPrincipal();
    String path = request.getServletPath();
    if (user != null && path.startsWith("/api/v1/") && !path.startsWith("/api/v1/auth/")) {
      long retry = limits.use(rule(request.getMethod(), path), user.getName());
      if (retry > 0) {
        AuthThrottleFilter.reject(response, retry);
        return;
      }
    }
    chain.doFilter(request, response);
  }
}
