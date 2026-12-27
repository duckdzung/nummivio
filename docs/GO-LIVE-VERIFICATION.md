# Kết quả chuẩn bị release v0.1.15 (26/12/2026)

## Đã xác minh
- Source nền v0.1.14 đã khôi phục từ ZIP backup đúng SHA-256. Không đổi motion, palette, font, icon, màn hình đã duyệt; thay đổi mobile chỉ tập trung vào kết nối production, phiên riêng theo origin và đăng ký/recovery.
- Backend Spring Boot 3.5.16 + override bản vá cùng major: Tomcat 10.1.62, Jackson 2.21.7, PostgreSQL JDBC 42.7.12, Log4j API 2.25.5, OTel 1.67.0.
- Maven verify: **34/34 tests pass**, gồm 23 API/integration cases + validation/domain/security; embedded PostgreSQL dùng dữ liệu test. LiveContractIntegrationTest chạy đúng mobile ApiClient (SecureStore native được thay bằng in-memory test double) với backend thật, prod profile/configtree test secrets, readiness, mã mời, đăng ký, wallet, category con, idempotency, transfer, giao dịch dự kiến, budget, report, cách ly tài khoản, backup/restore và login/session restart. Rate-limit thật 429 đã test; không gửi email thật.
- Mobile TypeScript, 26 offline demo tests, 2 release-config tests pass. Expo production JS/Hermes export Android và iOS pass với URL giả chỉ để kiểm tra bundling. Không phải APK/IPA native và không phải backend đã hoạt động trên Internet.
- Caddy 2.11.9 binary: Caddyfile validate pass; Docker Compose v5.8.1: production config/secret mappings parse pass. Chưa chạy container bởi cloud hiện không có Docker daemon. Chưa kiểm thử DNS/TLS public/backup restore trên host.
- Actionlint v1.7.12: cả bốn GitHub Actions workflows pass. Signed iOS archive/IPA chưa chạy macOS runner, yêu cầu Apple cert/provisioning profile/team. Không có CI run, commit/tag/release push hoặc store upload do Dot thực hiện.

## Dependency security — chưa tuyên bố "sạch lỗ hổng"
Runtime Maven package scan qua [OSV](https://osv.dev/): bản đầu 22 package / 82 advisory IDs riêng biệt; sau patch 7 package / 9 advisory IDs. Không còn advisory trong kết quả cho Tomcat/Jackson/pgjdbc/OTel/Log4j API đã vá. Báo cáo raw trước/sau trong release-evidence. Kết quả là ảnh chụp thời điểm kiểm tra, không phải pentest hay guarantee.

Các advisory còn lại ở Boot/Framework/Security 3.x/6.x được rà theo chức năng:
- CVE-2026-59414 Boot EndpointRequest/PathRequest trailing slash: app không dùng Boot request matchers này; rule HTTP methods + paths explícit, deny mặc định, chỉ public healthz ở proxy. [Vendor](https://spring.io/security/cve-2026-59414).
- CVE-2026-59282 unbounded data binding: DTO JSON/scalar query; binder hạn chế auto-growth, Jackson stream limits, Caddy body limit. [Vendor](https://spring.io/security/cve-2026-59282).
- SSE/fragment/XSLT rendering: app REST JSON, không sử dụng SSE, functional streaming hoặc XsltView. [SSE](https://spring.io/security/cve-2026-59313/), [fragments](https://spring.io/security/cve-2026-47890/), [XSLT](https://spring.io/security/cve-2026-47884/).
- Jetty cookie adapter/escaped HTML errors, ELRequestMatcher, timing comparisons: không dùng Jetty reactive, cookie/form auth, template error output hoặc ELRequestMatcher; app dùng bearer JWT, BCrypt, invite constant-time. Cần kiểm tra lại scope khi mở rộng chức năng.
- Các bản vá public cho residual Spring advisory chủ yếu trên 4.x/7.x; thực hiện nâng major riêng và rerun integration nếu mở dịch vụ công khai; không mặc định kết luận advisory vô hại. Trong khi đó có thể dùng private VPN/staging với dữ liệu giả, chưa phơi endpoint ra Internet.

npm audit: 39 package bị đánh dấu trực tiếp hoặc qua transitive, 0 critical, 7 direct advisory package names (css-what, domutils, glob, image-size, minimatch, postcss, tar). Không thấy 7 package đó trong source maps của bundle Android (747 sources) hoặc iOS (749 sources), tức nhiều cảnh báo thuộc CLI/toolchain; CI vẫn phải dùng code/dependency tin cậy, không build input lạ cùng signing secrets. Không chạy npm audit fix --force vì rủi ro thay Expo/RN/animation. Lên kế hoạch nâng SDK riêng và kiểm tra native. Raw audit lưu trong release-evidence.

## Còn thiếu để go live thật
Host/domain, DNS/TLS, quyết định phạm vi người dùng, owner key và backup recipient, SMTP/recovery decision, Apple signing/thiết bị, native acceptance test, DR test, kiểm tra residual advisories. Không dùng dữ liệu thật cho đến khi release gates trong GO-LIVE.md hoàn thành. Không tự thuê dịch vụ hay cập nhật DNS.

## Android native release smoke test (bổ sung)
- Gradle 8.14.3 / JDK 21 / Android SDK 36 / arm64-v8a: `:app:assembleRelease` thành công, 274 tasks. APK `app.nummivio.mobile`, versionName 0.1.15, versionCode 18; `apksigner verify` (v2) và `zipalign -c -P 16 4` đạt.
- Chỉ dùng URL giả và khóa ký QA tạm đã xóa; không phải APK production và chưa chạy trên thiết bị thật. Kiểm thử iOS native vẫn chờ runner macOS và Apple signing. Không có push hoặc CI dispatch trong bước xác minh này.

**27/12/2026:** Bản nâng cấp bảo mật và CI production mới: [SECURITY-VERIFICATION.md](SECURITY-VERIFICATION.md). Báo cáo 26/12 ở trên được giữ làm lịch sử; không dùng dependency cũ để mở API.
