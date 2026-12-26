# Nummivio — thông báo dữ liệu cá nhân (bản nháp trước khi mở dùng thật)

Nummivio là sổ ghi thu chi cá nhân, không truy cập tài khoản ngân hàng và không thực hiện chuyển tiền. App lưu thông tin tài khoản (email, tên hiển thị, mật khẩu đã băm ở máy chủ), cấu hình ví, danh mục, giao dịch do người dùng nhập, mục tiêu, ngân sách và lịch định kỳ. Thông tin được dùng để vận hành sổ thu chi, xác thực, đồng bộ và hỗ trợ khôi phục khi được cấu hình.

Dữ liệu thật lưu ở máy chủ do chủ ứng dụng lựa chọn; truyền qua HTTPS. Backup server được mã hóa theo quy trình triển khai. Vị trí host, thời hạn giữ backup, người quản trị và kênh hỗ trợ cần điền trước khi mời người khác. Người dùng có thể xuất bản backup JSON (không tự mã hóa), sửa thông tin tài khoản hoặc xóa tài khoản trong app; backup hệ thống có thể giữ một bản cũ cho đến hết thời hạn đã công bố. Chế độ demo không tạo tài khoản thật và mất dữ liệu khi thoát/khởi động lại. Không dùng dữ liệu thật trong demo.

Không tích hợp quảng cáo, bán dữ liệu hoặc dịch vụ ngân hàng. Nếu cấu hình email khôi phục, nhà cung cấp SMTP sẽ nhận địa chỉ email và mã cần gửi. Không gửi nội dung giao dịch vào log/analytics. Chủ app cần rà lại nội dung này theo hệ thống thật, nhà cung cấp hạ tầng và quy định áp dụng trước khi phân phối cho người khác; đây chưa phải thông báo pháp lý cuối.
