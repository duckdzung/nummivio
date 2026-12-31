# Nummivio · Clarity 02

**Bộ nhận diện Clarity 02 đã được duyệt, áp dụng vào Nummivio 0.1.1.** Bộ nhận diện tài chính tối giản, nền giấy ấm, mực đậm, xanh pistachio nhạt. Hai vòm cong tăng dần và đồng xu nhỏ tạo thành một đường đi hướng lên. Minh họa là các đồ vật tài chính thường ngày, không phụ thuộc mascot. SVG, PNG và JSON dùng độc lập; không cần cài thư viện để nhập SVG vào Figma hoặc dùng PNG.

## Thành phần và nơi dùng

| Nơi dùng | Tệp / mục |
|---|---|
| Header, đăng nhập, màn khóa | `mark*.svg`, `wordmark*.svg`, `lockup-horizontal*.svg`. Wordmark vẽ bằng path, không phụ thuộc font. Bản hậu tố `-on-dark` dùng trên nền tối. |
| App icon iOS, Android cũ | `icon.png`: 1024², RGB đặc, không alpha, không bo góc sẵn. `app-icon-light.svg` là lựa chọn nền sáng để duyệt. |
| Android Adaptive + Themed icon | `adaptive-foreground.png` trên `#171B17`; `adaptive-monochrome.png` để hệ điều hành tô màu. Không tự thêm mặt nạ tròn hoặc nền vào lớp foreground. |
| Splash | `splash.png` hoặc `splash-dark.png`, 512², nền trong suốt. Dùng với màu Paper của theme tương ứng. |
| Điều hướng, loại giao dịch, ví, danh mục, cài đặt, nhập/xuất | **99 biểu tượng** 24×24 ở `icons/`, phiên bản nền tối ở `icons/dark/`. `icons.json` chứa cùng đường nét để đổi màu theo trạng thái trong code. |
| Đăng nhập/onboarding | `illustrations/onboarding.svg`: ví, sổ và xu trên con đường cong hướng lên; không cần biến thành màn chờ mới. |
| Ví / Giao dịch / Ngân sách / Mục tiêu / Báo cáo | `wallet-empty`, `transaction-empty`, `budget-empty`, `goal-empty`, `reports-empty`. Chỉ đặt ở vùng chưa có dữ liệu, không thay thế số dư thật. |
| Phản hồi và công cụ | `loading`, `offline`, `error`, `success`, `secure`, `search-empty`, `recurring-empty`, `data-transfer`, `milestone`. Luôn đi kèm câu mô tả và hành động thật phù hợp. |
| Năm vignette bổ sung | `quick-add`, `wallet-stack`, `finance-growth`, `reminder`, `document-lock`. Có light/dark trong `illustrations/`. |
| Bề mặt trang trí | `backgrounds/`: **Contours** = các đường cong mềm cho hero; **Rings** = vòng tích lũy ở rìa; **Ledger** = dòng sổ và góc vòm. 3 họa tiết × hai theme, không chứa số liệu. |
| Nguồn thiết kế | `identity.json`, `icons.json`, `illustrations.json`, `palettes.json`, `manifest.json`. Màu sắc tách khỏi geometry. Trình tái xuất được cung cấp trong bộ source thiết kế Clarity 02 riêng. |

**20 cảnh gốc** = 15 tình huống sản phẩm + 5 vignette bổ sung; dark mode là biến thể của cùng một cảnh, không tính thêm vào số 20. **99 glyph** là tập icon trung tính chính thức của ứng dụng. 

## Quy chuẩn cho app

- Giữ thương hiệu nổi bật ở màn đăng nhập, onboarding và cột mốc; mỗi màn chỉ cần một minh họa chính, không thêm trang trí vào từng hàng chi tiêu.
- Logo: để khoảng trống mỗi cạnh ít nhất bằng ¼ chiều cao biểu tượng. Dưới 32 dp dùng mark, không ép cả wordmark vào avatar.
- Glyph: nét 1,65 trên lưới 24. Dùng 20–24 dp trong tab/hàng, 16–18 dp làm ký hiệu phụ. Tên nút vẫn do UI cung cấp, hình không phải vùng bấm.
- Điện thoại: minh họa chính rộng khoảng 200–250 dp; empty state 140–200 dp. Không kéo méo. Không trộn emoji với glyph hệ thống trong cùng thanh điều hướng.
- Nền là trang trí. Dùng nền trơn cho biểu đồ và danh sách dày dữ liệu; kiểm tra khoảng âm khi đổi tỷ lệ. Màu nhấn không mang ý nghĩa thu/chi một mình: dùng dấu cộng/trừ và nhãn.
- Screen reader: bỏ qua họa tiết/minh họa đã có tiêu đề, gắn tên rõ cho nút icon-only. Trạng thái tải phải có nhãn chữ, không chỉ chuyển động. Bộ asset không bắt buộc animation.
- Dùng kiểu chữ hệ thống hỗ trợ tiếng Việt. Định dạng số tiền/tabular numbers bằng typography của ứng dụng, không đưa số giả vào ảnh. Wordmark đã được chuyển sang path cố định.

## Đổi màu không vẽ lại

Bản này đã chốt **pistachio #D9E5B6**. Các preset `butter`, `dusty-blue`, `lavender`, `terracotta` chỉ đổi màu, giữ geometry. `palettes.json` phân biệt Ink, Paper, Surface, Soft, Accent, Dot, Sub, Line. Không dùng màu Dot cho chữ nhỏ.

Tái xuất toàn bộ từ bộ source thiết kế Clarity 02 độc lập: `generate.py --accent pistachio` (Python 3.9+, Node và Sharp). Không cần công cụ thiết kế hay script tái xuất để build app. Nguồn SVG trong thư mục này có thể dùng trực tiếp trong Figma.

## Soft Ink — cập nhật v0.1.3
- Bộ runtime `soft-icons.json` mở rộng geometry Clarity 02 lên 117 ký hiệu, giữ mọi mã icon đã lưu trong ví/danh mục. Lưới 24 × 24, nét 1,65, đầu nối bo tròn và cùng màu Ink; đổi màu chỉ theo trạng thái của giao diện. Không trộn emoji, icon hệ thống, hay các thư viện cùng lúc.
- Bổ sung 12 glyph danh mục (làm đẹp, sửa chữa, em bé, từ thiện, vay nợ, game, nhậu, internet, ô tô, nhạc, đám cưới, vàng) kèm quy tắc nhận diện tên danh mục tiếng Việt trong `categoryIcon`. Glyph không có nơi dùng không được thêm vào bộ.
- Các vật thể ghi chi tiêu thường dùng (cà phê, ăn uống, xe, giỏ chợ, mua sắm, giải trí, ví) và icon thanh điều hướng được tinh chỉnh hình dáng mềm, rõ khi nhỏ. Không sao chép hình ảnh hoặc logo Mibu.
- Bộ font giao diện: Manrope, bốn weight tĩnh nhúng trong app; xem `../fonts/README.md`. Wordmark luôn dùng vector riêng. 
