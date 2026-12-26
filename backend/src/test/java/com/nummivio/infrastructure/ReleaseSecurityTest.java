package com.nummivio.infrastructure;
import static org.assertj.core.api.Assertions.*;
import java.time.*;
import org.junit.jupiter.api.Test;
import org.springframework.web.server.ResponseStatusException;

class ReleaseSecurityTest {
 @Test void registrationModesFailClosed() {
  String secret = "example-only-very-long-invite-code";
  var invite = new RegistrationPolicy("invite",secret,"allowed@example.org");
  assertThatCode(() -> invite.check("ALLOWED@example.org",secret)).doesNotThrowAnyException();
  assertThatThrownBy(() -> invite.check("allowed@example.org","bad")).isInstanceOf(ResponseStatusException.class);
  assertThatThrownBy(() -> invite.check("stranger@example.org",secret)).isInstanceOf(ResponseStatusException.class);
  assertThatThrownBy(() -> new RegistrationPolicy("invite","short","")).isInstanceOf(IllegalStateException.class);
  assertThatThrownBy(() -> new RegistrationPolicy("closed","","").check("a@example.org",null)).isInstanceOf(ResponseStatusException.class);
  assertThatCode(() -> new RegistrationPolicy("open","","").check("a@example.org",null)).doesNotThrowAnyException();
 }
 @Test void throttleLimitsKeysAndResetsWindows() {
  class TestClock extends Clock {
   Instant now=Instant.EPOCH;
   public ZoneId getZone(){return ZoneOffset.UTC;}
   public Clock withZone(ZoneId zone){return this;}
   public Instant instant(){return now;}
  }
  var clock=new TestClock();
  var throttle=new AuthThrottle(clock, Duration.ofSeconds(60),2);
  assertThat(throttle.use("ip1|login",2)).isZero();
  assertThat(throttle.use("ip1|login",2)).isZero();
  assertThat(throttle.use("ip1|login",2)).isEqualTo(60);
  assertThat(throttle.use("ip2|login",2)).isZero();
  assertThat(throttle.use("ip3|login",2)).isGreaterThan(0);
  clock.now=clock.now.plusSeconds(60);
  assertThat(throttle.use("ip3|login",2)).isZero();
  assertThat(throttle.use("ip1|login",2)).isZero();
 }
}
