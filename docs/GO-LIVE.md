# Nummivio — go-live web và phân phối riêng tư mobile (không qua store)

**Baseline lịch sử:** checklist ban đầu được viết cho v0.1.15 từ source v0.1.14. Đây là kế hoạch go-live, không phải báo cáo trạng thái live; kiểm tra GitHub Actions và host trước mỗi rollout. APK demo không phải production build.

## 1. Kiến trúc đề xuất
```
Web browser / Android APK / iOS IPA
         │ HTTPS cùng origin (không dùng localhost)
     Caddy 2.11.9 (web tại /, API tại /api/v1)
         │ private Docker network
  Spring Boot 3.5.16 (Java 21)
         │ mạng database nội bộ
     PostgreSQL 16 (persistent volume)
         │ backup pg_dump → age encryption → off-server copy
```
Dùng một VPS/VM Linux 24/7 với Docker Compose là phương án mặc định đơn giản cho nhóm nhỏ; chọn provider/region theo chi phí và quyền truy cập. Nếu chỉ dùng cá nhân, VPN/private network phù hợp khi muốn không phơi API Internet; TLS vẫn cần thiết. Một instance backend (rate limiter hiện lưu trong RAM). Nếu cần nhiều instance, thay bằng rate limiter dùng kho dùng chung. Không đưa cổng 5432/8080 hoặc actuator quản trị lên Internet. Caddy phục vụ web ở `/` và chỉ proxy `/api/v1/*` cùng `/healthz`. Không có ngân hàng liên kết, chuyển tiền thật, quảng cáo hoặc theo dõi bên thứ ba.

Web dùng Expo static export, được Caddy phục vụ cùng hostname với API để không cần CORS. Public trang web không đồng nghĩa phải mở đăng ký; giữ chế độ invite cho tới khi email xác minh và khôi phục tài khoản được kiểm thử.

## 2. Cần quyết định trước khi triển khai
- Web hiện dùng cùng hostname với API (`API_DOMAIN`), do Caddy phục vụ static export ở `/`. Nếu đổi domain hoặc tách host, cập nhật `EXPO_PUBLIC_API_URL`, `PRODUCTION_HEALTH_URL`, DNS/TLS và CORS hoặc reverse proxy cùng origin. Nếu có dữ liệu cũ thật, xác định DB và backup trước; không ghi đè.
- Phạm vi người dùng: cá nhân hoặc nhóm mời. Mặc định invite; đóng đăng ký sau tạo tài khoản chủ. Mở công khai thì làm theo mục "Mở đăng ký công khai" bên dưới.
- Khôi phục mật khẩu: thiết lập SMTP thật và kiểm thử email, hoặc tạm tắt và có phương án hỗ trợ riêng. Không giả vờ mail đã gửi.
- Android: ký bằng khóa riêng do Dũng quản lý lâu dài. Cùng package ID app.nummivio.mobile; key test Expo là key công khai. APK thật ký khác không thể cài đè APK demo hiện tại; nếu có session/ghi dữ liệu thật, xuất backup trước khi cài mới. Không yêu cầu gỡ app đang dùng khi chưa xác nhận backup.
- iOS: Apple Developer account, Team ID, App ID app.nummivio.mobile, Apple Distribution certificate có private key (.p12), Ad Hoc provisioning profile chứa UDID máy iPhone. Cài bằng Xcode/Configurator/luồng phân phối trực tiếp cho thiết bị đã đăng ký. Không cần upload App Store. Simulator build không phải IPA cài máy thật. Profile có hạn; cập nhật khi thiết bị/chứng chỉ thay đổi.

## 3. Setup môi trường production (chỉ chạy trên host đã chọn)
```sh
cp .env.production.example .env.production
chmod 600 .env.production
# Sửa API_DOMAIN, ACME_EMAIL, APP_REGISTRATION_MODE, mail và AGE_RECIPIENT.
bash scripts/init-production-secrets.sh
python3 scripts/production-preflight.py
docker compose --env-file .env.production -f compose.production.yaml config --quiet
# Chỉ khi DNS, firewall, tài nguyên, secrets và các release gate đã xác nhận:
docker compose --env-file .env.production -f compose.production.yaml up -d --build
curl -fsS https://<API_DOMAIN>/healthz
```
The production web bundle is not part of `docker compose up --build`; deploy it through the gated `CI` workflow so `web/current` is populated before Caddy serves `/`.
Không copy giá trị bí mật vào .env.example, APK, GitHub variable, log hay chat. Secrets nằm ở thư mục 0700, mount file vào container; database và JWT dùng secret file, không để password vào Compose YAML. Giữ private keys ngoài máy build/cache. Thay đổi JWT secret sẽ vô hiệu hóa access token hiện tại, chỉ xoay khóa theo quy trình. DB password không tự đổi khi sửa secret của DB đã tạo.

Bộ web/native production cấu hình `EXPO_PUBLIC_API_URL=https://<API_DOMAIN>`, `EXPO_PUBLIC_RELEASE_CHANNEL=production`. Mobile từ chối endpoint HTTP/localhost/placeholder, lưu session riêng theo API origin, timeout cho request, chuyển lỗi mạng sang thông báo rõ ràng. Demo vẫn tách biệt và reset; không nhập dữ liệu thật vào demo.

**Tạo tài khoản đầu tiên:** chủ máy chủ đọc mã mời qua kênh bảo mật từ secret file (không đưa vào chat hoặc repo), nhập email/password/mã mời bằng app production. Khi tài khoản tạo thành công, nếu cá nhân dùng thì chuyển server APP_REGISTRATION_MODE=closed và rebuild app UI với biến closed khi cần. Mã mời có thể dùng lại đến lúc đóng đăng ký/đổi mã. Có thể thêm allowlist email; allowlist không thay thế xác minh email khi mở công khai.

## 4. Backup và rollback
Tạo age key trên máy tin cậy: `age-keygen -o nummivio-backup.key`. Giữ khóa riêng offline, chỉ đưa public recipient age1... vào .env.production và export trước khi chạy.
```sh
export AGE_RECIPIENT='age1...'
bash scripts/backup-production.sh
```
Schedule một lần mỗi ngày trên host khi triển khai, kiểm tra file mã hóa + checksum, copy off-server (đích riêng tư do người dùng chọn), giữ tối thiểu 7 bản ngày và 4 bản tuần; không xóa bản duy nhất. Test restore vào PostgreSQL **riêng biệt** trên staging, dùng `age -d` pipeline vào pg_restore, so sánh số lượng/account isolation/tổng tiền, không restore vào DB đang chạy. Chỉ giữ backup đủ lâu theo chính sách người dùng; mã hóa disk/volume hoặc managed DB nếu provider hỗ trợ. JSON export từ app không mã hóa tự động, phải lưu riêng tư. Trước mỗi rollout: encrypted backup + test restore, ghi commit/image digest, migration Flyway, không drop volume. Rollback code nếu schema tương thích; nếu không, khôi phục snapshot trên staging trước, phê duyệt riêng việc restore production (có nguy cơ mất thay đổi sau backup).

## 5. GitHub CI/CD riêng tư (không phát hành qua store)
GitHub Actions chạy CI backend/mobile trên push và pull request. Android production có thể tạo GitHub Release riêng tư sau khi các gate, signing secrets và live API checks đạt; iOS chạy native build trên `main`, mặc định tạo artifact device-unsigned, còn Ad Hoc cần chọn khi dispatch. Không workflow nào gửi app lên store. Cùng workflow CI có web deploy qua Caddy, nhưng yêu cầu repository variable `PRODUCTION_WEB_DEPLOY_ENABLED=true`, production SSH settings/secrets, reviewer, và backup/restore gates; cấu hình chi tiết ở [backend CI/CD](backend-cicd.md). Giữ Android native project trong Git; không chạy prebuild lại Android release làm mất signing configuration/manifest, và không force-push.

**Mobile release Environment Variables**
- EXPO_PUBLIC_API_URL (URL HTTPS thật)
- EXPO_PUBLIC_REGISTRATION_MODE (invite/open/closed khớp server)
- EXPO_PUBLIC_PASSWORD_RECOVERY_ENABLED (true/false khớp SMTP)
- ANDROID_SIGNER_SHA256 (fingerprint public của production key)
- IOS_TEAM_ID (nếu ký iOS)

**Mobile release Environment Secrets** (đặt trực tiếp trong GitHub, không gửi vào chat)
- ANDROID_KEYSTORE_BASE64, ANDROID_KEYSTORE_PASSWORD, ANDROID_KEY_ALIAS, ANDROID_KEY_PASSWORD
- IOS_CERTIFICATE_BASE64, IOS_CERTIFICATE_PASSWORD, IOS_PROVISION_PROFILE_BASE64

Android: `keytool -genkeypair -v -keystore nummivio-release.jks -alias nummivio -keyalg RSA -keysize 2048 -validity 10000` trên thiết bị tin cậy, chọn mật khẩu mạnh, sao lưu khóa mã hóa ở hai nơi. Không tạo khóa production trên cloud scratch. Chạy **Android production APK (private)** > version_code tăng dần từ 18. Artifact chỉ nhận nếu signer đúng fingerprint, không phải key test, verify chữ ký và zipalign; lưu SHA-256. Android demo APK riêng dùng test key, không production endpoint. Full build local cũng dùng `NUMMIVIO_PRODUCTION=1` và các env ký theo Gradle.

iOS: chạy **iOS native build (private)** mode simulator hoặc ad-hoc. Simulator dùng macOS/Xcode build native unsigned, xuất .app.zip. Ad-hoc dùng cert/profile trên runner tạm, archive và export IPA, kiểm tra mã ký và bundle/build number, dọn cert/profile. iOS build_number tăng từ 17. Khóa Apple được cấp riêng, profile không hết hạn. Không nhấn submit/upload App Store. Lưu Podfile.lock artifact và pin nếu làm chuỗi release dài hạn.

## 6. Go/no-go trước khi nhập sổ thật
- [ ] Đã chọn host/domain, TLS hợp lệ từ Android và iPhone.
- [ ] Web root trên cùng hostname với API trả về Expo app; `/healthz` báo UP, route `/api/v1/*` vẫn yêu cầu đăng nhập. Thử web trên màn hình nhỏ và desktop, gồm demo, đăng nhập, refresh trang và offline/error states.
- [ ] Database persistent, không mở database/public backend ports. API health /healthz, logging không chứa mật khẩu/token/ghi chú. Setup cảnh báo downtime và backup failure sau khi biết host.
- [ ] `APP_REGISTRATION_MODE` đúng phạm vi người dùng, `APP_TRUST_REVERSE_PROXY=true` khi chạy sau Caddy (thiếu nó, mọi người dùng chung một giới hạn), throttle, secret độc lập test/prod, login sai bị giới hạn. Password recovery SMTP đã kiểm chứng hoặc owner biết giới hạn.
- [ ] Review advisory runtime còn lại, đặc biệt Spring 6.2/Security 6.5 và Boot 3.5 line; chỉ mở API Internet khi hoàn thành quyết định xử lý. Không cài toàn bộ npm audit fix --force vì thay SDK có thể làm mất motion; cô lập CI trusted source, tiếp tục upgrade SDK trong nhánh riêng.
- [ ] Backup encrypted + restore thử, kiểm tra account isolation (test fixture pass không thay thế DR thật).
- [ ] Android production APK ký đúng key, cài máy thật, thử cập nhật, keyboard+Back+dropdown+animation light/dark. iOS CI archive + export ad hoc/registered device, test iPhone thật.
- [ ] Mobile ↔ backend live; thử invalid/offline/retry, idempotent transaction, tương lai, báo cáo/goal/recurring, export/delete, login lại khi app restart, không để báo cáo sai.
- [ ] Privacy notice khi mời người khác, xác định retention và contact hỗ trợ; nếu vượt sử dụng riêng tư, cần rà quy định dữ liệu cá nhân tại nơi đặt server/người dùng.
- [ ] Quyết định riêng việc giữ invite-only hay mở đăng ký. Public web không tự động mở signup; open signup chỉ sau khi SMTP/DNS email và mã xác minh được thử thật.
- [ ] Chỉ khi đạt tất cả mới mở tài khoản thật cho sử dụng lâu dài. Không phát hành file demo dưới tên production.

### Mở đăng ký công khai
1. Có tài khoản SMTP hỗ trợ STARTTLS và tên miền gửi mail đã cấu hình SPF, DKIM, DMARC; thiếu các bản ghi này, mã dễ rơi vào thư rác.
2. Trong `.env.production`, đặt `APP_REGISTRATION_MODE=open`, `APP_PASSWORD_RESET_ENABLED=true`, `APP_MAIL_FROM`, `SPRING_MAIL_HOST`, `SPRING_MAIL_PORT`, `SPRING_MAIL_USERNAME`; để trống `APP_REGISTRATION_ALLOWED_EMAILS`. Ghi mật khẩu SMTP vào `secrets/smtp_password`. Thiếu SMTP, backend không khởi động ở chế độ `open`.
3. Build web và native clients với `EXPO_PUBLIC_REGISTRATION_MODE=open` và `EXPO_PUBLIC_PASSWORD_RECOVERY_ENABLED=true` **trước** khi mở server. App native cũ chưa có màn hình nhập mã sẽ không hoàn tất đăng ký; đăng nhập vẫn bình thường.
4. Thử bằng hộp thư thật (Gmail, Outlook, iCloud): đăng ký, nhập mã, quên mật khẩu.
5. Theo dõi log `Account email delivery failed`. Gửi mail lỗi thì người dùng không thấy lỗi, chỉ không nhận được mã.

### Giới hạn request sau khi mở
- Khi có người chạm giới hạn, log backend ghi `Rate limit reached: <tên giới hạn>`, tối đa một dòng mỗi phút cho mỗi loại, không kèm IP hay email. Dòng này lặp lại nhiều nghĩa là đang bị dò hoặc giới hạn quá chặt.
- CI web deploy cập nhật static bundle và nạp lại Caddy. Nếu cấu hình Caddy được sửa thủ công, nạp lại bằng `docker compose --env-file .env.production -f compose.production.yaml up -d --no-deps --force-recreate caddy`. Nếu Caddy chạy trực tiếp trên VM thì cập nhật file cấu hình rồi khởi động lại dịch vụ đó.
- Các giới hạn không chặn được tấn công làm nghẽn băng thông. Cần thì bật bảo vệ DDoS ở nhà cung cấp hoặc đặt CDN phía trước.

## 7. Tham khảo chính thức
- Android release signing: https://developer.android.com/studio/publish/app-signing
- Apple Ad Hoc: https://developer.apple.com/help/account/provisioning-profiles/create-an-ad-hoc-provisioning-profile/
- GitHub Actions iOS signing: https://docs.github.com/en/actions/how-tos/deploy/deploy-to-third-party-platforms/sign-xcode-applications
- Docker production/secret: https://docs.docker.com/compose/how-tos/production/ ; https://docs.docker.com/compose/how-tos/use-secrets/
- Spring Actuator 3.5: https://docs.spring.io/spring-boot/3.5/reference/actuator/endpoints.html
- Caddy reverse proxy: https://caddyserver.com/docs/caddyfile/directives/reverse_proxy
