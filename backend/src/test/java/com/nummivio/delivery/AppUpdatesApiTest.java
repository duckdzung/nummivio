package com.nummivio.delivery;

import static org.assertj.core.api.Assertions.*;
import java.nio.file.Files;
import java.nio.file.Path;
import java.security.MessageDigest;
import java.util.HexFormat;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;
import org.springframework.web.server.ResponseStatusException;

class AppUpdatesApiTest {
    @TempDir Path dir;
    @Test void emptyAndPublishedChannel() throws Exception {
        AppUpdatesApi api = new AppUpdatesApi(dir.toString());
        assertThat(api.latest().getBody()).containsEntry("available", false);
        byte[] fixture = {1, 2, 3, 4};
        String sha = HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256").digest(fixture));
        Path release = Files.createDirectory(dir.resolve("100003"));
        Files.write(release.resolve("nummivio.apk"), fixture);
        Files.writeString(dir.resolve("latest.properties"), "versionCode=100003\nversionName=0.1.16\nsize=4\nsha256=" + sha);
        assertThat(api.latest().getBody()).containsEntry("available", true).containsEntry("versionCode", 100003L)
                .containsEntry("versionName", "0.1.16").containsEntry("sha256", sha).containsEntry("size", 4L);
        var downloaded = api.download(100003);
        assertThat(downloaded.getHeaders().getContentLength()).isEqualTo(4);
        assertThat(downloaded.getBody().getInputStream().readAllBytes()).containsExactly(fixture);
        assertThatThrownBy(() -> api.download(-1)).isInstanceOf(ResponseStatusException.class);
        assertThatThrownBy(() -> api.download(100004)).isInstanceOf(ResponseStatusException.class);
        Files.write(release.resolve("nummivio.apk"), new byte[]{1});
        assertThatThrownBy(api::latest).isInstanceOf(ResponseStatusException.class);
    }
}
