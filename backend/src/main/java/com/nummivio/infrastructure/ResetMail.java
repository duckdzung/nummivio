package com.nummivio.infrastructure;

import org.springframework.beans.factory.ObjectProvider;
import org.springframework.mail.SimpleMailMessage;
import org.springframework.mail.javamail.JavaMailSender;
import org.springframework.scheduling.annotation.*;
import org.springframework.stereotype.Component;
import org.springframework.transaction.event.TransactionalEventListener;

@Component
@EnableAsync
public class ResetMail {
  static final class Delivery {
    final String email, from, code;

    Delivery(String email, String from, String code) {
      this.email = email;
      this.from = from;
      this.code = code;
    }
  }

  final ObjectProvider<JavaMailSender> mail;

  ResetMail(ObjectProvider<JavaMailSender> mail) {
    this.mail = mail;
  }

  @Async
  @TransactionalEventListener
  public void deliver(Delivery d) {
    try {
      var message = new SimpleMailMessage();
      message.setFrom(d.from);
      message.setTo(d.email);
      message.setSubject("Nummivio: đặt lại mật khẩu");
      message.setText(
          "Sao chép mã sau vào Nummivio trong 15 phút:\n\n"
              + d.code
              + "\n\nNếu không yêu cầu đặt lại mật khẩu, bạn có thể bỏ qua email này.");
      mail.getObject().send(message);
    } catch (org.springframework.mail.MailException e) {
      org.slf4j.LoggerFactory.getLogger(ResetMail.class)
          .warn("Password recovery email delivery failed");
    }
  }
}
