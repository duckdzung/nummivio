package com.nummivio.application;


/** An absent record and a record owned by someone else have the same public result. */
public final class RecordNotFound extends RuntimeException {
  public RecordNotFound() {
    super("Not found");
  }
}
