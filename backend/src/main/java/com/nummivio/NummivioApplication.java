package com.nummivio;

import org.springframework.boot.*;
import org.springframework.boot.autoconfigure.*;
import org.springframework.scheduling.annotation.EnableScheduling;

@SpringBootApplication
@EnableScheduling
public class NummivioApplication {
  public static void main(String[] args) {
    SpringApplication.run(NummivioApplication.class, args);
  }
}
