# Nummivio — audit dropdown, selection & form
**Mốc kiểm tra:** source v0.1.13 đã phát hành, ảnh Android dark mode của người dùng. Chỉ audit + thiết kế đề xuất, không chỉnh source app.

## P0 — chính xác lỗi trong ảnh
1. `CategorySheet.tsx:46–52`: tạo danh mục con từ nút + đã có cha nhưng vẫn hiển thị segment Chính/Con, toàn bộ danh sách cha, tick, lựa chọn tạo nhóm mới. Form nằm trong ScrollView của bottom sheet cố định 78% chiều cao; CTA “Tạo và chọn” và nút quay lại cũng nằm trong scroll → trên thiết bị thấp, font lớn/IME, CTA ngoài viewport.
2. `Features.tsx:488–516`: form tạo/sửa danh mục tại Cài đặt dùng component khác, danh sách icon và quy tắc chọn cha khác nhau. Đây là nguyên nhân luồng đã duyệt không nhất quán.
3. `LedgerUI.tsx:31–32`: ActionRow selected có nền mạnh nhưng không có padding ngang trái; nhãn/icon gần mép. Một số caller truyền thêm check; một số không. `secondary.tsx:132–142` Line thay đổi padding từ 0 thành 9 khi selected → nội dung dịch chuyển khi chọn.
4. `LedgerUI.tsx:22–28` Segment có default accent=false: active = bg (gần đen trong dark); `secondary.tsx:144–148` Segments lại tô accent trực tiếp, không dùng motion chung. Cùng chức năng nhưng khác shape, token và animation.
5. `WalletEditor.tsx:19–24`: icon active đồng thời có border, accent và check; `TransactionEditor.tsx:132`: chọn ví chỉ tick, không khai báo selected state; `CategorySheet.tsx:56–59` tìm kiếm chỉ tick, danh sách thường lại highlight + tick.
6. So sánh color token gốc: dark selected text #F3F3EE / #44573B = 7,06:1; secondary #C0C1B9 / #44573B = 4,33:1 (thấp hơn mục tiêu 4,5:1 cho chữ nhỏ). Segment tối không accent #10110F / #1D1E1B chỉ 1,13:1. Không đổi palette brand; dùng màu chữ phù hợp khi selected và dấu hiệu ngoài màu (độ đậm, hình dạng, semantic state).
   
## Phạm vi rà soát toàn app
| Vị trí | Vấn đề | Giải pháp |
| --- | --- | --- |
| Ghi/sửa giao dịch — danh mục, ví | Nhiều kiến trúc chọn; form con bị dài; header sửa và ghi khác | Dùng chung CategoryEditor và CatalogPicker; cha có sẵn; row icon/tên; CTA pin; giữ dữ liệu giao dịch khi back |
| Ví — loại ví | 5 giá trị cố định nhưng dùng sheet lồng | Menu neo đúng field, tự lật lên/xuống theo khoảng trống, chọn xong đóng; không đổi icon đã chọn thủ công |
| Ví/danh mục/mục tiêu — icon | ba cue active; danh mục ở hai luồng có bộ icon khác nhau | Một IconPicker với cùng thư viện icon, grid đều, accent nhẹ + độ đậm/viền tương phản nếu cần; không tick trang trí |
| Sổ — bộ lọc | 3 picker riêng; không có tìm kiếm khi danh sách dài | Dùng chung picker, chỉ dùng sheet có search khi nhiều lựa chọn; nút Áp dụng cố định, Đặt lại chỉ khi cần |
| Báo cáo — theo danh mục/ví/ngày | 3 lựa chọn lại mở bottom sheet | Popup gọn neo vào control; filter ví dùng sheet searchable; hiển thị rõ scope hiện tại |
| Chọn kỳ tháng/năm — sổ, báo cáo, ngân sách | SearchPeriodSheet và PeriodChoice dùng màn hình toàn phần dù nội dung ngắn; Segment khác nhau | Dùng chung period selector + calendar/month grid trong sheet; giữ tháng căn giữa; thống nhất state hôm nay vs ngày đã chọn |
| Ngân sách — multi-select | checkbox là đúng nhưng nhiều caption, danh sách hạn mức đã có nằm cuối, dễ lẫn | Giữ checkbox cho multi-select; checkbox covered vs disabled phân biệt rõ; số mục đã chọn và CTA cố định; không bỏ tick có vai trò chức năng |
| Danh mục — chính/con, sửa/archive | Form duplicate; chỉ kiểm soát 1–2 cấp; caption nhiều | Một CategoryEditor theo context: thêm chính hoặc con; row “Thuộc nhóm” chỉ khi cần; không thêm tab Chi/Thu nếu đã kế thừa từ màn ngoài |
| Giao dịch định kỳ | PickerField cho cả ví, danh mục, tần suất; dùng sheet cả 3 lựa chọn | Menu tần suất, sheet ví/danh mục; giữ hạn chế lựa chọn đã archive |
| Calendar | selected ngày + today có cùng cue khó đọc khi trùng | Viền cho today, accent cho selected; trạng thái vô hiệu rõ ràng, giữ ngày tương lai ở luồng ghi khoản |
| Tab bar, filter icon, chip | có trường hợp badge/dot/tick chồng cue | Tab bar giữ bố cục đã duyệt và motion gốc; filter active dùng một cue + count khi có nhiều; chip active nền+font weight, không tick |

## Design contract
- `SelectField`: một row ổn định chiều cao và padding; tên giá trị là chính, chevron xuống chỉ khi thực sự mở menu.
- `SingleSelectMenu`: popup neo vào field cho 2–6 lựa chọn cố định, không dim thêm toàn app, chọn tự đóng; auto flip và clamp theo viewport, IME, safe area; trigger nhận lại focus.
- `CatalogPickerSheet`: danh sách động/dài, tìm kiếm nếu cần; scroll nội dung, footer không scroll. Quay lại không mất draft. Không full-screen khi sheet đủ chỗ.
- `SelectableRow`: padding 12, touch target tối thiểu 48dp; không đổi vị trí icon/text khi active. Selected = accent + semibold, có state accessible; chỉ thêm radio/check nếu cần xác định ngữ nghĩa rõ; checkbox dành riêng multi-select.
- `Segment`: một implementation có spring cũ, accent nhất quán; `IconPicker`: một grid; không thay font, palette, icon gốc.
- `CategoryEditor`: từ + cạnh chip → “Thêm danh mục con”, cha đã điền; tên + icon chung hàng, cỡ chữ lớn được xuống dòng; Lưu pin footer. Từ + Cài đặt → “Thêm danh mục chi/thu”, chọn nhóm nếu muốn mục con. Cả hai cùng API, giữ lại lịch sử, tránh tạo trùng, không thay đổi loại hoặc cha ngoài ý muốn.
- Không sửa các layout đã duyệt khác nếu không có lỗi cụ thể. Giữ nguyên 12 motion token và behavior reduced motion.

## Kiểm thử trước build
- Ghi mới / sửa / chuyển ví; thêm danh mục chính, con từ chip, con từ Cài đặt; đổi cha; từ chối trùng tên; quay lại / discard; chọn icon; lưu thông tin và tự chọn danh mục vừa tạo đúng.
- 0, 1, 5, 50 lựa chọn; tên rất dài; tìm có dấu/không dấu; font scale 1.0/1.3/1.5; màn 320/360/390; dark/light; keyboard mở/đóng; safe area; nút Back và bấm ngoài popup; focus return.
- Check contrast chữ nhỏ ≥4,5:1; click target ≥48dp; TalkBack chọn/đã chọn/disabled/expanded; multi-select rõ.
- Test thật Android modal/keypad/navigation và kiểm tra fps trước khi gọi “mượt”. APK và source gốc giữ nguyên, build riêng khi được duyệt.

## Tham khảo (định hướng interaction, không sao chép giao diện)
- Apple HIG — Pickers: https://developer.apple.com/design/human-interface-guidelines/pickers
- Apple HIG — Pop-up buttons: https://developer.apple.com/design/human-interface-guidelines/pop-up-buttons
- Apple HIG — Segmented controls: https://developer.apple.com/design/human-interface-guidelines/segmented-controls
- Material 3 Menus: https://m3.material.io/components/menus/overview
- Android Accessibility: https://developer.android.com/guide/topics/ui/accessibility/apps

Các ảnh trong cuộc trò chuyện là mockup thiết kế bằng Manrope, màu và vector icon của Nummivio; chưa phải ảnh chụp bản sửa trên Android.
