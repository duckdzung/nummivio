package com.nummivio.infrastructure;

import org.springframework.beans.factory.ObjectProvider;
import org.springframework.mail.SimpleMailMessage;
import org.springframework.mail.javamail.JavaMailSender;
import org.springframework.scheduling.annotation.Async;
import org.springframework.scheduling.annotation.EnableAsync;
import org.springframework.stereotype.Component;
import org.springframework.transaction.event.TransactionalEventListener;

/** Sends account emails after the transaction that caused them commits. */
@Component
@EnableAsync
public class OutgoingMail {
  /** Not a record: a generated toString would put codes into logs. */
  static final class Message {
    final String to, from, subject, text;

    Message(String to, String from, String subject, String text) {
      this.to = to;
      this.from = from;
      this.subject = subject;
      this.text = text;
    }
  }

  final ObjectProvider<JavaMailSender> mail;

  OutgoingMail(ObjectProvider<JavaMailSender> mail) {
    this.mail = mail;
  }

  @Async
  @TransactionalEventListener
  public void deliver(Message m) {
    try {
      var message = new SimpleMailMessage();
      message.setFrom(m.from);
      message.setTo(m.to);
      message.setSubject(m.subject);
      message.setText(m.text);
      mail.getObject().send(message);
    } catch (org.springframework.mail.MailException e) {
      org.slf4j.LoggerFactory.getLogger(OutgoingMail.class)
          .warn("Account email delivery failed: {}", e.getClass().getSimpleName());
    }
  }
}
