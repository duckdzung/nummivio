package com.nummivio.infrastructure;

import com.nummivio.application.Accounts;
import com.nummivio.application.Registration;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.SecureRandom;
import java.util.Locale;
import java.util.Map;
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
public class JdbcRegistration implements Registration {
  static final int MAX_ATTEMPTS = 5;
  private final JdbcTemplate db;
  private final BCryptPasswordEncoder passwords;
  private final Accounts accounts;
  private final ApplicationEventPublisher events;
  private final boolean verify;
  private final String from;
  private final SecureRandom random = new SecureRandom();

  public JdbcRegistration(
      JdbcTemplate db,
      BCryptPasswordEncoder passwords,
      Accounts accounts,
      ApplicationEventPublisher events,
      RegistrationPolicy policy,
      ObjectProvider<JavaMailSender> mail,
      @Value("${app.registration.verify-email:false}") boolean verify,
      @Value("${spring.mail.host:}") String host,
      @Value("${app.mail.from:}") String from) {
    this.db = db;
    this.passwords = passwords;
    this.accounts = accounts;
    this.events = events;
    this.from = from;
    // An invitation already vouches for the person.
    this.verify = verify && policy.open();
    if (this.verify && (host.isBlank() || from.isBlank() || mail.getIfAvailable() == null))
      throw new IllegalStateException(
          "Open registration needs SMTP: set SPRING_MAIL_HOST and APP_MAIL_FROM, or use invite"
              + " mode");
  }

  public boolean verifiesEmail() {
    return verify;
  }

  public UUID start(String input, String password, String name) {
    if (password.getBytes(StandardCharsets.UTF_8).length > 72) throw new IllegalArgumentException();
    String email = input.trim().toLowerCase(Locale.ROOT);
    UUID id = UUID.randomUUID();
    // Hash for registered emails too, so response time does not tell them apart.
    String hash = passwords.encode(password);
    if (Boolean.TRUE.equals(
        db.queryForObject(
            "select exists(select 1 from users where email=?)", Boolean.class, email))) {
      events.publishEvent(
          new OutgoingMail.Message(
              email,
              from,
              "Nummivio: bạn đã có tài khoản",
              "Có người vừa đăng ký Nummivio bằng email này, nhưng email đã có tài khoản.\n\n"
                  + "Nếu là bạn, hãy đăng nhập, hoặc chọn \"Quên mật khẩu?\" để đặt lại mật"
                  + " khẩu.\n\n"
                  + "Nếu không phải bạn, bạn có thể bỏ qua email này."));
      return id;
    }
    String code = String.format(Locale.ROOT, "%06d", random.nextInt(1_000_000));
    db.update(
        "insert into"
            + " pending_registrations(id,email,password_hash,display_name,code_hash,expires_at)"
            + " values(?,?,?,?,?,now()+interval '15 minutes')",
        id,
        email,
        hash,
        name.trim(),
        digest(id, code));
    events.publishEvent(
        new OutgoingMail.Message(
            email,
            from,
            "Nummivio: mã xác nhận đăng ký",
            "Nhập mã sau vào Nummivio trong 15 phút để tạo tài khoản:\n\n"
                + code
                + "\n\n"
                + "Không đưa mã này cho người khác. Nếu bạn không đăng ký, bạn có thể bỏ qua email"
                + " này."));
    return id;
  }

  /** Wrong codes must still use up an attempt, so a refusal does not roll back. */
  @Transactional(noRollbackFor = ResponseStatusException.class)
  public Map<String, Object> confirm(UUID id, String code) {
    var rows =
        db.queryForList(
            "update pending_registrations set attempts=attempts+1 where id=? and expires_at>now()"
                + " and attempts<? returning email,password_hash,display_name,code_hash",
            id,
            MAX_ATTEMPTS);
    if (rows.isEmpty()
        || !MessageDigest.isEqual(
            digest(id, code.trim()).getBytes(StandardCharsets.US_ASCII),
            ((String) rows.get(0).get("code_hash")).getBytes(StandardCharsets.US_ASCII)))
      throw new ResponseStatusException(
          HttpStatus.BAD_REQUEST, "Invalid or expired verification code");
    var pending = rows.get(0);
    String email = (String) pending.get("email");
    db.update("delete from pending_registrations where email=?", email);
    return accounts.open(
        email, (String) pending.get("password_hash"), (String) pending.get("display_name"));
  }

  private static String digest(UUID id, String code) {
    return JdbcAccounts.digest(id + ":" + code);
  }
}
