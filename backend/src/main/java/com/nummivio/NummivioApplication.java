package com.nummivio;

import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;
import org.springframework.scheduling.annotation.EnableScheduling;

@SpringBootApplication
@EnableScheduling
public class NummivioApplication {
  public static void main(String[] args) {
    SpringApplication.run(NummivioApplication.class, args);
  }
}
