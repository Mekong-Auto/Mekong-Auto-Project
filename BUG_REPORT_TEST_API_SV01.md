# Báo cáo Lỗi Kiểm thử (QA Bug Report) — Nhánh `test-api` (SV01)

| Thuộc tính | Chi tiết |
| :--- | :--- |
| **Dự án** | Mekong Auto 3S (Đề tài 16) |
| **Phân hệ / Tác giả** | SV01 — Identity Service, API Gateway & Auth Frontend (`Long Tứ`) |
| **Nhánh / Commit kiểm thử** | `origin/test-api` @ `8e5827f` (đối chiếu với `origin/develop` @ `77f8b21`) |
| **Người kiểm thử** | SV10 — QA Automation & DevOps |
| **Ngày kiểm thử** | 01/12/2026 |
| **Kết luận hiện tại** | **REQUEST CHANGES** — Cần sửa xong **7 lỗi chính** (4 High + 3 Medium) trước khi mở PR merge vào `develop` |

---

## 1. Tóm tắt hạng mục ĐÃ PASS (không làm hồi quy khi sửa)

- **BCrypt Seed Hash (`01_identity.sql` + migration 017):** `MekongAuto@2026` kiểm chứng bằng `BCrypt.checkpw` trả về `true`, đăng nhập thật thành công.
- **Tích hợp JWT RS256 chéo service:** Token từ `identity-service` (`:8081`) gọi sang `sales-service` (`:8082`) và qua `api-gateway` (`:8080/api/v1/sales/leads`) trả **`200 OK`** (501 leads).
- **Chặn đăng nhập chéo cổng:** `CUSTOMER` đăng nhập `/internal/login` -> **`403`**; `INTERNAL` đăng nhập `/customer/login` -> **`403`**.
- **CORS Preflight (`OPTIONS`):** `http://localhost:5173` và `http://localhost:5174` trả **`200 OK`** với `Access-Control-Allow-Credentials: true`.
- **Refresh Token Rotation & Reuse Detection:** Xoay token trả `200`, tái sử dụng refresh token cũ lập tức trả `401` và thu hồi toàn bộ phiên.
- **Kiểm thử tự động:**
  - Maven (`mvn -B -pl api-gateway,identity-service -am test`, JDK 21): **BUILD SUCCESS — 12/12 PASS** (`api-gateway`: 5/5, `identity-service`: 7/7).
  - Frontend (`npm ci --offline`, `npm run type-check`, `npm test`, `npm run build`): **type-check 11/11**, **Vitest 93/93**, **build 3/3 portal** PASS.
  - Docker Compose syntax (`default`, `--profile frontend`, `--profile pending`): **EXIT 0**.

---

## 2. Bảng tổng hợp 7 lỗi cần sửa

| Mã lỗi | Mức độ | Tóm tắt lỗi | File & Dòng | Xuất xứ commit (`git log`) | Trạng thái tái hiện |
| :--- | :---: | :--- | :--- | :--- | :--- |
| **BUG-AUTH-01** | **HIGH** | Popup trình duyệt `"Sign in http://localhost:5173"` bật mỗi lần chuyển tab | `frontend/apps/customer-portal/nginx.conf` (dòng 7–11) | `56fb1cb`, `bf7655f` (SV01) | Đã tái hiện sống trên Chrome & `curl` |
| **BUG-AUTH-02** | **HIGH** | API Gateway nuốt lỗi service phía sau và trả nhầm `401 Unauthorized` | `backend/api-gateway/.../JwtAuthGatewayFilter.java` (dòng 121–189) | `56fb1cb`, `d626c50`, `bf7655f` (SV01) | Đã tái hiện sống qua `curl` |
| **BUG-AUTH-03** | **HIGH** | Tài khoản khách bị Admin khóa (`is_active = false`) tự mở khóa lại qua OTP | `backend/identity-service/.../AuthService.java` (dòng 161–191) | `56fb1cb`, `d626c50`, `bf7655f` (SV01) | Đã tái hiện sống 100% |
| **BUG-AUTH-04** | **HIGH** | Endpoint public `/logout` ghi mọi JWT giả mạo vào Redis TTL ~72 năm không kiểm chữ ký | `backend/identity-service/.../JwtTokenService.java` (dòng 157–177) | `56fb1cb`, `d626c50` (SV01) | Đã tái hiện sống 100% |
| **BUG-AUTH-05** | **MEDIUM** | Bấm F5 trên Staff Portal bị đá về `/login` và mất URL trang đang làm việc | `frontend/apps/staff-portal/src/routes/staff-routes.tsx` (dòng 17–29) | `56fb1cb` (`RequireStaffAuth`) + `bf7655f` (`isInitializing`) (SV01) | Đã xác nhận code & hành vi |
| **BUG-AUTH-06** | **MEDIUM** | API Gateway fail-open khi Redis sập (cho qua JWT đã đăng xuất/thu hồi) | `backend/api-gateway/.../JwtAuthGatewayFilter.java` (dòng 153–161) | `bf7655f` (SV01) | Đã xác nhận code |
| **BUG-AUTH-07** | **MEDIUM** | Xung đột `React.StrictMode` / mở 2 tab song song với Refresh Token Reuse Detection | `frontend/packages/auth/src/session.tsx` (dòng 63–91) | `bf7655f` (`session.tsx`) + `d626c50` (SV01) | Đã xác nhận code |

---

## 3. Chi tiết từng lỗi & Hướng dẫn sửa

---

### BUG-AUTH-01 `[HIGH]` — Popup `"Sign in http://localhost:5173"` bật lên mỗi lần chuyển tab ở Customer Portal

- **File:** `frontend/apps/customer-portal/nginx.conf` (dòng 7–11)
- **Nguyên nhân gốc:**
  - `CustomerLayout.tsx` gọi `listMyVehicles()` (`GET /api/workshop/vehicles/mine`) ở mọi tab dưới `/customer/*`.
  - Sau khi gỡ Basic Auth hardcode trong `customer-portal/nginx.conf`, Nginx chuyển tiếp `/api/workshop/` thẳng sang `http://workshop-service:8084/api/v1/services/` mà không có thông tin xác thực.
  - Vì `workshop-service` vẫn đang bật `.httpBasic(Customizer.withDefaults())`, nó trả về `HTTP/1.1 401` kèm header `WWW-Authenticate: Basic realm="Realm"`.
  - Nginx giữ nguyên header `WWW-Authenticate` trả về trình duyệt -> Chrome bật hộp thoại đăng nhập HTTP Basic Auth mặc định mỗi lần chuyển tab dù người dùng đã đăng nhập xong bằng JWT.
- **Cách tái hiện:**
  1. Đăng nhập `kh.nguyenvanan` / `MekongAuto@2026` tại `http://localhost:5173/login`.
  2. Chuyển sang tab `Xe của tôi` hoặc `Tài khoản & Bảo mật` (`/customer/account`).
  3. Hoặc chạy: `curl.exe -s -D - -o NUL "http://localhost:5173/api/workshop/appointments"`
- **Kết quả thực tế:**
  - Trình duyệt bật popup `"Sign in — http://localhost:5173 — Username / Password"`.
  - Header thực tế trả về có `HTTP/1.1 401` và `WWW-Authenticate: Basic realm="Realm"`.
- **Kết quả mong đợi:**
  - Không bao giờ bật popup Basic Auth của trình duyệt khi đã đăng nhập.
- **Hướng sửa đề xuất (khắc phục ngay ở `test-api`):**
  Thêm `proxy_hide_header WWW-Authenticate;` vào block `location /api/workshop/` trong `frontend/apps/customer-portal/nginx.conf`:
  ```nginx
  location /api/workshop/ {
      proxy_pass http://workshop-service:8084/api/v1/services/;
      proxy_set_header Host $host;
      proxy_set_header X-Real-IP $remote_addr;
      proxy_hide_header WWW-Authenticate;
  }
  ```
  *(Về lâu dài, phối hợp SV04 Workshop + FE chuyển `workshopHttp` đi qua API Gateway `:8080/api/v1/services/` bằng `Authorization: Bearer <accessToken>`.)*

---

### BUG-AUTH-02 `[HIGH]` — API Gateway nuốt lỗi kết nối service phía sau và trả nhầm `401 Unauthorized`

- **File:** `backend/api-gateway/src/main/java/com/mekong/gateway/filter/JwtAuthGatewayFilter.java` (dòng 121–189)
- **Nguyên nhân gốc:**
  - Ở dòng 121–189, `.onErrorResume(ex -> errorResponse(exchange, HttpStatus.UNAUTHORIZED, "UNAUTHORIZED", "Không thể xác thực chữ ký token"))` đang gắn ở **cuối chuỗi `verifySignatureReactive(signedJWT).flatMap(...)`**, tức là **bọc luôn cả lệnh `return chain.filter(...)` ở dòng 186**.
  - Mọi ngoại lệ xảy ra khi Gateway chuyển tiếp request xuống downstream (`ConnectException`, timeout, lỗi kết nối từ `sales-service`, `parts-service`, `workshop-service`, `ai-service`) đều bị bắt nhầm và biến thành `HTTP 401` ("Không thể xác thực chữ ký token") thay vì `502/503/504`.
- **Cách tái hiện:**
  ```powershell
  $token = (Invoke-RestMethod -Method Post -Uri "http://localhost:8080/api/v1/auth/internal/login" -ContentType "application/json" -Body '{"identifier":"parts.wh","password":"MekongAuto@2026"}').data.accessToken
  # 1. Xác nhận token hợp lệ (200 OK)
  curl.exe -i -H "Authorization: Bearer $token" "http://localhost:8080/api/v1/auth/me"
  # 2. Tạm tắt parts-service và gọi lại qua Gateway bằng chính token đó
  docker stop mekong-parts-service
  curl.exe -i -H "Authorization: Bearer $token" "http://localhost:8080/api/v1/parts"
  docker start mekong-parts-service
  ```
- **Kết quả thực tế:**
  - Trả `HTTP/1.1 401 Unauthorized` với nội dung `{"status":401,"code":"UNAUTHORIZED","message":"Không thể xác thực chữ ký token","path":"/api/v1/parts"}`.
- **Kết quả mong đợi:**
  - Trả lỗi hạ tầng `502 Bad Gateway` / `503 Service Unavailable` / `504 Gateway Timeout` theo cơ chế mặc định của Spring Cloud Gateway, không trả nhầm `401`.
- **Hướng sửa đề xuất:**
  Tách xử lý lỗi của `verifySignatureReactive(signedJWT)` **trước khi gọi `chain.filter(...)`** (ví dụ chuyển ngoại lệ xác thực JWKS thành `Boolean.FALSE` hoặc dùng `Mono<Result>` riêng cho bước xác thực, không bao giờ gắn `.onErrorResume(401)` ra ngoài `chain.filter(...)`):
  ```java
  return verifySignatureReactive(signedJWT)
          .onErrorReturn(false)
          .flatMap(validSignature -> {
              if (!Boolean.TRUE.equals(validSignature)) {
                  return errorResponse(exchange, HttpStatus.UNAUTHORIZED, "UNAUTHORIZED", "Không thể xác thực chữ ký token");
              }
              // ... kiểm tra claims, Redis ...
              return chain.filter(exchange.mutate().request(mutated).build());
          });
  ```
  *(Bổ sung thêm 1 unit test trong `JwtAuthGatewayFilterTest`: mock `chain.filter(...)` trả `Mono.error(new ConnectException())` và khẳng định lỗi không bị nuốt thành `401`.)*

---

### BUG-AUTH-03 `[HIGH]` — Lỗ hổng bảo mật: Tài khoản khách bị Admin khóa (`is_active = false`) tự mở khóa qua OTP

- **File:** `backend/identity-service/src/main/java/com/mekong/identity/service/AuthService.java` (dòng 161–191: `verifyCustomerOtp` và `resendCustomerOtp`)
- **Nguyên nhân gốc:**
  - Trong `login()` (dòng 213–219), hệ thống phân biệt tài khoản chưa xác minh OTP với tài khoản bị khóa bằng key Redis `PENDING_VERIFY_PREFIX + user.getUserId()` (`auth:pending_verify:<userId>`).
  - Tuy nhiên, ở `resendCustomerOtp()` (dòng 183) và `verifyCustomerOtp()` (dòng 168–174) lại **không kiểm tra key `PENDING_VERIFY_PREFIX`**, chỉ kiểm tra `!user.isActive()`.
  - Do đó, bất kỳ tài khoản khách hàng nào đã bị Admin khóa (`is_active = false`) vẫn có thể gọi `resend-otp` để nhận mã OTP mới rồi gọi `verify-otp` để tự bật lại `is_active = true`.
- **Cách tái hiện:**
  1. Tạo và kích hoạt xong 1 tài khoản khách (key `auth:pending_verify:<userId>` đã bị xóa).
  2. Giả lập Admin khóa tài khoản trong DB: `UPDATE users SET is_active = false WHERE user_id = '<uid>';`.
  3. Gọi `POST /api/v1/auth/customer/login` -> trả `403 Tài khoản đã bị khóa hoặc ngừng kích hoạt`.
  4. Gọi `POST /api/v1/auth/customer/resend-otp` với email của tài khoản bị khóa -> vẫn nhận được OTP 6 số.
  5. Gọi `POST /api/v1/auth/customer/verify-otp` với OTP đó -> trả `200 OK` và đổi `is_active = true`.
  6. Gọi lại `POST /api/v1/auth/customer/login` -> đăng nhập thành công `200 OK`!
- **Kết quả thực tế:**
  - Đã tái hiện sống 100%: tài khoản bị khóa xin được OTP (`409550`), xác minh thành công và đăng nhập lại bình thường.
- **Kết quả mong đợi:**
  - Tài khoản bị Admin khóa (không có key `auth:pending_verify:<userId>` trong Redis) phải bị từ chối: `resendCustomerOtp` không cấp OTP, và `verifyCustomerOtp` trả `403`/`400` không kích hoạt lại tài khoản.
- **Hướng sửa đề xuất:**
  Kiểm tra bắt buộc `PENDING_VERIFY_PREFIX` ở cả 2 hàm trong `AuthService.java`:
  ```java
  // Trong verifyCustomerOtp():
  boolean pending = Boolean.TRUE.equals(redisTemplate.hasKey(PENDING_VERIFY_PREFIX + user.getUserId()));
  if (!pending) {
      throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Tài khoản không ở trạng thái chờ xác minh OTP");
  }

  // Trong resendCustomerOtp():
  if (found.isPresent()
          && "CUSTOMER".equals(found.get().getUserType())
          && !found.get().isActive()
          && Boolean.TRUE.equals(redisTemplate.hasKey(PENDING_VERIFY_PREFIX + found.get().getUserId()))) {
      String otp = otpService.issueOtp(found.get().getUserId(), OtpService.Purpose.REGISTER_VERIFY);
      if (devOtpEcho) {
          payload.put("devOtp", otp);
      }
  }
  ```

---

### BUG-AUTH-04 `[HIGH]` — Lỗ hổng bảo mật: Endpoint public `/logout` ghi mọi JWT giả mạo vào Redis với TTL ~72 năm mà không kiểm tra chữ ký

- **File:** `backend/identity-service/src/main/java/com/mekong/identity/service/JwtTokenService.java` (dòng 157–177: `blacklistAccessToken`)
- **Nguyên nhân gốc:**
  - Các endpoint `POST /api/v1/auth/customer/logout` và `POST /api/v1/auth/internal/logout` nằm trong `PUBLIC_PATHS` của API Gateway (ai cũng gọi được mà không cần đăng nhập).
  - Hàm `JwtTokenService.blacklistAccessToken(String token)` chỉ gọi `SignedJWT.parse(token)` rồi lấy thẳng `jti` và `exp` để ghi `auth:blacklist:<jti>` vào Redis với TTL = `exp - now`, **hoàn toàn không kiểm tra chữ ký RSA (`signedJWT.verify(...)`)**.
  - Kẻ tấn công không cần đăng nhập có thể tự bịa JWT với chữ ký giả và `exp` năm 2099, gửi hàng loạt vào `/logout` để bơm rác làm tràn bộ nhớ Redis (DoS), hoặc thu hồi nhắm mục tiêu nếu biết `jti` của nạn nhân.
- **Cách tái hiện:**
  ```powershell
  $h = [Convert]::ToBase64String([Text.Encoding]::UTF8.GetBytes('{"alg":"RS256"}')).TrimEnd('=').Replace('+','-').Replace('/','_')
  $p = [Convert]::ToBase64String([Text.Encoding]::UTF8.GetBytes('{"jti":"qa-fake-jwt-2099","exp":4070908800}')).TrimEnd('=').Replace('+','-').Replace('/','_')
  $forgedJwt = "$h.$p.chu_ky_gia_mao"
  curl.exe -i -X POST "http://localhost:8080/api/v1/auth/customer/logout" -H "Authorization: Bearer $forgedJwt" -H "Content-Type: application/json" -d "{}"
  docker exec mekong-redis redis-cli GET "auth:blacklist:qa-fake-jwt-2099"
  docker exec mekong-redis redis-cli TTL "auth:blacklist:qa-fake-jwt-2099"
  ```
- **Kết quả thực tế:**
  - Trả `HTTP/1.1 200 OK`.
  - Redis lưu thật key `auth:blacklist:qa-fake-jwt-2099` với giá trị `"1"` và **TTL = `2,274,776,413` giây (~72.1 năm)**.
- **Kết quả mong đợi:**
  - Token có chữ ký không hợp lệ phải bị bỏ qua, tuyệt đối không ghi vào Redis (`GET` trả `(nil)`, `TTL` trả `-2`).
- **Hướng sửa đề xuất:**
  Kiểm tra chữ ký RSA và chặn trần TTL tối đa bằng `accessTokenTtlSeconds` trong `JwtTokenService.blacklistAccessToken()`:
  ```java
  public void blacklistAccessToken(String token) {
      if (token == null || token.isBlank()) return;
      try {
          SignedJWT signedJWT = SignedJWT.parse(token);
          if (!signedJWT.verify(new RSASSAVerifier(rsaJwk.toRSAPublicKey()))) {
              return;
          }
          JWTClaimsSet claims = signedJWT.getJWTClaimsSet();
          String jti = claims.getJWTID();
          Date exp = claims.getExpirationTime();
          if (jti != null && exp != null) {
              long remainingMillis = Math.min(
                      exp.getTime() - System.currentTimeMillis(),
                      Duration.ofSeconds(accessTokenTtlSeconds).toMillis()
              );
              if (remainingMillis > 0) {
                  redisTemplate.opsForValue().set(
                          BLACKLIST_PREFIX + jti,
                          "1",
                          Duration.ofMillis(remainingMillis)
                  );
              }
          }
      } catch (ParseException | JOSEException ignored) {
          // Bỏ qua nếu token không hợp lệ khi logout
      }
  }
  ```

---

### BUG-AUTH-05 `[MEDIUM]` — Bấm F5 trên Staff Portal bị đá về `/login` và mất URL trang đang làm việc

- **File:** `frontend/apps/staff-portal/src/routes/staff-routes.tsx` (dòng 17–29)
- **Xuất xứ trên Git:** Hàm `RequireStaffAuth` được SV01 thêm mới ở commit `56fb1cb`; sau đó ở commit `bf7655f`, SV01 đổi `packages/auth/src/session.tsx` sang khôi phục phiên bất đồng bộ bằng `refreshWithCookie` + thêm cờ `isInitializing` và đã thêm `if (isInitializing) return null;` ở `staff-portal/src/pages/LoginPage.tsx`, nhưng quên thêm vào `RequireStaffAuth` trong `staff-routes.tsx`.
- **Nguyên nhân gốc:**
  - Khi người dùng bấm F5, ở lần render đầu tiên `isInitializing === true` và `isAuthenticated === false`.
  - `RequireStaffAuth` không kiểm tra `isInitializing` nên lập tức trả `<Navigate to="/login" replace />` trước khi `refreshWithCookie` chạy xong, làm mất URL trang con đang mở (sau đó `LoginPage` lại đẩy về `defaultRoute` của role).
- **Cách tái hiện:**
  1. Đăng nhập `parts.wh` / `MekongAuto@2026` tại `http://localhost:5174/login` -> vào `/staff/parts/inventory`.
  2. Chuyển sang trang con `/staff/parts/purchase-orders` (hoặc `/staff/parts/counter-sales`).
  3. Nhấn **F5**.
- **Kết quả thực tế:**
  - Trang chớp về `/login` rồi nhảy ngược về `/staff/parts/inventory`, mất trang `/staff/parts/purchase-orders`.
- **Kết quả mong đợi:**
  - Giữ nguyên URL `/staff/parts/purchase-orders` sau khi khôi phục phiên thành công.
- **Hướng sửa đề xuất:**
  ```tsx
  function RequireStaffAuth({ children }: { children: ReactNode }) {
    const { isAuthenticated, isInitializing, user } = useAuth();
    if (isInitializing) {
      return null; // hoặc spinner ngắn trong khi refreshWithCookie đang chạy
    }
    if (!isAuthenticated || !user) {
      return <Navigate to="/login" replace />;
    }
    if (user.roles.includes('CUSTOMER')) {
      return <Navigate to="/login" replace />;
    }
    if (user.mustChangePassword) {
      return <Navigate to="/change-password" replace />;
    }
    return <>{children}</>;
  }
  ```
  *(Tùy chọn thêm: trong `CustomerLayout.tsx` dòng 25 cũng nên kiểm tra `if (isInitializing) return null;` để tránh nháy màn hình `AuthGate` khi khách bấm F5.)*

---

### BUG-AUTH-06 `[MEDIUM]` — API Gateway fail-open khi Redis sập (cho qua token đã đăng xuất / thu hồi)

- **File:** `backend/api-gateway/src/main/java/com/mekong/gateway/filter/JwtAuthGatewayFilter.java` (dòng 153–161)
- **Nguyên nhân gốc:**
  - Cả 3 truy vấn kiểm tra thu hồi token (`blacklistedMono`, `sessionRevokedMono`, `userRevokedMono`) đều dùng `.onErrorReturn(false)`.
  - Khi Redis mất kết nối, Gateway coi như token không bị thu hồi và cho phép các JWT đã đăng xuất hoặc đã `logout-all` tiếp tục truy cập hệ thống (fail-open).
- **Cách tái hiện:**
  1. Đăng nhập lấy `$token`, gọi `POST /api/v1/auth/internal/logout` để đăng xuất `$token`.
  2. Gọi `GET /api/v1/auth/me` qua `:8080` bằng `$token` -> bị chặn `401` (đúng).
  3. Tạm dừng Redis: `docker stop mekong-redis`.
  4. Gọi lại `GET /api/v1/auth/me` qua `:8080` bằng chính `$token` đã đăng xuất đó -> Gateway bỏ qua blacklist và cho request đi qua!
  5. Bật lại Redis: `docker start mekong-redis`.
- **Kết quả mong đợi:**
  - Fail-closed: khi Redis gặp lỗi kết nối ở bước kiểm tra blacklist/session, Gateway trả `HTTP 503 Service Unavailable` với mã `AUTH_SESSION_STORE_UNAVAILABLE`.
- **Hướng sửa đề xuất:**
  Bỏ `.onErrorReturn(false)` trên 3 Redis Mono và bắt lỗi riêng cho `Mono.zip(blacklistedMono, sessionRevokedMono, userRevokedMono)` (trước khi gọi `chain.filter(...)`) để trả `503 AUTH_SESSION_STORE_UNAVAILABLE`.

---

### BUG-AUTH-07 `[MEDIUM]` — Xung đột `React.StrictMode` / mở 2 tab song song với Refresh Token Reuse Detection

- **File:** `frontend/packages/auth/src/session.tsx` (dòng 63–91) kết hợp `main.tsx` (cả 2 portal đều bọc `<React.StrictMode>`)
- **Nguyên nhân gốc:**
  - Trong chế độ `npm run dev`, `<React.StrictMode>` mount -> unmount -> mount `AuthProvider` 2 lần liên tiếp.
  - `useEffect` trong `session.tsx` gọi `refreshWithCookie(hint)` trực tiếp mà không có cơ chế gộp request đang chạy (in-flight dedup).
  - Request #1 xoay refresh cookie `R1 -> R2` và đưa `R1` vào `auth:refresh_used:`. Request #2 bắn song song vài mili-giây sau đó vẫn mang cookie `R1` -> backend kích hoạt **Reuse Detection** (`revokeAllSessions`) -> tự đăng xuất sạch toàn bộ phiên mỗi khi F5 ở `npm run dev` (và xảy ra tương tự trên production nếu người dùng mở 2 tab trình duyệt cùng lúc).
- **Hướng sửa đề xuất:**
  Dùng 1 biến `inFlightRefresh` ở mức module trong `frontend/packages/auth/src/session.tsx` để gộp các lần gọi `refreshWithCookie(hint)` đồng thời trong cùng tab:
  ```ts
  const inFlightRefresh = new Map<AuthPortalScope, Promise<AuthSession>>();

  function refreshOnce(portal: AuthPortalScope): Promise<AuthSession> {
    const existing = inFlightRefresh.get(portal);
    if (existing) return existing;
    const promise = refreshWithCookie(portal).finally(() => {
      inFlightRefresh.delete(portal);
    });
    inFlightRefresh.set(portal, promise);
    return promise;
  }
  ```

---

## 4. Điểm nhỏ (Low — tiện tay chỉnh) & Lưu ý đồng bộ với PR #76 Workshop

### Các điểm nhỏ không chặn merge
1. `backend/identity-service/Dockerfile` (dòng 35): `HEALTHCHECK` chỉ nên kiểm tra mã `200` (bỏ `|| [ "$code" = "401" ]` vì `/api/v1/auth/health` đã là public `200`).
2. `frontend/apps/customer-portal/src/pages/LoginPage.tsx`: dòng text gợi ý `MK: MekongAuto@2026` ở cuối form nên chỉ hiện khi `import.meta.env.DEV`.
3. `frontend/apps/staff-portal/src/pages/ChangePasswordPage.tsx` (dòng 230–242): nếu mở thẳng `/change-password` khi chưa đăng nhập (`!isInitializing && !session`), nên điều hướng về `/login` thay vì để bấm submit im lặng.
4. `backend/api-gateway/.../JwtAuthGatewayFilter.java` (dòng 263–270): escape ký tự `\` và `"` cho `path` trong `errorResponse()`.
5. *(Ghi chú rõ về phân công: dòng `demoCustomer.phone` trong `CustomerLayout.tsx` là code cũ của nhóm FE, SV01 không cần sửa.)*

### 2 điểm cần đồng bộ với `origin/develop` mới nhất (`c40b4cf` — PR #76 Workshop vừa merge)
1. **Đổi số file migration `017` -> `018`:** PR #76 Workshop vừa merge `Data Mekong-Auto/postgresql/migrations/017_workshop_staff_intake.sql` vào `develop`. Khi đồng bộ `develop`, SV01 nên đổi tên `017_identity_fix_seed_password_hash.sql` thành `018_identity_fix_seed_password_hash.sql` để tránh trùng số thứ tự.
2. **Thống nhất JWT `audience` với Workshop:** `workshop-service` hiện cấu hình `WORKSHOP_JWT_AUDIENCE=mekong-workshop`, trong khi `JwtTokenService.java` đang phát hành `aud: ["mekong-sales", "mekong-3s"]`. Nên thêm `"mekong-workshop"` vào danh sách `audience` (hoặc trao đổi với SV04 Workshop cùng dùng `"mekong-3s"`).

---

## 5. Checklist tự kiểm tra lại trước khi gửi QA re-test

- [ ] `mvn -B -pl api-gateway,identity-service -am test` -> **BUILD SUCCESS** (bổ sung unit test cho BUG-AUTH-02, BUG-AUTH-03, BUG-AUTH-04, BUG-AUTH-06).
- [ ] Trong `frontend/`: `npm run type-check`, `npm test`, `npm run build` -> **EXIT 0**.
- [ ] `docker compose -f devops/docker/docker-compose.yml --profile frontend up -d --build` -> 4 container `identity-service`, `api-gateway`, `customer-portal`, `staff-portal` đều `healthy`.
- [ ] Chuyển tab trên `http://localhost:5173/customer/account` không còn bật popup `"Sign in"`.
- [ ] Tắt `mekong-parts-service` rồi gọi `GET http://localhost:8080/api/v1/parts` với token hợp lệ -> không trả `401`.
- [ ] Tài khoản khách bị đặt `is_active = false` gọi `/customer/resend-otp` và `/customer/verify-otp` -> không thể tự kích hoạt lại.
- [ ] Gửi JWT chữ ký giả vào `POST /api/v1/auth/customer/logout` -> Redis không lưu key `auth:blacklist:...`.
- [ ] Đăng nhập `parts.wh` trên `5174`, vào `/staff/parts/purchase-orders` rồi nhấn **F5** -> giữ nguyên trang `/staff/parts/purchase-orders`.
