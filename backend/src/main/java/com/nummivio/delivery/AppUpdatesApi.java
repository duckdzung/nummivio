package com.nummivio.delivery;

import java.io.IOException;
import java.io.InputStream;
import java.nio.file.Files;
import java.nio.file.LinkOption;
import java.nio.file.Path;
import java.util.Map;
import java.util.Properties;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.core.io.FileSystemResource;
import org.springframework.core.io.Resource;
import org.springframework.http.CacheControl;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.server.ResponseStatusException;

/**
 * Private Android releases, authenticated by the existing API JWT filter. The release operator
 * publishes immutable APK directories and swaps the pointer atomically. The application process
 * needs read-only access to this directory.
 */
@RestController
@RequestMapping("/api/v1/app-updates/android")
public class AppUpdatesApi {
  private static final long MAX_SIZE = 100_000_000L;
  private static final long MAX_CODE = 2_100_000_000L;
  private final Path directory;

  public AppUpdatesApi(
      @Value("${app.updates.directory:/var/lib/nummivio-updates/android}") String directory) {
    this.directory = Path.of(directory).toAbsolutePath().normalize();
  }

  @GetMapping
  ResponseEntity<Map<String, Object>> latest() throws IOException {
    Path pointer = directory.resolve("latest.properties");
    if (!Files.isRegularFile(pointer, LinkOption.NOFOLLOW_LINKS)) {
      return ResponseEntity.ok()
          .cacheControl(CacheControl.noStore())
          .body(Map.of("available", false));
    }
    Properties p = new Properties();
    try (InputStream input = Files.newInputStream(pointer)) {
      p.load(input);
    }
    try {
      long code = Long.parseLong(p.getProperty("versionCode", ""));
      long size = Long.parseLong(p.getProperty("size", ""));
      String name = p.getProperty("versionName", "");
      String sha = p.getProperty("sha256", "");
      if (code <= 0
          || code > MAX_CODE
          || size <= 0
          || size > MAX_SIZE
          || !name.matches("[0-9]+\\.[0-9]+\\.[0-9]+")
          || !sha.matches("[a-f0-9]{64}")
          || Files.size(apk(code)) != size) throw new IllegalArgumentException();
      return ResponseEntity.ok()
          .cacheControl(CacheControl.noStore())
          .body(
              Map.of(
                  "available",
                  true,
                  "versionCode",
                  code,
                  "versionName",
                  name,
                  "size",
                  size,
                  "sha256",
                  sha));
    } catch (IllegalArgumentException | IOException e) {
      throw new ResponseStatusException(HttpStatus.SERVICE_UNAVAILABLE, "Update is not ready");
    }
  }

  @GetMapping("/{versionCode}/apk")
  ResponseEntity<Resource> download(@PathVariable long versionCode) throws IOException {
    if (versionCode <= 0 || versionCode > MAX_CODE)
      throw new ResponseStatusException(HttpStatus.NOT_FOUND);
    Path file = apk(versionCode);
    if (!Files.isRegularFile(file, LinkOption.NOFOLLOW_LINKS))
      throw new ResponseStatusException(HttpStatus.NOT_FOUND);
    long size = Files.size(file);
    if (size <= 0 || size > MAX_SIZE) throw new ResponseStatusException(HttpStatus.NOT_FOUND);
    return ResponseEntity.ok()
        .cacheControl(CacheControl.noStore())
        .header(HttpHeaders.CONTENT_DISPOSITION, "attachment; filename=\"nummivio.apk\"")
        .contentType(MediaType.parseMediaType("application/vnd.android.package-archive"))
        .contentLength(size)
        .body(new FileSystemResource(file));
  }

  private Path apk(long code) {
    return directory.resolve(Long.toString(code)).resolve("nummivio.apk");
  }
}
