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
  clock.now=clock.now.plusSeconds(60);
  assertThat(throttle.use("ip1|login",2)).isZero();
  assertThat(throttle.use("ip1|login",2)).isZero();
  assertThat(throttle.use("ip1|login",2)).isEqualTo(60);
  throttle.refund("ip1|login");
  assertThat(throttle.use("ip1|login",2)).isZero();
  throttle.clear("ip1|login");
  assertThat(throttle.use("ip1|login",2)).isZero();
  assertThat(throttle.use("ip1|login",2)).isZero();
 }
 @Test void fullThrottleDropsTheOldestKeyInsteadOfRefusingNewOnes() {
  var throttle=new AuthThrottle(Clock.systemUTC(),Duration.ofHours(1),2);
  assertThat(throttle.use("a",1)).isZero();
  assertThat(throttle.use("b",1)).isZero();
  assertThat(throttle.use("c",1)).isZero();
  assertThat(throttle.use("b",1)).isPositive();
  assertThat(throttle.use("c",1)).isPositive();
  assertThat(throttle.use("a",1)).isZero();
 }
 @Test void addressesOfOneIpv6NetworkShareAKey() {
  assertThat(ClientAddress.network("2001:db8:1:2::1")).isEqualTo(ClientAddress.network("2001:db8:1:2:ffff::9"));
  assertThat(ClientAddress.network("2001:db8:1:2::1")).isNotEqualTo(ClientAddress.network("2001:db8:1:3::1"));
  assertThat(ClientAddress.network("::ffff:203.0.113.7")).isEqualTo("203.0.113.7");
  assertThat(ClientAddress.network("203.0.113.7")).isEqualTo("203.0.113.7");
  assertThat(ClientAddress.network("dead.beef")).isEqualTo("dead.beef");
 }
 @Test void proxyHeaderIsIgnoredUnlessTrusted() {
  var request=new org.springframework.mock.web.MockHttpServletRequest();
  request.setRemoteAddr("10.0.0.1");request.addHeader("X-Real-IP","203.0.113.7");
  assertThat(new ClientAddress(false).key(request)).isEqualTo("10.0.0.1");
  assertThat(new ClientAddress(true).key(request)).isEqualTo("203.0.113.7");
 }
 @Test void saturatedPasswordWorkFailsFastAndRecovers() {
  var work=new PasswordWork(1,20);
  work.run(()->{assertThatThrownBy(()->work.run(()->1)).isInstanceOf(PasswordWork.Busy.class);return 0;});
  assertThatThrownBy(()->work.run(()->{throw new IllegalStateException();})).isInstanceOf(IllegalStateException.class);
  assertThat(work.run(()->1)).isEqualTo(1);
 }
}
