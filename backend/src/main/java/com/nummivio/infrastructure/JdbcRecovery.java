package com.nummivio.infrastructure;

import com.nummivio.application.PasswordRecovery;
import java.nio.charset.StandardCharsets;
import java.security.SecureRandom;
import java.util.Base64;
import java.util.Locale;
import java.util.UUID;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.mail.javamail.JavaMailSender;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

@Service
@Transactional
public class JdbcRecovery implements PasswordRecovery {
  final JdbcTemplate db;
  final BCryptPasswordEncoder passwords;
  final ApplicationEventPublisher events;
  final ObjectProvider<JavaMailSender> mail;
  final boolean enabled;
  final String from;
  final SecureRandom random = new SecureRandom();

  public JdbcRecovery(
      JdbcTemplate db,
      BCryptPasswordEncoder passwords,
      ApplicationEventPublisher events,
      ObjectProvider<JavaMailSender> mail,
      @Value("${app.password-reset.enabled:false}") boolean enabled,
      @Value("${app.mail.from:}") String from) {
    this.db = db;
    this.passwords = passwords;
    this.events = events;
    this.mail = mail;
    this.enabled = enabled;
    this.from = from;
  }

  public void request(String input) {
    if (!enabled || from.isBlank() || mail.getIfAvailable() == null)
      throw new ResponseStatusException(
          HttpStatus.SERVICE_UNAVAILABLE, "Email recovery is not configured");
    String email = input.trim().toLowerCase(Locale.ROOT);
    var ids = db.queryForList("select id from users where email=? for update", UUID.class, email);
    if (ids.isEmpty()) return;
    byte[] bytes = new byte[24];
    random.nextBytes(bytes);
    String code = Base64.getUrlEncoder().withoutPadding().encodeToString(bytes);
    int changed =
        db.update(
            "insert into password_resets(user_id,token_hash,expires_at) values(?,?,now()+interval"
                + " '15 minutes') on conflict(user_id) do update set"
                + " token_hash=excluded.token_hash,issued_at=now(),expires_at=excluded.expires_at"
                + " where password_resets.issued_at < now()-interval '60 seconds'",
            ids.get(0),
            JdbcAccounts.digest(code));
    if (changed == 1)
      events.publishEvent(
          new OutgoingMail.Message(
              email,
              from,
              "Nummivio: đặt lại mật khẩu",
              "Sao chép mã sau vào Nummivio trong 15 phút:\n\n"
                  + code
                  + "\n\nNếu không yêu cầu đặt lại mật khẩu, bạn có thể bỏ qua email này."));
  }

  public void reset(String code, String password) {
    if (password.getBytes(StandardCharsets.UTF_8).length > 72) throw new IllegalArgumentException();
    String hash = JdbcAccounts.digest(code);
    var ids =
        db.queryForList(
            "select u.id from users u join password_resets r on r.user_id=u.id where token_hash=?"
                + " and expires_at>now() for update of u",
            UUID.class,
            hash);
    if (ids.isEmpty()
        || db.update("delete from password_resets where token_hash=? and expires_at>now()", hash)
            != 1)
      throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Invalid or expired reset code");
    db.update(
        "update users set password_hash=?,token_version=token_version+1 where id=?",
        passwords.encode(password),
        ids.get(0));
    db.update("delete from refresh_tokens where user_id=?", ids.get(0));
  }
}
