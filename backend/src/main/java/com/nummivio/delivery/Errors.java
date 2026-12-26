package com.nummivio.delivery;

import java.util.Map;
import org.springframework.dao.*;
import org.springframework.http.*;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;

@RestControllerAdvice
public class Errors {
  @InitBinder
  void boundedBinding(org.springframework.web.bind.WebDataBinder binder) {
    binder.setAutoGrowCollectionLimit(64);
    binder.setAutoGrowNestedPaths(false);
  }
  static ResponseEntity<?> error(HttpStatusCode s, String msg) {
    return ResponseEntity.status(s)
        .body(Map.of("code", HttpStatus.valueOf(s.value()).name(), "message", msg));
  }

  @ExceptionHandler(ResponseStatusException.class)
  ResponseEntity<?> status(ResponseStatusException e) {
    return error(e.getStatusCode(), e.getReason() == null ? "Request failed" : e.getReason());
  }

  @ExceptionHandler({
    IllegalArgumentException.class,
    org.springframework.http.converter.HttpMessageNotReadableException.class,
    org.springframework.web.bind.MethodArgumentNotValidException.class,
    org.springframework.web.method.annotation.MethodArgumentTypeMismatchException.class,
    java.time.DateTimeException.class
  })
  ResponseEntity<?> invalid(Exception e) {
    return error(HttpStatus.BAD_REQUEST, "Invalid input");
  }

  @ExceptionHandler(DataIntegrityViolationException.class)
  ResponseEntity<?> constraint() {
    return error(HttpStatus.CONFLICT, "Conflicting or invalid record");
  }

  @ExceptionHandler(EmptyResultDataAccessException.class)
  ResponseEntity<?> missing() {
    return error(HttpStatus.NOT_FOUND, "Record not found");
  }
}
