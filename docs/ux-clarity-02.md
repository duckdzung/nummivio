# Nummivio Clarity 02 · Luồng sử dụng và quy tắc UX

**Phạm vi:** ứng dụng điện thoại iOS/Android, giao diện tiếng Việt, VND. Đây là đặc tả và bộ tình huống nghiệm thu, không phải biên bản đã chạy thử trên điện thoại. Căn cứ: đọc `mobile/App.tsx`, `src/screens/Core.tsx`, `src/screens/Features.tsx`, `src/AppLock.tsx`, [hợp đồng API](api-contract.md) và [quy tắc sao lưu](backup.md).

**Mục tiêu:** người dùng mở app, biết mình còn bao nhiêu, ghi được một khoản chi trước khi quên và hiểu ngay số nào vừa thay đổi. Demo phải làm được vòng này ngay cả khi bật chế độ máy bay.

## 1. Những điểm cần sửa từ luồng cũ

| Quan sát khi rà soát | Quyết định thiết kế |
|---|---|
| Đăng ký thật không tự tạo ví hoặc danh mục; thu/chi lại bắt buộc có cả hai. Một lời nhắc “vào cài đặt” khiến người mới phải bỏ biểu mẫu. | Dẫn người mới tạo ví rồi danh mục đầu tiên ngay trong luồng. Giữ khoản đang nhập, hoặc yêu cầu thiết lập trước khi cho nhập. Không tự thêm số dư hay giao dịch vào tài khoản thật. |
| Bộ chọn tháng đứng cạnh số dư hiện tại, dễ khiến người dùng tưởng số dư là cuối tháng đã chọn. | Tách **Tổng số dư hiện tại** khỏi phần **Đã chi · tháng …**. Chuyển tháng chỉ đổi biểu đồ và giao dịch của kỳ, không đổi số dư hiện tại. |
| Nút `+` giống một tab, nhưng thực chất mở tác vụ ghi khoản. Biểu mẫu trộn trường bắt buộc và tùy chọn. | Một nút “Thêm giao dịch” ở vị trí quen thuộc. Ưu tiên số tiền, ví, danh mục, lưu; ngày khác hôm nay, ghi chú, nhãn là chi tiết mở rộng. |
| Màn kế hoạch và cài đặt phối nhiều nút ngang nhau; danh sách có thể hiện đồng thời lỗi và minh họa trống. | Mỗi vùng có một hành động chính. Tách xem/tạo/sửa; hiển thị trạng thái đúng nguyên nhân, không gọi lỗi dữ liệu là lỗi mạng. |

## 2. Bản đồ và các hành trình chính

Thanh dưới: **Tổng quan · Ví · + · Kế hoạch (ngân sách/mục tiêu) · Báo cáo**. Tên ngắn trên thanh là được, nhưng tiêu đề trang và nhãn trình đọc màn hình phải giải thích đúng đích đến. **Cá nhân** ở header dẫn tới tài khoản, danh mục/nhãn, định kỳ và dữ liệu. `+` là nút, không phải nơi lưu nội dung.

| Hành trình | Thao tác và kết quả mong đợi |
|---|---|
| **Dùng thử** | Mở app → **Dùng thử không cần tài khoản** → Tổng quan mẫu. Không yêu cầu email, mật khẩu, mạng hay quyền sinh trắc. Hiện nhãn **Demo** cùng giải thích dữ liệu chỉ tồn tại trong phiên. Đặt lại/thoát chỉ ảnh hưởng dữ liệu mẫu; không chuyển giao dịch demo vào tài khoản thật. |
| **Tài khoản thật** | Đăng ký/đăng nhập → thiết lập ví nếu cần → Tổng quan. Khi không đến được máy chủ: giữ thông tin biểu mẫu, báo chưa kết nối, có “Thử lại” và lối vào demo; không tự chuyển chế độ. Quên mật khẩu dùng luồng email/mã nếu máy chủ bật; không xác nhận email nào tồn tại. |
| **Khoản chi thường ngày** | Bấm **+** → **Chi** mặc định, ngày hôm nay, ví hiện rõ → nhập tiền → chọn danh mục đúng loại → **Lưu khoản chi**. Mục tiêu: sau khi gõ số tiền, người có ví sẵn chỉ cần chọn danh mục và lưu. Xác nhận thành công bằng giao dịch mới và số liệu cập nhật; không đặt hộp thoại xác nhận cho thao tác thường này. |
| **Thu / chuyển ví / điều chỉnh** | Thu dùng danh mục thu. Chuyển ví dùng số tiền dương + **Từ ví → Đến ví**, phải khác nhau; không yêu cầu danh mục. Điều chỉnh dùng **chênh lệch +/−**, không nhập nhầm thành số dư mới. Giải thích: app ghi sổ, không chuyển tiền ngân hàng. |
| **Tìm và sửa** | Tổng quan → Xem tất cả giao dịch → tìm/lọc → chi tiết → sửa. Quay lại tôn trọng ngữ cảnh, không tự xóa bộ lọc. Không tìm thấy → “Bỏ bộ lọc”, khác với “Chưa có giao dịch” → “Ghi khoản đầu tiên”. Xóa chỉ sau khi xác nhận tác động lên số dư và báo cáo. |
| **Ví** | Ví → tạo/chọn ví → số dư, lịch sử → sửa hoặc lưu trữ. Số dư đầu kỳ là điểm xuất phát, không phải thu nhập. Ví lưu trữ vẫn hiện lịch sử và được tính trong tổng hiện tại, nhưng không làm mặc định cho giao dịch mới. |
| **Ngân sách** | Kế hoạch → Ngân sách → tháng + danh mục chi + hạn mức → xem **đã chi / hạn mức / còn hoặc vượt**. Khi sắp hết (từ 80%) hay vượt, dùng chữ và số, không dựa vào màu. Vượt hạn mức không tự chặn ghi giao dịch. |
| **Mục tiêu** | Kế hoạch → Mục tiêu → tên, mốc tiền, ngày → Ghi nhận khoản góp → lịch sử và tiến độ. Ghi rõ **“Khoản góp không trừ tiền trong ví”** tại thao tác; không tính khoản góp là chi. |
| **Báo cáo** | Chọn tháng/năm → thu, chi, chênh lệch → phân bổ danh mục chi hoặc ví → giao dịch cùng kỳ/bộ lọc. Phân biệt *không có dữ liệu* với *thu bằng chi*, cho quay lại kỳ đã chọn. |
| **Danh mục, nhãn, định kỳ** | Cá nhân → quản lý danh mục thu/chi (lưu trữ không xóa lịch sử), gắn/bỏ nhãn. Khi tạo lịch: loại, số tiền, ví, danh mục, ngày kế, chu kỳ; hiển thị ngày kế và đang chạy/tạm dừng. Đây là lịch ghi sổ, không phải sự ủy quyền thanh toán; demo không hứa chạy nền như máy chủ. |
| **Dữ liệu và riêng tư** | CSV = danh sách giao dịch; xem trước, báo dòng lỗi/trùng và kết quả, không âm thầm nhập phần lỗi. JSON = sao lưu toàn bộ dữ liệu tài chính; cho xem tệp và số bản ghi, cảnh báo **thay thế** sổ hiện tại, cho hủy/xuất bản an toàn trước. Tệp không mã hóa, có ghi chú riêng tư. Demo không trộn tệp thật. Khóa app chỉ áp dụng sau khi bật và xác thực; xóa tài khoản là hành động riêng, không đặt cạnh nút lưu bình thường. |

## 3. Quy tắc xuyên màn

- **Số liệu:** VND nguyên, định dạng `35.000 ₫`; *chi* “−”, *thu* “+”, *chuyển* có hai ví và ký hiệu/nhãn rõ. `Thu − Chi` theo kỳ không gồm chuyển và điều chỉnh. Số dư ví gồm số dư đầu kỳ, thu/chi, chuyển đến/đi và điều chỉnh. Không vẽ đường số dư từ chuỗi chi tiêu; hình nền không mang ý nghĩa biểu đồ.
- **Điều hướng và nhập liệu:** Back hệ thống/“Quay lại” trở về bước hợp lý; không bỏ nháp có thay đổi mà không báo. Nút Lưu không nhận nhấn hai lần; thử lại một lần lưu bị gián đoạn không được nhân đôi giao dịch. Chỉ hiện lỗi sau khi nhập hoặc lưu, nói chính xác cần sửa trường nào, giữ dữ liệu hợp lệ.
- **Phản hồi:** tải đầu → một trạng thái chờ; thành công có dữ liệu → nội dung; thành công rỗng → một minh họa + lối đi; mất kết nối → thử lại; hết phiên → đăng nhập lại. Khi chỉ đang làm mới, nên giữ dữ liệu cũ với chỉ báo cập nhật. Không hiện “0 ₫” thay cho kết quả tải lỗi.
- **Nhận diện:** nền giấy, mực đậm, pistachio cho điểm chọn/điểm nhấn. Số tiền lớn và danh sách phẳng; biểu đồ và giao dịch trên nền ít họa tiết. Không dùng mèo làm trung tâm. Một minh họa tài chính cho một trạng thái, không rải vào mọi hàng.
- **Khả năng tiếp cận:** vùng chạm mục tiêu 48 dp Android / ít nhất 44 pt iOS; nút chỉ có biểu tượng cần tên tiếng Việt (“Tháng trước”, không phải “‹”). Báo tab đang chọn/đang xử lý; cho đọc điểm biểu đồ bằng văn bản và nút, không bắt buộc kéo đồ thị. Test chữ hệ thống lớn, sáng/tối, màn hẹp, bàn phím không che nút lưu. Màu, rung hoặc hoạt ảnh không được là tín hiệu duy nhất.

## 4. Kịch bản nghiệm thu trên điện thoại

| Thử | Dấu hiệu đạt |
|---|---|
| Bật chế độ máy bay → dùng thử → ghi khoản cà phê **35.000 ₫** → rời demo → vào lại | Vào được không đăng nhập; khoản mới xuất hiện đúng một lần, ví giảm 35.000 ₫, chi tháng tăng cùng số; lần thử mới trở về bộ mẫu. |
| Tài khoản thật mới, chưa có ví/danh mục | Có lối tường minh để thiết lập và lưu khoản đầu tiên; không có số mẫu lẫn trong số thật. |
| Chuyển **100.000 ₫** từ A sang B; sau đó góp mục tiêu **50.000 ₫** | A giảm 100.000 ₫, B tăng tương ứng; chuyển không đổi tổng ví/thu/chi. Góp tăng tiến độ 50.000 ₫, không đổi ví/thu/chi. |
| Chuyển sang tháng trước; tìm ghi chú không tồn tại; làm mất kết nối ở chế độ thật | Đúng kỳ và nhãn số liệu; “Không có kết quả” có bỏ lọc; lỗi mạng có thử lại, không hiển thị sổ trống giả. |
| Sửa/xóa một khoản; hủy khôi phục JSON; khóa rồi mở lại app | Nháp hoặc xác nhận rõ ràng, số dư tính lại đúng; hủy khôi phục không đổi dữ liệu; khóa không để lộ màn sổ đã bảo vệ. |
| TalkBack/VoiceOver, theme tối, chữ lớn | Đi tới được nút Thêm/Lưu/Quay lại; hiểu số tiền, loại giao dịch, trạng thái; không bị cắt nút hoặc phải phân biệt màu để dùng. |

**Sau khi có feedback:** tối ưu theo thời gian hoàn tất khoản chi đầu tiên, điểm người dùng phải quay lui và lỗi nhập gặp lại. Date picker bản địa, nhớ ví dùng cuối theo tài khoản và lọc nâng cao là cải tiến sau thử nghiệm; không phải điều kiện để gọi bản demo là “đồng bộ offline”.
