package com.nummivio.infrastructure;

import jakarta.servlet.http.HttpServletRequest;
import java.net.Inet6Address;
import java.net.InetAddress;
import java.net.UnknownHostException;
import java.util.Arrays;
import java.util.HexFormat;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

/** The caller's network, used only as an in-memory limit key. */
@Component
public final class ClientAddress {
  private final boolean trustProxy;

  public ClientAddress(@Value("${app.auth-throttle.trust-proxy:false}") boolean trustProxy) {
    this.trustProxy = trustProxy;
  }

  public String key(HttpServletRequest request) {
    // The production proxy overwrites X-Real-IP; backend is not published. Direct
    // local requests use the servlet's peer address. Never trust arbitrary XFF chains.
    String forwarded = trustProxy ? request.getHeader("X-Real-IP") : null;
    boolean usable = forwarded != null && forwarded.length() <= 64 && forwarded.matches("[0-9A-Fa-f.:]+");
    return network(usable ? forwarded : request.getRemoteAddr());
  }

  /** One IPv6 subscriber controls at least a /64, so all of its addresses share a key. */
  static String network(String address) {
    // Without a colon this could be a host name, which getByName would look up.
    if (address.indexOf(':') < 0) return address;
    try {
      InetAddress parsed = InetAddress.getByName(address);
      return parsed instanceof Inet6Address
          ? HexFormat.of().formatHex(Arrays.copyOf(parsed.getAddress(), 8)) + "/64"
          : parsed.getHostAddress();
    } catch (UnknownHostException e) {
      return address;
    }
  }
}
