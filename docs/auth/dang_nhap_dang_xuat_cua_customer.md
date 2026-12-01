# ĐẶC TẢ CHỨC NĂNG ĐĂNG NHẬP -- ĐĂNG XUẤT CỦA CUSTOMER

## 1. Mục đích và phạm vi

Tài liệu mô tả các chức năng, quy tắc nghiệp vụ và yêu cầu bảo mật đối
với quy trình đăng ký, đăng nhập, đăng xuất và quản lý tài khoản của
**Customer (khách hàng)**.

Phạm vi bao gồm:

-   Đăng ký tài khoản Customer.
-   Xác minh email/số điện thoại (nếu hệ thống áp dụng).
-   Đăng nhập và đăng xuất.
-   Quên, đặt lại và đổi mật khẩu.
-   Quản lý phiên đăng nhập và thiết bị.
-   Kiểm soát truy cập và bảo vệ tài khoản.

Tài liệu này chỉ đặc tả trải nghiệm và quyền của Customer. Các vai trò
như Admin, Owner hoặc Employee cần có đặc tả phân quyền riêng.

## 2. Thuật ngữ

  Thuật ngữ        Ý nghĩa
  ---------------- ---------------------------------------------------
  Customer         Khách hàng sử dụng hệ thống
  Authentication   Xác thực danh tính người dùng
  Authorization    Kiểm tra quyền được phép thực hiện
  Access Token     Token ngắn hạn dùng để gọi API được bảo vệ
  Refresh Token    Token dùng để xin Access Token mới
  Session          Phiên đăng nhập của người dùng
  MFA/2FA          Xác thực đa yếu tố/hai yếu tố
  OTP              Mã xác minh dùng một lần
  Password Hash    Giá trị băm mật khẩu được lưu trong cơ sở dữ liệu

## 3. Danh sách chức năng

### 3.1. Đăng ký tài khoản (Register)

  ------------------------------------------------------------------------
                           STT Chức năng             Mô tả / quy tắc
  ---------------------------- --------------------- ---------------------
                             1 Nhập họ và tên        Bắt buộc; loại bỏ
                                                     khoảng trắng thừa và
                                                     kiểm tra độ dài hợp
                                                     lệ

                             2 Nhập email            Bắt buộc nếu email là
                                                     định danh đăng nhập;
                                                     chuẩn hóa trước khi
                                                     kiểm tra trùng

                             3 Nhập số điện thoại    Bắt buộc nếu nghiệp
                                                     vụ yêu cầu; kiểm tra
                                                     định dạng và tính duy
                                                     nhất

                             4 Nhập mật khẩu         Bắt buộc; áp dụng
                                                     chính sách mật khẩu
                                                     tại Mục 7

                             5 Xác nhận mật khẩu     Phải trùng khớp với
                                                     mật khẩu đã nhập

                             6 Hiển thị/ẩn mật khẩu  Cho phép Customer
                                                     kiểm tra nội dung
                                                     đang nhập

                             7 Đồng ý điều khoản     Yêu cầu xác nhận điều
                                                     khoản/chính sách
                                                     trước khi đăng ký nếu
                                                     hệ thống quy định

                             8 Kiểm tra dữ liệu      Backend kiểm tra lại
                                                     toàn bộ dữ liệu;
                                                     không chỉ dựa vào
                                                     kiểm tra Frontend

                             9 Kiểm tra trùng tài    Email/số điện thoại
                               khoản                 không được trùng theo
                                                     quy tắc định danh của
                                                     hệ thống

                            10 Tạo tài khoản         Lưu thông tin
                                                     Customer và gán vai
                                                     trò Customer mặc định
                                                     ở phía Backend

                            11 Xác minh email/SĐT    Gửi OTP hoặc liên kết
                                                     xác minh nếu quy
                                                     trình yêu cầu

                            12 Trạng thái tài khoản  Có thể gồm Pending
                                                     Verification, Active,
                                                     Locked, Disabled

                            13 Thông báo kết quả     Hiển thị thông báo rõ
                                                     ràng, không tiết lộ
                                                     dữ liệu nhạy cảm
  ------------------------------------------------------------------------

**Luồng đăng ký đề xuất:**

1.  Customer mở màn hình đăng ký.
2.  Nhập thông tin cá nhân và thông tin đăng nhập.
3.  Frontend kiểm tra dữ liệu cơ bản.
4.  Backend kiểm tra định dạng, độ dài, trùng lặp và chính sách mật
    khẩu.
5.  Backend tạo tài khoản với vai trò Customer mặc định.
6.  Nếu cần xác minh, hệ thống gửi OTP/liên kết xác minh và đặt trạng
    thái Pending Verification.
7.  Customer xác minh thành công; tài khoản chuyển sang Active.
8.  Hệ thống thông báo đăng ký thành công.

**Quy tắc bắt buộc:**

-   Không cho phép Customer tự chọn hoặc tự nâng quyền thành Admin,
    Owner hay Employee.
-   Không lưu mật khẩu dạng văn bản thuần.
-   Không tạo nhiều tài khoản trùng định danh theo chính sách của hệ
    thống.
-   OTP/liên kết xác minh phải có thời hạn, giới hạn số lần thử và chỉ
    sử dụng được một lần.

### 3.2. Đăng nhập (Login)

  ------------------------------------------------------------------------
                           STT Chức năng             Mô tả / quy tắc
  ---------------------------- --------------------- ---------------------
                             1 Nhập email/SĐT        Dùng định danh đăng
                                                     nhập được hệ thống hỗ
                                                     trợ

                             2 Nhập mật khẩu         Bắt buộc

                             3 Hiển thị/ẩn mật khẩu  Cho phép bật/tắt hiển
                                                     thị

                             4 Ghi nhớ đăng nhập     Tùy chọn duy trì đăng
                                                     nhập lâu hơn trên
                                                     thiết bị tin cậy

                             5 Quên mật khẩu         Điều hướng đến quy
                                                     trình khôi phục

                             6 Kiểm tra tài khoản    Kiểm tra tài khoản có
                                                     tồn tại và được phép
                                                     đăng nhập

                             7 Kiểm tra mật khẩu     Xác minh bằng thuật
                                                     toán kiểm tra hash an
                                                     toàn

                             8 Kiểm tra trạng thái   Từ chối tài khoản
                                                     chưa xác minh, bị
                                                     khóa hoặc bị vô hiệu
                                                     hóa theo chính sách

                             9 Giới hạn đăng nhập    Áp dụng giới hạn theo
                               sai                   tài khoản và IP

                            10 CAPTCHA/xác minh bổ   Kích hoạt khi phát
                               sung                  hiện hành vi đáng ngờ

                            11 MFA/OTP               Yêu cầu bước xác minh
                                                     bổ sung nếu tài khoản
                                                     hoặc hệ thống bật MFA

                            12 Tạo phiên đăng nhập   Tạo session hoặc cấp
                                                     token sau khi xác
                                                     thực thành công

                            13 Ghi nhận đăng nhập    Ghi thời gian, kết
                                                     quả, thiết bị và
                                                     thông tin mạng phù
                                                     hợp

                            14 Điều hướng            Chuyển Customer đến
                                                     trang phù hợp sau khi
                                                     đăng nhập
  ------------------------------------------------------------------------

**Luồng đăng nhập đề xuất:**

1.  Customer nhập email/SĐT và mật khẩu.
2.  Frontend kiểm tra trường bắt buộc và định dạng cơ bản.
3.  Backend áp dụng rate limit trước khi xử lý xác thực.
4.  Backend tìm tài khoản và kiểm tra trạng thái.
5.  Backend xác minh mật khẩu với password hash đã lưu.
6.  Nếu thông tin sai, tăng bộ đếm đăng nhập thất bại và trả thông báo
    chung.
7.  Nếu cần MFA, yêu cầu Customer hoàn tất bước xác minh.
8.  Nếu thành công, tạo session hoặc cấp Access Token và Refresh Token.
9.  Ghi nhận sự kiện đăng nhập thành công.
10. Điều hướng Customer đến trang chủ hoặc trang được phép truy cập.

**Quy tắc thông báo:** Không nên cho biết riêng rằng email có tồn tại
hay không. Có thể sử dụng thông báo chung như: "Thông tin đăng nhập
không chính xác hoặc tài khoản không thể đăng nhập."

### 3.3. Đăng xuất (Logout)

  ------------------------------------------------------------------------
                           STT Chức năng             Mô tả / quy tắc
  ---------------------------- --------------------- ---------------------
                             1 Đăng xuất thiết bị    Kết thúc phiên đăng
                               hiện tại              nhập đang sử dụng

                             2 Thu hồi Refresh Token Không cho phép dùng
                                                     token cũ để xin
                                                     Access Token mới

                             3 Hủy Session           Thu hồi session phía
                                                     Server nếu hệ thống
                                                     dùng session

                             4 Xóa cookie xác thực   Xóa cookie với đúng
                                                     thuộc tính và phạm vi
                                                     đã tạo

                             5 Xóa thông tin xác     Xóa token/dữ liệu xác
                               thực phía Client      thực được lưu phía
                                                     Client

                             6 Xóa dữ liệu nhạy cảm  Xóa cache hoặc dữ
                               tạm thời              liệu cá nhân nhạy cảm
                                                     khỏi trạng thái ứng
                                                     dụng phù hợp

                             7 Điều hướng sau đăng   Chuyển về trang đăng
                               xuất                  nhập hoặc trang công
                                                     khai

                             8 Ghi nhận sự kiện      Lưu thời gian và
                                                     phiên đã đăng xuất

                             9 Chặn truy cập lại     API riêng tư phải từ
                                                     chối phiên/token đã
                                                     bị thu hồi hoặc hết
                                                     hạn
  ------------------------------------------------------------------------

**Luồng đăng xuất đề xuất:**

1.  Customer chọn Đăng xuất.
2.  Frontend gửi yêu cầu logout đến Backend.
3.  Backend thu hồi Refresh Token/session hiện tại.
4.  Backend ghi nhận sự kiện đăng xuất.
5.  Frontend xóa dữ liệu xác thực cục bộ và dữ liệu nhạy cảm phù hợp.
6.  Frontend điều hướng về trang công khai/đăng nhập.
7.  Những yêu cầu tiếp theo sử dụng phiên đã thu hồi phải bị từ chối.

**Lưu ý:** Chỉ xóa token ở Frontend không đảm bảo token đã mất hiệu lực
ở Backend. Cần có cơ chế thu hồi Refresh Token/session. Với JWT Access
Token còn hạn, muốn vô hiệu hóa ngay lập tức cần thiết kế thêm cơ chế
kiểm tra trạng thái thu hồi, token version hoặc danh sách chặn; nếu
không, token có thể còn dùng được đến khi hết hạn.

### 3.4. Quên mật khẩu (Forgot Password)

1.  Customer chọn "Quên mật khẩu".
2.  Nhập email hoặc số điện thoại đã đăng ký.
3.  Backend trả thông báo chung, tránh tiết lộ tài khoản có tồn tại.
4.  Nếu tài khoản hợp lệ, hệ thống gửi OTP hoặc liên kết đặt lại mật
    khẩu.
5.  Customer nhập OTP hoặc mở liên kết.
6.  Backend kiểm tra mã/token, thời hạn, số lần thử và trạng thái đã sử
    dụng.
7.  Customer nhập mật khẩu mới và xác nhận mật khẩu.
8.  Backend kiểm tra chính sách mật khẩu.
9.  Backend cập nhật password hash.
10. OTP/liên kết được đánh dấu đã sử dụng và không thể dùng lại.
11. Hệ thống thu hồi các phiên/Refresh Token cũ theo chính sách.
12. Gửi thông báo đổi mật khẩu thành công.

### 3.5. Đổi mật khẩu (Change Password)

-   Customer phải đăng nhập.
-   Yêu cầu nhập mật khẩu hiện tại.
-   Yêu cầu nhập mật khẩu mới và xác nhận mật khẩu mới.
-   Kiểm tra mật khẩu hiện tại.
-   Kiểm tra mật khẩu mới theo chính sách độ mạnh.
-   Không cho phép mật khẩu mới trùng mật khẩu hiện tại.
-   Cập nhật hash mật khẩu, không lưu mật khẩu gốc.
-   Gửi thông báo thay đổi mật khẩu.
-   Khuyến nghị thu hồi các phiên khác và yêu cầu đăng nhập lại trên
    thiết bị khác.

### 3.6. Quản lý phiên đăng nhập (Session Management)

  -----------------------------------------------------------------------
  Chức năng                           Quy tắc đề xuất
  ----------------------------------- -----------------------------------
  Thời hạn Access Token               Khoảng 15 phút

  Thời hạn Refresh Token              Ví dụ 7 ngày; cần điều chỉnh theo
                                      mức rủi ro

  Remember Me                         Có thể duy trì tối đa 30 ngày nếu
                                      được bật và có biện pháp bảo vệ phù
                                      hợp

  Tự động hết hạn                     Hết hạn sau thời gian không hoạt
                                      động hoặc hết thời hạn tuyệt đối

  Refresh Token Rotation              Mỗi lần làm mới phải cấp token mới
                                      và vô hiệu hóa token cũ

  Đăng xuất tất cả thiết bị           Thu hồi toàn bộ session/Refresh
                                      Token của Customer

  Xem thiết bị đăng nhập              Hiển thị các phiên/thiết bị đang
                                      hoạt động nếu sản phẩm hỗ trợ

  Đăng xuất một thiết bị              Cho phép thu hồi phiên được chọn

  Phát hiện bất thường                Ghi nhận và yêu cầu xác minh bổ
                                      sung khi có dấu hiệu rủi ro
  -----------------------------------------------------------------------

Các thời hạn trên là cấu hình tham khảo, không phải giá trị bắt buộc cho
mọi hệ thống.

## 4. Quy tắc phân quyền dành cho Customer

1.  Khi đăng ký, Backend tự gán vai trò Customer mặc định.
2.  Customer chỉ được truy cập chức năng dành cho Customer.
3.  Backend phải kiểm tra quyền trên từng API; không chỉ ẩn/hiện nút ở
    Frontend.
4.  Customer chỉ được xem hoặc chỉnh sửa dữ liệu thuộc quyền sở hữu của
    mình.
5.  Không cho phép Customer tự sửa role, trạng thái tài khoản, quyền hạn
    hoặc các trường quản trị.
6.  Tài khoản bị khóa/vô hiệu hóa phải bị từ chối truy cập các chức năng
    cần xác thực.
7.  Các API quan trọng phải kiểm tra quyền sở hữu tài nguyên để ngăn
    truy cập dữ liệu của Customer khác.

## 5. Yêu cầu bảo mật

  ------------------------------------------------------------------------
                           STT Cơ chế                Yêu cầu
  ---------------------------- --------------------- ---------------------
                             1 HTTPS                 Bắt buộc sử dụng
                                                     HTTPS trong môi
                                                     trường triển khai

                             2 Password Hashing      Dùng Argon2id; bcrypt
                                                     hoặc PBKDF2 khi có lý
                                                     do tương thích

                             3 Salt                  Mỗi mật khẩu có salt
                                                     riêng; thư viện hash
                                                     mật khẩu thường tự
                                                     quản lý

                             4 Brute Force           Hạn chế thử mật khẩu
                               Protection            liên tục

                             5 Rate Limiting         Giới hạn request theo
                                                     tài khoản, IP và tín
                                                     hiệu rủi ro

                             6 Account Lockout       Có thể tạm trì hoãn
                                                     hoặc khóa có thời hạn
                                                     khi có nhiều lần thất
                                                     bại

                             7 CAPTCHA               Chỉ yêu cầu khi có
                                                     dấu hiệu tự động
                                                     hóa/rủi ro

                             8 MFA                   Hỗ trợ xác thực bổ
                                                     sung, đặc biệt với
                                                     thao tác nhạy cảm

                             9 SQL Injection         Dùng ORM hoặc truy
                                                     vấn tham số hóa

                            10 XSS                   Escape/encode đầu ra,
                                                     kiểm soát nội dung và
                                                     dùng biện pháp bảo vệ
                                                     phù hợp

                            11 CSRF                  Dùng CSRF token hoặc
                                                     cơ chế phù hợp khi
                                                     xác thực bằng cookie

                            12 Cookie                Cookie xác thực cần
                                                     HttpOnly, Secure và
                                                     SameSite phù hợp

                            13 Token Validation      Kiểm tra chữ ký,
                                                     issuer, audience,
                                                     thời hạn và claims
                                                     cần thiết

                            14 Refresh Token         Luân chuyển Refresh
                               Rotation              Token và phát hiện
                                                     tái sử dụng token cũ

                            15 Error Handling        Không trả thông tin
                                                     giúp dò tài khoản
                                                     hoặc cấu trúc hệ
                                                     thống

                            16 Audit Log             Ghi nhận sự kiện đăng
                                                     nhập, đăng xuất, đổi
                                                     mật khẩu và hoạt động
                                                     bảo mật

                            17 Data Protection       Không ghi mật khẩu,
                                                     OTP hoặc token đầy đủ
                                                     vào log

                            18 Authorization         Kiểm tra quyền và
                                                     quyền sở hữu dữ liệu
                                                     tại Backend
  ------------------------------------------------------------------------

### 5.1. Giới hạn đăng nhập sai

Một cấu hình ban đầu có thể tham khảo:

  -----------------------------------------------------------------------
                           Số lần thất bại Hành động tham khảo
  ---------------------------------------- ------------------------------
                                      1--4 Cho phép thử lại; ghi nhận số
                                           lần thất bại

                                         5 Áp dụng trì hoãn hoặc khóa tạm
                                           thời khoảng 5 phút

                         Tiếp tục thất bại Tăng thời gian trì hoãn theo
                                           cấp độ, ví dụ 15--30 phút

                    Có dấu hiệu bất thường Yêu cầu CAPTCHA/MFA hoặc xác
                                           minh bổ sung
  -----------------------------------------------------------------------

**Lưu ý triển khai:**

-   Theo dõi cả tài khoản và IP; không chỉ dựa vào IP.
-   Dùng thời gian trì hoãn tăng dần để giảm brute force.
-   Tránh khóa vĩnh viễn chỉ vì nhập sai nhiều lần.
-   Có biện pháp chống kẻ xấu cố tình làm tài khoản Customer bị khóa.
-   Không tiết lộ bộ đếm hoặc trạng thái nội bộ không cần thiết cho
    người dùng.

### 5.2. Bảo vệ OTP

-   OTP nên có thời hạn ngắn, ví dụ 3--5 phút.
-   OTP chỉ được sử dụng một lần.
-   Giới hạn số lần nhập sai và số lần gửi lại.
-   Có khoảng thời gian chờ giữa các lần gửi.
-   Không ghi OTP dạng rõ vào log.
-   Không sử dụng OTP cũ sau khi đã tạo mã mới, theo chính sách của hệ
    thống.

## 6. Quy định Access Token và Refresh Token

Nếu hệ thống sử dụng JWT/token:

  Thành phần             Giá trị tham khảo   Mục đích
  ---------------------- ------------------- --------------------------------
  Access Token           15 phút             Gọi API cần xác thực
  Refresh Token          7 ngày              Xin Access Token mới
  Remember Me            Tối đa 30 ngày      Duy trì đăng nhập có kiểm soát
  OTP                    3--5 phút           Xác minh một lần
  Reset Password Token   10--15 phút         Đặt lại mật khẩu

**Luồng làm mới token:**

1.  Customer đăng nhập thành công.
2.  Backend cấp Access Token và Refresh Token.
3.  Frontend gửi Access Token khi gọi API cần xác thực.
4.  Khi Access Token hết hạn, Frontend gửi Refresh Token đến endpoint
    làm mới.
5.  Backend xác minh Refresh Token, trạng thái phiên và thời hạn.
6.  Backend cấp Access Token mới cùng Refresh Token mới.
7.  Refresh Token cũ bị vô hiệu hóa.
8.  Nếu phát hiện Refresh Token cũ bị sử dụng lại, Backend thu hồi nhóm
    token/phiên liên quan và yêu cầu đăng nhập lại.

**Lưu ý:** Với ứng dụng web, ưu tiên lưu Refresh Token trong cookie
HttpOnly, Secure, SameSite phù hợp thay vì localStorage. Cần cấu hình
CORS và CSRF tương ứng với kiến trúc triển khai.

## 7. Chính sách độ mạnh mật khẩu (Password Policy)

### 7.1. Quy định đề xuất

  Tiêu chí            Quy định
  ------------------- -----------------------------------------
  Độ dài tối thiểu    12 ký tự
  Độ dài tối đa       Hỗ trợ ít nhất 64 ký tự
  Chữ hoa             Khuyến khích
  Chữ thường          Khuyến khích
  Chữ số              Khuyến khích
  Ký tự đặc biệt      Khuyến khích
  Mật khẩu phổ biến   Từ chối
  Mật khẩu bị rò rỉ   Từ chối nếu có dịch vụ kiểm tra phù hợp
  Mật khẩu dễ đoán    Từ chối hoặc cảnh báo
  Mật khẩu xác nhận   Phải trùng mật khẩu mới

Không nên chỉ đánh giá mật khẩu bằng việc có đủ chữ hoa, chữ thường, số
và ký tự đặc biệt. Độ dài, tính khó đoán và việc không nằm trong danh
sách mật khẩu phổ biến/bị lộ quan trọng hơn.

### 7.2. Ví dụ minh họa

  -----------------------------------------------------------------------
  Mật khẩu ví dụ                      Đánh giá
  ----------------------------------- -----------------------------------
  `12345678`                          Không đạt -- quá phổ biến

  `Long123456`                        Yếu -- ngắn và dễ đoán

  `Long@2026`                         Chưa đạt độ dài tối thiểu đề xuất

  `Mekong!Auto#2026@Secure`           Dài hơn, nhưng vẫn cần kiểm tra
                                      tính phổ biến và khả năng bị lộ
  -----------------------------------------------------------------------

Ví dụ chỉ nhằm minh họa cách đánh giá; không sử dụng các chuỗi này làm
mật khẩu thật.

### 7.3. Lưu trữ mật khẩu

-   Tuyệt đối không lưu mật khẩu dạng Plain Text.
-   Ưu tiên Argon2id với cấu hình phù hợp khả năng máy chủ.
-   Có thể sử dụng bcrypt hoặc PBKDF2 nếu yêu cầu kỹ thuật/tương thích
    cần thiết.
-   Mỗi mật khẩu phải có salt riêng.
-   Không dùng MD5 hoặc SHA-256 thông thường để lưu mật khẩu.
-   Không gửi password hash về Frontend.
-   Không ghi mật khẩu vào log, analytics hoặc thông báo lỗi.

## 8. Gợi ý cấu trúc dữ liệu

Các bảng dưới đây là gợi ý; có thể gộp hoặc tách theo kiến trúc thực tế.

  -------------------------------------------------------------------------
  Bảng                      Mục đích                Dữ liệu chính gợi ý
  ------------------------- ----------------------- -----------------------
  `users`                   Lưu tài khoản Customer  id, full_name, email,
                                                    phone, password_hash,
                                                    status,
                                                    email_verified_at,
                                                    created_at

  `roles`                   Danh sách vai trò       id, role_name

  `user_roles`              Liên kết tài khoản và   user_id, role_id
                            vai trò                 

  `user_sessions`           Quản lý phiên đăng nhập id, user_id,
                                                    device_info,
                                                    created_at, expires_at,
                                                    revoked_at

  `refresh_tokens`          Quản lý Refresh Token   id, session_id,
                                                    token_hash, expires_at,
                                                    revoked_at, replaced_by

  `login_attempts`          Theo dõi đăng nhập thất id, identifier_hash,
                            bại                     ip, attempted_at,
                                                    result

  `password_reset_tokens`   Đặt lại mật khẩu        id, user_id,
                                                    token_hash, expires_at,
                                                    used_at

  `email_verifications`     Xác minh email          id, user_id,
                                                    token_hash, expires_at,
                                                    verified_at

  `otp_verifications`       Xác minh OTP            id, user_id, purpose,
                                                    otp_hash, expires_at,
                                                    attempts, used_at

  `audit_logs`              Lịch sử sự kiện bảo mật id, user_id,
                                                    event_type, ip,
                                                    device_info, created_at
  -------------------------------------------------------------------------

**Lưu ý dữ liệu:**

-   Không lưu Refresh Token hoặc reset token dạng rõ nếu có thể lưu hash
    an toàn.
-   Không lưu OTP dạng rõ trong log.
-   Chỉ lưu thông tin thiết bị/IP cần thiết cho bảo mật và vận hành;
    tuân thủ chính sách riêng tư và thời hạn lưu trữ.
-   `users.status` cần có quy tắc chuyển trạng thái rõ ràng.
-   Có thể lưu role trực tiếp trong cấu trúc hiện tại nếu hệ thống đã có
    mô hình phân quyền phù hợp; không nhất thiết tạo lại bảng.

## 9. Quy tắc trạng thái tài khoản

  -----------------------------------------------------------------------
  Trạng thái              Ý nghĩa                 Quy tắc đăng nhập
  ----------------------- ----------------------- -----------------------
  Pending Verification    Chưa hoàn tất xác minh  Chưa cho dùng chức năng
                                                  yêu cầu tài khoản đã
                                                  xác minh

  Active                  Đang hoạt động          Cho phép đăng nhập nếu
                                                  thông tin hợp lệ

  Locked                  Bị khóa tạm thời        Từ chối hoặc trì hoãn
                                                  đăng nhập đến khi hết
                                                  khóa

  Disabled                Bị vô hiệu hóa          Từ chối đăng nhập

  Deleted                 Đã xóa/ngừng sử dụng    Không cho đăng nhập
                          theo chính sách         
  -----------------------------------------------------------------------

Cần phân biệt khóa tạm thời do đăng nhập sai với khóa tài khoản do quản
trị viên hoặc quy trình nghiệp vụ.

## 10. Yêu cầu giao diện Customer

### 10.1. Màn hình đăng ký

-   Trường họ và tên.
-   Trường email.
-   Trường số điện thoại nếu bắt buộc.
-   Trường mật khẩu.
-   Trường xác nhận mật khẩu.
-   Nút hiển thị/ẩn mật khẩu.
-   Chỉ báo độ mạnh mật khẩu.
-   Checkbox đồng ý điều khoản nếu áp dụng.
-   Nút Đăng ký.
-   Liên kết chuyển sang Đăng nhập.
-   Khu vực hiển thị lỗi hợp lệ, dễ hiểu.

### 10.2. Màn hình đăng nhập

-   Trường email/số điện thoại.
-   Trường mật khẩu.
-   Nút hiển thị/ẩn mật khẩu.
-   Checkbox Ghi nhớ đăng nhập nếu hỗ trợ.
-   Liên kết Quên mật khẩu.
-   Nút Đăng nhập.
-   Liên kết Đăng ký.
-   Thông báo lỗi chung, không tiết lộ tài khoản có tồn tại hay không.

### 10.3. Màn hình quên/đặt lại mật khẩu

-   Trường email/số điện thoại.
-   Nút gửi mã hoặc liên kết khôi phục.
-   Trường OTP nếu sử dụng OTP.
-   Trường mật khẩu mới.
-   Trường xác nhận mật khẩu mới.
-   Chỉ báo độ mạnh mật khẩu.
-   Nút xác nhận đặt lại mật khẩu.
-   Thông báo thành công/thất bại.

### 10.4. Khu vực tài khoản

-   Hiển thị thông tin Customer cơ bản.
-   Chức năng đổi mật khẩu.
-   Danh sách thiết bị/phiên đăng nhập nếu hỗ trợ.
-   Đăng xuất thiết bị khác nếu hỗ trợ.
-   Đăng xuất tài khoản hiện tại.

## 11. Yêu cầu kiểm thử (Test Cases)

  -----------------------------------------------------------------------
  ID                      Tình huống kiểm thử     Kết quả mong đợi
  ----------------------- ----------------------- -----------------------
  AUTH-01                 Đăng ký với dữ liệu hợp Tạo tài khoản Customer
                          lệ                      thành công

  AUTH-02                 Đăng ký thiếu trường    Hiển thị lỗi hợp lệ
                          bắt buộc                

  AUTH-03                 Đăng ký email đã tồn    Từ chối tạo tài khoản
                          tại                     trùng

  AUTH-04                 Xác nhận mật khẩu không Không cho đăng ký
                          khớp                    

  AUTH-05                 Mật khẩu không đạt      Hiển thị yêu cầu điều
                          chính sách              chỉnh

  AUTH-06                 Đăng nhập đúng thông    Tạo phiên/cấp token
                          tin                     thành công

  AUTH-07                 Đăng nhập sai mật khẩu  Từ chối và ghi nhận
                                                  thất bại

  AUTH-08                 Đăng nhập tài khoản     Áp dụng chính sách xác
                          chưa xác minh           minh

  AUTH-09                 Đăng nhập tài khoản bị  Từ chối đăng nhập
                          khóa                    

  AUTH-10                 Đăng nhập sai nhiều lần Áp dụng rate limit/khóa
                                                  tạm thời

  AUTH-11                 Đăng nhập khi CAPTCHA   Phải hoàn thành xác
                          được yêu cầu            minh

  AUTH-12                 Quên mật khẩu với tài   Gửi hướng dẫn khôi phục
                          khoản hợp lệ            

  AUTH-13                 Sử dụng OTP hết hạn     Từ chối OTP

  AUTH-14                 Sử dụng lại OTP đã dùng Từ chối OTP

  AUTH-15                 Đặt mật khẩu mới hợp lệ Cập nhật password hash

  AUTH-16                 Đổi mật khẩu sai mật    Từ chối đổi mật khẩu
                          khẩu hiện tại           

  AUTH-17                 Đăng xuất               Thu hồi session/Refresh
                                                  Token hiện tại

  AUTH-18                 Dùng Refresh Token đã   Từ chối làm mới token
                          thu hồi                 

  AUTH-19                 Truy cập API sau khi    Từ chối truy cập
                          phiên hết hạn           

  AUTH-20                 Customer truy cập dữ    Backend từ chối nếu
                          liệu Customer khác      không có quyền

  AUTH-21                 Customer tự gửi yêu cầu Backend từ chối
                          đổi role                

  AUTH-22                 Đăng xuất tất cả thiết  Thu hồi các phiên theo
                          bị                      yêu cầu

  AUTH-23                 Gọi API không có xác    Từ chối nếu API yêu cầu
                          thực                    đăng nhập

  AUTH-24                 Gửi dữ liệu có dấu hiệu Dữ liệu được xử lý an
                          SQL Injection/XSS       toàn, không thực thi mã
                                                  độc
  -----------------------------------------------------------------------

## 12. Tiêu chí nghiệm thu

Module được xem là đáp ứng yêu cầu cơ bản khi:

1.  Customer có thể đăng ký với dữ liệu hợp lệ.
2.  Hệ thống từ chối dữ liệu đăng ký không hợp lệ hoặc định danh trùng.
3.  Customer có thể đăng nhập và đăng xuất đúng quy trình.
4.  Mật khẩu được hash an toàn trước khi lưu.
5.  Có chính sách mật khẩu tối thiểu và kiểm tra mật khẩu phổ biến.
6.  Có cơ chế giới hạn đăng nhập sai và rate limiting.
7.  Có quy trình quên và đặt lại mật khẩu an toàn.
8.  Session/Refresh Token có thời hạn và có thể thu hồi.
9.  Backend kiểm tra trạng thái tài khoản và quyền Customer trên API.
10. Không thể truy cập dữ liệu của Customer khác bằng cách thay ID.
11. Các sự kiện bảo mật quan trọng được ghi nhận mà không làm lộ bí mật.
12. Các test case quan trọng trong Mục 11 được thực hiện và có kết quả.

## 13. Tài liệu/tiêu chuẩn tham khảo

-   OWASP Authentication Cheat Sheet:
    https://cheatsheetseries.owasp.org/cheatsheets/Authentication_Cheat_Sheet.html
-   OWASP Password Storage Cheat Sheet:
    https://cheatsheetseries.owasp.org/cheatsheets/Password_Storage_Cheat_Sheet.html
-   OWASP Session Management Cheat Sheet:
    https://cheatsheetseries.owasp.org/cheatsheets/Session_Management_Cheat_Sheet.html
-   OWASP Forgot Password Cheat Sheet:
    https://cheatsheetseries.owasp.org/cheatsheets/Forgot_Password_Cheat_Sheet.html
-   NIST SP 800-63B: https://pages.nist.gov/800-63-4/sp800-63b.html

------------------------------------------------------------------------

**Ghi chú triển khai:** Đây là đặc tả đề xuất. Trước khi phát triển,
BA/đội dự án cần thống nhất định danh đăng nhập (email, số điện thoại
hay cả hai), phương thức xác minh, chính sách MFA, thời hạn token, chính
sách khóa tài khoản và quy định lưu trữ dữ liệu theo yêu cầu thực tế của
sản phẩm.
