package com.nummivio.infrastructure;

import com.nummivio.application.Accounts;
import com.nummivio.application.StarterCategories;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.security.SecureRandom;
import java.time.Instant;
import java.time.ZoneId;
import java.util.Base64;
import java.util.HexFormat;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.security.oauth2.jose.jws.MacAlgorithm;
import org.springframework.security.oauth2.jwt.JwsHeader;
import org.springframework.security.oauth2.jwt.JwtClaimsSet;
import org.springframework.security.oauth2.jwt.JwtEncoder;
import org.springframework.security.oauth2.jwt.JwtEncoderParameters;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

@Service
@Transactional
public class JdbcAccounts implements Accounts {
  private final JdbcTemplate db;
  private final BCryptPasswordEncoder passwords;
  private final JwtEncoder jwt;
  private final SecureRandom random = new SecureRandom();
  private final String dummyHash;
  static final int MAX_SESSIONS = 20;

  public JdbcAccounts(JdbcTemplate db, BCryptPasswordEncoder passwords, JwtEncoder jwt) {
    this.db = db;
    this.passwords = passwords;
    this.jwt = jwt;
    dummyHash = passwords.encode(UUID.randomUUID().toString());
  }

  public Map<String, Object> me(UUID id) {
    return db.queryForMap(
        "select id,email,display_name as \"displayName\",currency,locale,timezone from users where"
            + " id=?",
        id);
  }

  public Map<String, Object> register(String email, String password, String name) {
    if (password.getBytes(StandardCharsets.UTF_8).length > 72) throw new IllegalArgumentException();
    return open(email, passwords.encode(password), name);
  }

  public Map<String, Object> open(String email, String passwordHash, String name) {
    UUID id = UUID.randomUUID();
    db.update(
        "insert into users(id,email,password_hash,display_name) values(?,?,?,?)",
        id,
        email.trim().toLowerCase(Locale.ROOT),
        passwordHash,
        name.trim());
    seedCategories(id, "EXPENSE", StarterCategories.EXPENSE, null);
    seedCategories(id, "INCOME", StarterCategories.INCOME, null);
    return issue(id);
  }

  private void seedCategories(
      UUID owner, String type, List<StarterCategories.Item> items, UUID parent) {
    for (var item : items) {
      UUID id = UUID.randomUUID();
      db.update(
          "insert into categories(id,user_id,type,name,icon,parent_id) values(?,?,?,?,?,?)",
          id,
          owner,
          type,
          item.name(),
          item.icon(),
          parent);
      seedCategories(owner, type, item.children(), id);
    }
  }

  public Map<String, Object> login(String email, String password) {
    return issue(verifyCredentials(email, password).id());
  }

  public record VerifiedAccount(UUID id, int version) {}

  public VerifiedAccount verifyCredentials(String email, String password) {
    var rows =
        db.queryForList(
            "select id,password_hash,token_version from users where email=? for share",
            email.trim().toLowerCase(Locale.ROOT));
    String hash = rows.isEmpty() ? dummyHash : (String) rows.get(0).get("password_hash");
    if (password.getBytes(StandardCharsets.UTF_8).length > 72
        || !passwords.matches(password, hash)
        || rows.isEmpty()) throw denied();
    return new VerifiedAccount(
        (UUID) rows.getFirst().get("id"), (Integer) rows.getFirst().get("token_version"));
  }

  static ResponseStatusException denied() {
    return new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Invalid credentials");
  }

  static String digest(String t) {
    try {
      return HexFormat.of()
          .formatHex(
              MessageDigest.getInstance("SHA-256").digest(t.getBytes(StandardCharsets.US_ASCII)));
    } catch (NoSuchAlgorithmException e) {
      throw new IllegalStateException(e);
    }
  }

  public Map<String, Object> refresh(String token) {
    var ids =
        db.queryForList(
            "select u.id from users u join refresh_tokens r on r.user_id=u.id where token_hash=?"
                + " and expires_at>now() for update of u",
            UUID.class,
            digest(token));
    if (ids.isEmpty()
        || db.update(
                "delete from refresh_tokens where token_hash=? and expires_at>now()", digest(token))
            != 1) throw denied();
    return issue(ids.get(0));
  }

  public void logout(String token) {
    db.update("delete from refresh_tokens where token_hash=?", digest(token));
  }

  private Map<String, Object> issue(UUID id) {
    var now = Instant.now();
    var claims =
        JwtClaimsSet.builder()
            .issuer("nummivio")
            .subject(id.toString())
            .claim(
                "ver",
                db.queryForObject(
                    "select token_version from users where id=? for share", Integer.class, id))
            .issuedAt(now)
            .expiresAt(now.plusSeconds(900))
            .build();
    String access =
        jwt.encode(JwtEncoderParameters.from(JwsHeader.with(MacAlgorithm.HS256).build(), claims))
            .getTokenValue();
    byte[] bytes = new byte[32];
    random.nextBytes(bytes);
    String refresh = Base64.getUrlEncoder().withoutPadding().encodeToString(bytes);
    db.update(
        "insert into refresh_tokens values(?,?,now()+interval '30 days')", digest(refresh), id);
    // Repeated sign-ins end the oldest sessions instead of piling up for 30 days.
    db.update(
        "delete from refresh_tokens where token_hash in (select token_hash from refresh_tokens"
            + " where user_id=? order by expires_at desc,token_hash offset ?)",
        id,
        MAX_SESSIONS);
    return Map.of("accessToken", access, "refreshToken", refresh, "user", me(id));
  }

  public Map<String, Object> change(UUID id, String name, String locale, String timezone) {
    if (timezone != null) ZoneId.of(timezone);
    if (name != null && name.isBlank()
        || locale != null && Locale.forLanguageTag(locale).getLanguage().isEmpty())
      throw new IllegalArgumentException();
    db.update(
        "update users set"
            + " display_name=coalesce(?,display_name),locale=coalesce(?,locale),timezone=coalesce(?,timezone)"
            + " where id=?",
        name,
        locale,
        timezone,
        id);
    return me(id);
  }

  public void delete(UUID id) {
    db.update("delete from users where id=?", id);
  }
}
