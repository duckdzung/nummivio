package com.nummivio.infrastructure;
import com.fasterxml.jackson.core.StreamReadConstraints;
import org.springframework.boot.jackson2.autoconfigure.Jackson2ObjectMapperBuilderCustomizer;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

@Configuration
public class InputLimits {
 @Bean
 Jackson2ObjectMapperBuilderCustomizer boundedJson() {
  return builder -> builder.postConfigurer(mapper -> mapper.getFactory().setStreamReadConstraints(
      StreamReadConstraints.builder().maxNestingDepth(64).maxStringLength(1_000_000).maxNumberLength(100).build()));
 }
}
