package com.nummivio.mcp;

import static java.nio.charset.StandardCharsets.UTF_8;

import java.io.IOException;
import java.io.UncheckedIOException;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.util.Base64;
import org.springframework.core.io.ClassPathResource;

final class McpPage {
  // Inline the app's Clarity 02 vectors so the OAuth pages need no public asset routes.
  static final String LOGIN_ART = asset("onboarding.svg");
  static final String CONSENT_ART = asset("secure.svg");
  static final String CONNECTIONS_ART = asset("data-transfer.svg");
  static final String ERROR_ART = asset("error.svg");
  private static final String WORDMARK = asset("wordmark.svg");
  private static final String STYLE = asset("auth.css");
  private static final String SCRIPT = asset("auth.js");
  static final String POLICY = "default-src 'none'; base-uri 'none'; frame-ancestors 'none'; "
      + "style-src " + hash(STYLE) + "; script-src " + hash(SCRIPT) + "; form-action 'self'";

  private McpPage() {}

  static String page(String title, String illustration, String content) {
    return """
        <!doctype html>
        <html lang="vi"><head>
          <meta charset="utf-8">
          <meta name="viewport" content="width=device-width,initial-scale=1">
          <title>%s · Nummivio</title>
          <style>%s</style>
        </head><body>
          <main>
            <div class="brand" role="img" aria-label="Nummivio">%s</div>
            <div class="art" aria-hidden="true">%s</div>
            <h1>%s</h1>
            %s
          </main>
          <script>%s</script>
        </body></html>
        """.formatted(title, STYLE, WORDMARK, illustration, title, content, SCRIPT);
  }

  private static String asset(String file) {
    try {
      return new ClassPathResource("mcp/" + file).getContentAsString(UTF_8).replace("\r\n", "\n");
    } catch (IOException e) {
      throw new UncheckedIOException(e);
    }
  }

  private static String hash(String content) {
    try {
      var digest = MessageDigest.getInstance("SHA-256").digest(content.getBytes(UTF_8));
      return "'sha256-" + Base64.getEncoder().encodeToString(digest) + "'";
    } catch (NoSuchAlgorithmException e) {
      throw new IllegalStateException(e);
    }
  }
}
