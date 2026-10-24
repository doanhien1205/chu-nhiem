# Đặc tả kỹ thuật tích hợp gửi tin Zalo cho phụ huynh (ứng dụng Node.js/TypeScript của GVCN THCS)

Ngày tra cứu: 24/10/2026. Toàn bộ khẳng định bên dưới kèm URL nguồn; mục nào chỉ có nguồn thứ cấp hoặc không kiểm chứng được ghi **CHƯA XÁC MINH**.

## 0. Ghi chú về nguồn và phương pháp

- `developers.zalo.me/docs/...` là SPA React (nội dung nạp bằng JS); mọi lần fetch headless (WebFetch, curl, r.jina.ai) chỉ trả về trang vỏ (title + `<div id="root">`). Không đọc được trực tiếp.
- Thay thế: **`https://docs.zaloplatforms.com`** ("Zalo Platform Document Hub", footer "© 2026 Zalo Platforms", "Build: 2026-10-23") là bản tĩnh của cùng bộ tài liệu, **trùng path** với developers.zalo.me (ví dụ `/docs/OA/phu-luc/ma-loi` ↔ `developers.zalo.me/docs/official-account/phu-luc/ma-loi`). Trang này do Zalo vận hành (thương hiệu Zalo Platforms, menu Mini App/ZBS/OA/Social/Bot), nhưng việc "cùng chủ sở hữu với developers.zalo.me" là suy luận từ thương hiệu — ghi nhận để người đọc tự đánh giá. Các trích dẫn "nguyên văn" bên dưới lấy từ HTML trang này (đã tải về và chuyển sang text).
- Tài liệu chính thức khác đọc được: PDF `ZBS_Template_Mesage_API_v1.pdf` trên CDN của Zalo (`stc-cms-developers.zdn.vn`), các trang `oa.zalo.me/home/...`, `zalo.solutions/...`, changelog và community của `developers.zalo.me` (community/changelog render được qua r.jina.ai), SDK PHP chính thức `zaloplatform/zalo-php-sdk`.
- Hành vi deep link `zalo.me/<sđt>` được **tự kiểm chứng bằng curl** với 3 User-Agent (xem mục 3).

---

## 1. Zalo Official Account (OA) API v3.0

### 1.1. Điều kiện tiên quyết (OA, App, gói dịch vụ)

| Điều kiện | Nội dung | Nguồn |
|---|---|---|
| Tài khoản | Cần **Zalo OA** + **Zalo App** (tạo tại developers.zalo.me) + App được OA cấp quyền (OAuth v4). "Để sử dụng hệ thống Zalo OA OpenAPI (Zalo OA, ZNS, Zalo Shop,...), ứng dụng của bạn cần được OA liên kết và cấp quyền bằng cách lấy mã Access Token (mã truy cập) từ OA đó." | https://docs.zaloplatforms.com/docs/OA/bat-dau/xac-thuc-va-uy-quyen-cho-ung-dung-new |
| Gói OA để liên kết App qua API | Bảng giá OA (áp dụng từ **01/06/2026**): liên kết ứng dụng bên thứ ba/nội bộ với OA qua API **yêu cầu gói "Tăng trưởng" hoặc "Toàn diện"**. Số app được ủy quyền: Cơ bản/Tiêu chuẩn = 1, Tăng trưởng = 3, Toàn diện = không giới hạn. Giá: Tiêu chuẩn 1.000.000đ/năm; Tăng trưởng 1.400.000đ/6 tháng hoặc 2.500.000đ/năm; Toàn diện 3.400.000đ/6 tháng hoặc 6.000.000đ/năm (đã gồm VAT). | https://zalo.solutions/oa/pricing |
| Rate limit theo gói OA | Tăng trưởng: 100 req/phút; Toàn diện: 2.000 req/phút (không tính API gửi ZBS Template Message). | https://zalo.solutions/oa/pricing ; https://docs.zaloplatforms.com/docs/OA/phu-luc/gioi-han-toc-do-api |
| Lỗi khi thiếu gói | `-224 | The OA needs to upgrade OA Tier Package to use this feature | Official Account chưa mua gói dịch vụ để sử dụng tính năng này` | https://docs.zaloplatforms.com/docs/OA/phu-luc/ma-loi |
| OA xác thực | `-221 | The OA needs to be verified to use this feature | Tài khoản Official Account chưa xác thực`. OA ngành Giáo dục: trường **công lập** xác thực theo Quyết định thành lập: "Tên OA = Tên cơ sở giáo dục và đào tạo theo Quyết định thành lập." | https://docs.zaloplatforms.com/docs/OA/phu-luc/ma-loi ; https://oa.zalo.me/home/documents/guides/giao-duc-dao-tao-_1490110107847577545 |
| Gói OA cũ (tham khảo lịch sử) | Trước 01/06/2026: Nâng cao ~99.000đ/tháng (2.000 tin tư vấn ngoài 48h), Premium ~399.000đ/tháng (9.000 tin). **CHƯA XÁC MINH** (nguồn thứ cấp miniai.vn, bài 11/05/2026). | https://miniai.vn/so-sanh-goi-zalo-oa-cu-va-moi/ |

Hệ quả cho dự án: một **giáo viên cá nhân không thể** dùng OA OpenAPI (cần OA đã xác thực của tổ chức + gói Tăng trưởng/Toàn diện + ZBS Account). OA/ZBS chỉ khả thi ở cấp **nhà trường**.

### 1.2. OAuth v4 cho OA (lấy / làm mới access_token)

Nguồn chính: https://docs.zaloplatforms.com/docs/OA/bat-dau/xac-thuc-va-uy-quyen-cho-ung-dung-new (↔ developers.zalo.me/docs/official-account/bat-dau/xac-thuc-va-uy-quyen-cho-ung-dung-new) và https://docs.zaloplatforms.com/docs/OA/phu-luc/cac-loai-ma-su-dung-trong-oauth

**Thời hạn (nguyên văn):**
- "Authorization Code chỉ được sử dụng 1 lần và có hiệu lực trong vòng 10 phút (kể từ lúc được cấp)."
- "Thời hạn hiệu lực của Access Token: 25 giờ (kể từ lúc được cấp mới)."
- "Thời hạn hiệu lực của Refresh Token: 3 tháng (kể từ lúc được cấp mới)."
- "Với mục đích năng cao tính bảo mật, bảo đảm an toàn thông tin, Access Token chỉ có hiệu lực trong 25 giờ kể từ khi được cấp, Ứng dụng cần gọi API sau đây để được cấp mới Access Token từ Refresh Token. Vòng lặp này có thể được thực hiện nhiều lần cho tới khi Ứng dụng bạn dừng gọi cấp mới Access Token từ Refresh Token."
- Refresh token chỉ dùng 1 lần; sau khi dùng, RT cũ vô hiệu, hệ thống trả RT mới; AT cũ hết hiệu lực ngay khi AT mới được tạo (tóm tắt từ trang trên).
- Zalo Support (community, 2024): "đối với mỗi cặp OAId - AppId thì Zalo chỉ cho phép tồn tại 1 cặp access token (AT) và refresh token (RT) duy nhất. Mỗi khi dùng RT để lấy AC thì Zalo luôn trả về 1 cặp mới và cặp cũ sẽ hết tác dụng." — https://developers.zalo.me/community/detail/058eed72d13738696126

**PKCE (nguyên văn):**
- "Dùng mã hóa code verifier bằng bộ ký tự ASCII, tiếp đến dùng giải thuật SHA-256 để tạo mã băm, sau cùng encode Base64 (without Padding) mã băm để tạo ra code challenge từ code verifier."
- "code_challenge = Base64.encode(SHA-256.hash(ASCII(code_verifier)))"
- "Yêu cầu sử dụng code verifier khác nhau cho từng request."
- "Code verifier là 1 chuỗi bất kỳ, format có đủ chữ hoa, chữ thường, số và dài 43 ký tự."
- "Hãy dùng biến state hoặc một param tự định nghĩa truyền vào redirect_uri ở bước 3 để xác định authorization code mà bạn nhận được ứng với code verifier nào."
- SDK PHP chính thức dùng **base64url** (thay `+/` bằng `-_`, bỏ `=`): `genCodeChallenge` = `base64url_encode(pack('H*', hash('sha256', $codeVerifier)))` — https://raw.githubusercontent.com/zaloplatform/zalo-php-sdk/master/src/Util/PKCEUtil.php . Khuyến nghị dùng base64url không padding (tương thích RFC 7636 S256).

**URL cấp quyền:** tài liệu chính thức mô tả "Bước 2: Thiết lập đường dẫn yêu cầu cấp quyền — Truy cập Zalo for Developers để thiết lập... callback URL và tham số code challenge... chọn các quyền cần được cấp", rồi "Bước 3: Sao chép đường dẫn yêu cầu cấp quyền và gửi đến admin của OA". Cấu trúc URL cụ thể lấy từ SDK PHP chính thức (`OAuth2Client::getAuthorizationUrlByOA`): `https://oauth.zaloapp.com/v4/oa/permission?app_id=...&redirect_uri=...&code_challenge=...&state=...` — https://raw.githubusercontent.com/zaloplatform/zalo-php-sdk/master/src/Authentication/OAuth2Client.php (BASE_AUTHORIZATION_URL = 'https://oauth.zaloapp.com'; params `app_id, redirect_uri, code_challenge, state`; path `/v4/oa/permission`).

Callback (nguyên văn): "callback URL của bạn sẽ nhận được 1 HTTP get request có kèm authorization code và OA ID" — `https://yourdomain.com/abc?code=<AUTHORIZATION_CODE>&oa_id=<OA_ID>`. Lưu ý: "Mỗi OA có giới hạn số lượng App được ủy quyền nhất định."

Nhóm quyền có thể yêu cầu (nguyên văn): "Quyền gửi tin và thông báo qua OA / Quyền quản lý tin nhắn người dùng / Quyền quản lý thông tin OA / Quyền quản lý ads / Quyền quản lý bài viết / Quyền quản lý cửa hàng, đơn hàng / Quyền sử dụng chức năng gọi thoại / Quyền nhận sự kiện quản lý tin nhắn / Quyền nhận sự kiện quản lý người dùng". Chi tiết nhóm quyền ↔ API: https://docs.zaloplatforms.com/docs/OA/bat-dau/gioi-thieu-official-account-api-va-cac-nhom-quyen

**Đổi code lấy token** (nguyên văn từ trang):
```
POST https://oauth.zaloapp.com/v4/oa/access_token
Content-Type: application/x-www-form-urlencoded
secret_key: <your_secret_key>

code=<AUTHORIZATION_CODE>&app_id=<APP_ID>&grant_type=authorization_code&code_verifier=<CODE_VERIFIER>
```
`code_verifier`: "yes nếu ở bước 2 có thiết lập code challenge".

**Làm mới:**
```
POST https://oauth.zaloapp.com/v4/oa/access_token
Content-Type: application/x-www-form-urlencoded
secret_key: <your_secret_key>

refresh_token=<REFRESH_TOKEN>&app_id=<APP_ID>&grant_type=refresh_token
```
Response (cả 2 luồng):
```json
{ "access_token": "...", "refresh_token": "...", "expires_in": "90000" }
```
(`expires_in` là string, giây; 90000 s = 25 giờ.)

Node.js (TypeScript) tham khảo:
```ts
import crypto from "node:crypto";
const b64url = (b: Buffer) => b.toString("base64").replace(/\+/g,"-").replace(/\//g,"_").replace(/=+$/,"");
export const codeVerifier = () => b64url(crypto.randomBytes(32));           // 43 ký tự
export const codeChallenge = (v: string) => b64url(crypto.createHash("sha256").update(v,"ascii").digest());

export function permissionUrl(appId: string, redirectUri: string, challenge: string, state: string) {
  const q = new URLSearchParams({ app_id: appId, redirect_uri: redirectUri, code_challenge: challenge, state });
  return `https://oauth.zaloapp.com/v4/oa/permission?${q}`;
}
export async function exchange(appId: string, secret: string, body: Record<string,string>) {
  const r = await fetch("https://oauth.zaloapp.com/v4/oa/access_token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded", secret_key: secret },
    body: new URLSearchParams({ app_id: appId, ...body }),
  });
  return r.json() as Promise<{access_token?:string; refresh_token?:string; expires_in?:string; error?:number; message?:string}>;
}
// exchange(appId, secret, { code, grant_type:"authorization_code", code_verifier })
// exchange(appId, secret, { refresh_token, grant_type:"refresh_token" })
```
Lỗi token: `-216 | Access token is invalid`, `-220 | access_token is expired or removed` (bảng mã lỗi OA, mục 1.10). Cách 2 không cần code: lấy token thủ công bằng **Zalo API Explorer** (chỉ Admin OA/Admin app) — https://developers.zalo.me/tools/explorer.

### 1.3. Tin Tư vấn (Customer Service message)

Nguồn: https://docs.zaloplatforms.com/docs/OA/tin-nhan/tin-tu-van/gui-tin-tu-van-dang-van-ban ; điều kiện: https://docs.zaloplatforms.com/docs/OA/tin-nhan/tin-tu-van/dieu-kien-gui-tin-tu-van ; tổng quan: https://docs.zaloplatforms.com/docs/OA/tin-nhan/tong-quan

```
POST https://openapi.zalo.me/v3.0/oa/message/cs
Content-Type: application/json
access_token: <OA_ACCESS_TOKEN>

{ "recipient": { "user_id": "<user_id>" }, "message": { "text": "<nội dung>" } }
```
- `message.text`: "Giới hạn tối đa là 2.000 ký tự".
- `recipient.user_id`: lấy từ API chi tiết/danh sách người dùng hoặc webhook.

**Điều kiện (nguyên văn, trang "Điều kiện gửi tin Tư vấn"):**
"App: đã bật quyền gửi tin và thông báo qua OA / User (người nhận tin): có tương tác với OA trong vòng 7 ngày. / Thời gian gửi tin: 24/24 / Notification: In-app: 24/24, Out-app: 24/24 / Hiển thị tin trên thiết bị của User: Mobile: Có, PC / Web: Có"

**Tổng quan (nguyên văn):** "Người dùng có phát sinh tương tác với OA trong vòng 7 ngày và đang không chặn OA... Khi người dùng thực hiện một trong các tương tác: Gửi tin nhắn đến OA, Gửi tin nhắn trong nhóm chat GMF, Gọi thoại đến OA, Đồng ý nhận cuộc gọi từ OA, Bình luận (comment) bài viết của OA, Tương tác với OA Chatbot, Nhấn Menu, CTA query hoặc Widget của OA, OA có thể gửi tin Tư vấn đến người dùng. Khi người dùng thực hiện một trong các tương tác: Quan tâm OA, Nhấn nút Nhắn tin trên trang Thông tin OA, OA có thể gửi lời chào ngay sau khi người dùng thực hiện hành động."

**Chi phí (nguyên văn):** "Trong vòng 48 giờ kể từ tương tác cuối của người dùng, tin Tư vấn hoàn toàn miễn phí. Sau 48 giờ kể từ tương tác cuối của người dùng, giá tin Tư vấn được tính theo bảng giá". Trang API: "Từ ngày 1/1/2026, đối tác có thể gửi tin Tư vấn miễn phí không giới hạn trong khung 48h"; "Từ ngày 1/1/2026: luôn trả về giá trị remain = 8"; "Sau ngày 1/3/2026: sẽ dừng trả về thuộc tính này".
- Giá ngoài 48h: **55đ/tin** sau khi hết hạn mức gói; hạn mức "tin tư vấn ngoài khung 48h có sẵn/tháng": Tăng trưởng 500, Toàn diện 2.000, Cơ bản/Tiêu chuẩn 0 — https://zalo.solutions/oa/pricing . Chính sách 2023–2024 (oa.zalo.me, đăng 15/01/2024): 8 tin đầu miễn phí trong 48h, sau đó 55đ/tin — https://oa.zalo.me/home/resources/news/thong-bao-chinh-sach-gui-tin-va-quy-dinh-phi-gui-tin_1433049880779375099
- Thời hạn tương tác khác nhau theo công cụ (oa.zalo.me, hiệu lực 01/01/2026): "365 ngày từ tương tác cuối với OA Manager; 7 ngày với OA OpenAPI" (tóm tắt) — https://oa.zalo.me/home/documents/guides/tong-quan-cac-loai-tin-nhan-tren-zalo-official-account-_3651713298729094511

**Response (nguyên văn, trường hợp trong khung 48h):**
```json
{ "data": { "quota": { "quota_type": "reply", "remain": "8", "total": "8" },
            "message_id": "63ecf43f0df7dba892e6", "user_id": "2512523625412515", "sent_time": "1626926349402" },
  "error": 0, "message": "Success" }
```
`quota_type` ∈ `reply` (trong 48h), `welcome_msg` (lời chào khi chưa có tương tác), `sub_quota` (gói OA, có `expired_date`), `purchase_quota`, `reward_quota` (có `owner_type` = OA|App, `owner_id`); tin tính phí: `data` chỉ có `message_id, user_id, sent_time`.

Lỗi hay gặp: `-213 User has not followed OA`, `-230 User has not interacted with the OA in the past 7 days`, `-232 User has not interacted with the OA, or the last interaction has expired`, `-244 User has restricted this message type from your OA`, `-227 User is banned or has been inactive for more than 45 days` (mục 1.10).

Kết luận cho bài toán báo điểm: tin Tư vấn chỉ gửi được khi phụ huynh **đã nhắn/tương tác với OA trong 7 ngày** (miễn phí 48h) → phù hợp trả lời hội thoại, không phù hợp gửi chủ động hàng loạt.

### 1.4. Tin Giao dịch (Transaction) → chuyển sang ZBS Template qua UID

Nguồn: https://docs.zaloplatforms.com/docs/OA/tin-nhan/tin-giao-dich/gui-tin-giao-dich ; điều kiện: https://docs.zaloplatforms.com/docs/OA/tin-nhan/tin-giao-dich/dieu-kien-gui-tin-giao-dich

- Endpoint cũ: `POST https://openapi.zalo.me/v3.0/oa/message/transaction`, body `recipient.user_id` + `message.attachment{type:"template", payload{template_type, language:"VI"|"EN", elements[], buttons[] (≤4)}}`. `template_type` ∈ transaction_billing, transaction_order, transaction_reward, transaction_contract, transaction_booking, transaction_membership, transaction_event, transaction_transaction, transaction_account, transaction_internal, transaction_partnership, **transaction_education (chỉ ngành giáo dục)**, transaction_rating. Ràng buộc: header ≤100 ký tự; text ≤2 khối, mỗi khối ≤250; table key ≤35, value ≤100, phải có khóa bắt đầu "Mã"/chứa "Code" hoặc "Tên khách hàng"/"Customer Name"; `style` chỉ cho khóa "Trạng thái"/"Status" (green/blue/yellow/red/grey); banner JPG/PNG ≤1MB tỉ lệ 1:5–1:1.
- Điều kiện (nguyên văn): "App: đã bật quyền gửi tin và thông báo qua OA / User (người nhận tin): có tương tác với OA trong vòng 1 năm. / Thời gian gửi tin: 24/24 / Notification: In-app: 24/24, Out-app: 6h00 -> 21h59 / Mobile: Có, PC / Web: Coming soon".
- Giá cũ: 165đ/tin (oa.zalo.me 2024, nguồn mục 1.3).
- **Ngừng cung cấp:** trang API ghi (nguyên văn) "Dịch vụ Tin UID Giao dịch (165 vnd) và UID Truyền thông cá nhân sẽ được dừng cung cấp từ 01/03/2026." Changelog 09/12/2025: "Sau ngày 01/03/2026, Tin UID Giao dịch và UID Truyền thông với định dạng mẫu tin hiện tại sẽ dừng hỗ trợ dịch vụ. Sau đó, Tin UID Giao Dịch và UID Truyền thông sẽ chỉ hỗ trợ gửi mẫu tin ZBS Template được kiểm duyệt." — https://developers.zalo.me/changelog/thong-bao-ra-mat-zbs-template-message-va-lo-trinh-chuyen-doi-7814
- **Thay thế: API gửi ZBS Template qua UID** (release 01/01/2026) — xem mục 2.9.

### 1.5. Tin Truyền thông (promotion) — hạn chế

Nguồn: https://docs.zaloplatforms.com/docs/OA/tin-nhan/tin-truyen-thong/dieu-kien-gui-tin-truyen-thong
- Người nhận phải "ĐANG quan tâm OA"; "Số lượng tin Truyền thông 01 người dùng có thể nhận từ 01 OA trong 01 ngày là 01 tin"; hạn mức tháng theo gói Broadcast; khung giờ "Từ 6h00 -> 21h59"; giới hạn request/ngày cho tin cá nhân: 500 với OA ≤10.000 follower, ngược lại 5% số follower, reset 00:00.
- Bảng giá 2026: "Số lượt khách hàng nhận tin truyền thông miễn phí/tháng" = 4 (Tăng trưởng, Toàn diện) — https://zalo.solutions/oa/pricing . Chính sách 02/2024: "Khách hàng (Follower) tiếp nhận tối đa 04 tin Truyền thông/ tháng" — oa.zalo.me (mục 1.3).
- Lỗi: `-218 Out of quota receive`, `-234 This message cannot be sent at night (10:00PM - 7:00AM)`, `-235 This API does not support this type of OA` (Zalo Support 2023: OA khối "Tiện ích công" chưa được dùng tin promotion — https://developers.zalo.me/community/detail/6ee5851cb95950070948).
- Định dạng UID Truyền thông cũ cũng dừng từ 01/03/2026 (mục 1.4). Không phù hợp để báo điểm (nội dung cá nhân hóa, nhạy cảm).

### 1.6. Người dùng: danh sách, chi tiết, số điện thoại, ánh xạ phụ huynh ↔ user_id

**Danh sách** — https://docs.zaloplatforms.com/docs/OA/quan-ly/quan-ly-thong-tin-nguoi-dung/truy-xuat-danh-sach-nguoi-dung
```
GET https://openapi.zalo.me/v3.0/oa/user/getlist?data={"offset":0,"count":50,"last_interaction_period":"L7D","is_follower":true}
access_token: <token>
```
Quyền: "Ứng dụng cần được cấp quyền quản lý thông tin người dùng". `count` tối đa 50; `offset` tối đa 9951 (≈10.000 user); `last_interaction_period` ∈ `TODAY | YESTERDAY | L7D | L30D | YYYY_MM_DD:YYYY_MM_DD`; `tag_name` tùy chọn. Response:
```json
{ "data": { "total": 6, "count": 15, "offset": 0, "users": [ { "user_id": "4572947693969771653" } ] }, "error": 0, "message": "Success" }
```
Chỉ trả `user_id` → phải gọi chi tiết từng user. Lỗi community (06/2024): `-212 App has not registed this api`, `-201 offset or count is invalid!` — https://developers.zalo.me/community/detail/1383317e0d3be465bd2a

**Chi tiết** — https://docs.zaloplatforms.com/docs/OA/quan-ly/quan-ly-thong-tin-nguoi-dung/truy-xuat-chi-tiet-nguoi-dung
```
GET https://openapi.zalo.me/v3.0/oa/user/detail?data={"user_id":"<user_id>"}
access_token: <token>
```
Response mẫu (nguyên văn trang):
```json
{ "data": {
    "user_id": "4572947693969771653", "user_id_by_app": "4604138790644222978",
    "user_external_id": "Id của người dùng trong hệ thống của Doanh nghiệp",
    "display_name": "Tên hiển thị của người dùng", "user_alias": "Tên alias của người dùng",
    "is_sensitive": false, "user_last_interaction_date": "06/07/2023", "user_is_follower": false,
    "avatar": "https://s120-ava-talk.zadn.vn/...jpg", "avatars": { "120": "...", "240": "..." },
    "dynamic_param": "value",
    "tags_and_notes_info": { "notes": [ "" ], "tag_names": [] },
    "shared_info": { "address": "123 Trần Hưng Đạo", "city": "Hồ Chí Minh", "district": "Quận 1", "phone": "84385953xxx", "name": "Tên người dùng" }
  }, "error": 0, "message": "Success" }
```
- **Số điện thoại chỉ có trong `shared_info` khi người dùng đã chủ động chia sẻ với OA** (qua biểu mẫu "Yêu cầu thông tin người dùng"); nếu chưa chia sẻ, trả rỗng. `is_sensitive = true` nếu tài khoản dưới 18 tuổi. Lưu ý trang có chỗ ghi `phone` là số (84868602410) chỗ là string → parse cả hai.
- `user_id` là **UID theo từng OA** ("User ID (UID) trong Zalo Official Account là ID của một người dùng xác định đối với một tài khoản OA" — trang Tổng quan), không dùng chéo OA.
- Zalo Support (2021): API không hỗ trợ lấy SĐT người dùng; không có cách tra `user_id` từ SĐT với người chưa quan tâm — https://developers.zalo.me/community/detail/8bcea1289d6d74332d7c (**CHƯA XÁC MINH** cho v3.0 hiện tại; không thấy API tra user_id theo SĐT trong sitemap docs).

**Yêu cầu thông tin người dùng (`request_user_info`)** — https://docs.zaloplatforms.com/docs/OA/tin-nhan/tin-tu-van/gui-tin-tu-van-theo-mau-yeu-cau-thong-tin-nguoi-dung
```json
POST https://openapi.zalo.me/v3.0/oa/message/cs
{ "recipient": { "user_id": "2468458835296117922" },
  "message": { "attachment": { "type": "template", "payload": { "template_type": "request_user_info",
    "elements": [ { "title": "OA Chatbot (Testing)", "subtitle": "Đang yêu cầu thông tin từ bạn", "image_url": "https://developers.zalo.me/web/static/zalo.png" } ] } } } }
```
`title` ≤100, `subtitle` ≤500, `image_url` bắt buộc, tối đa 1 element. Là tin Tư vấn → cùng điều kiện 7 ngày/48h. Kết quả về qua webhook `user_submit_info` (mục 1.7).

**Chiến lược ánh xạ phụ huynh (SĐT trong sổ GVCN) ↔ `user_id`:**
1. Phụ huynh quét QR/nhấn "Quan tâm" OA trường → webhook `follow` (có `follower.id`), OA gửi lời chào (`welcome_msg`) kèm `request_user_info` → webhook `user_submit_info.info.phone` (định dạng `84912345678`) → chuẩn hóa và khớp với SĐT phụ huynh trong DB → lưu `user_id`.
2. Hoặc phụ huynh nhắn `#<mã học sinh>` → webhook `user_send_text` (`sender.id`, `message.text`) → khớp mã. Lưu ý tuỳ chọn "Lọc cú pháp: nếu bật, webhook chỉ nhận các tin nhắn text bắt đầu bằng '#'" (trang Webhook tổng quan).
3. Đồng bộ định kỳ: `user/getlist` (is_follower) → `user/detail` → `shared_info.phone`.
4. Không cần ánh xạ nếu dùng ZBS Template **qua SĐT** (mục 2) — nhưng trả phí và phải dùng mẫu đã duyệt.
5. Có thể ghi `user_external_id` (mã học sinh/phụ huynh) lên Zalo qua API cập nhật người dùng: https://docs.zaloplatforms.com/docs/OA/quan-ly/quan-ly-thong-tin-nguoi-dung/cap-nhat-chi-tiet-nguoi-dung (chưa đọc chi tiết tham số — **CHƯA XÁC MINH**).

### 1.7. Webhook

Tổng quan — https://docs.zaloplatforms.com/docs/OA/webhook/tong-quan (nguyên văn/tóm tắt):
- "Zalo sẽ gửi các request http (method POST) đến webhook url của ứng dụng khi có tương tác từ người dùng"; webhook URL phải **HTTPS**; nên dùng domain thay vì host:port; OA phải cấp token cho app để nhận sự kiện.
- Phản hồi **HTTP 200 trong tối đa 2 giây**; nếu không mở được kết nối, Zalo gửi lại sau **30 giây, 5 phút, 15 phút, 30 phút, 1 giờ**, header `num_retry` cho biết số lần gửi lại; nếu vẫn lỗi, webhook bị vô hiệu hóa và app bị hủy đăng ký sự kiện → phải xin quyền lại.
- Xác thực domain (DNS TXT / file HTML / meta tag; tối đa 20 domain + 20 URL/app; "Zalo Platform không kiểm tra xác thực domain với các dịch vụ localtunnel.me, ngrok.io, localhost.run, serveo.net.") — https://docs.zaloplatforms.com/docs/OA/phu-luc/huong-dan-xac-thuc-domain

**Chữ ký** (ghi trên từng trang sự kiện): header `X-ZEvent-Signature`: "mac = sha256(appId + data + timeStamp + OAsecretKey), với data là chuỗi json trả về". Zalo Support xác nhận dùng **appId** (không phải oa_id) — https://developers.zalo.me/community/detail/f62243c57f8096decf91 . `OAsecretKey` là **OA secret key** (trang cài đặt webhook), không phải App secret (nguồn thứ cấp đồng thuận; hainh.me, GitHub). Dùng **raw body bytes** đúng như nhận được, so sánh constant-time:
```ts
import crypto from "node:crypto";
export function verifyZaloEvent(rawBody: string, header: string, appId: string, oaSecret: string) {
  const ts = JSON.parse(rawBody).timestamp;
  const mac = crypto.createHash("sha256").update(appId + rawBody + ts + oaSecret).digest("hex");
  return header?.length === mac.length && crypto.timingSafeEqual(Buffer.from(mac), Buffer.from(header));
}
```
Lưu ý: payload chứa ID lớn dạng string; parse với `JSON.parse` giữ nguyên string (không dùng số).

**Sự kiện & payload (nguyên văn tài liệu):**

`user_send_text` — https://docs.zaloplatforms.com/docs/OA/webhook/tin-nhan/su-kien-nguoi-dung-gui-tin-nhan
```json
{ "app_id": "360846524940903967", "sender": { "id": "246845883529197922" }, "user_id_by_app": "552177279717587730",
  "recipient": { "id": "388613280878808645" }, "event_name": "user_send_text",
  "message": { "text": "message", "msg_id": "96d3cdf3af150460909" }, "timestamp": "154390853474" }
```
(các biến thể: user_send_image/gif/link/audio/video/sticker/location/business_card/file; có `attachments[]`, `quote_msg_id` nếu trả lời.)

`follow` / `unfollow` — https://docs.zaloplatforms.com/docs/OA/webhook/quan-ly/su-kien-nguoi-dung-quan-tam-hay-bo-quan-tam-oa
```json
{ "oa_id": "388613280879808645", "follower": { "id": "24684588352919792" }, "user_id_by_app": "552172779717587730",
  "event_name": "follow", "source": "oa_profile", "app_id": "36084652489903967", "timestamp": "154397978274" }
```
`source` ∈ `oa_profile | message_invite | social_plugin`.

`user_submit_info` — https://docs.zaloplatforms.com/docs/OA/webhook/quan-ly/su-kien-nguoi-dung-dong-y-chia-se-thong-tin
"Khi người dùng đồng ý lời mời cập nhật thông tin, nhập đầy đủ và gửi, hệ thống Zalo sẽ gửi đến webhook URL đã đăng ký của ứng dụng"
```json
{ "sender": { "id": "246845883529697922" }, "recipient": { "id": "388613280879880645" }, "event_name": "user_submit_info",
  "app_id": "3608465248940903967", "timestamp": "1540368141908",
  "info": { "name": "Name Example", "phone": "84912345678", "user_dob": "30/10/1999", "gender": "Nam",
            "full_address": { "user_city": "Thành phố Hồ Chí Minh", "user_ward": "Phường Tân Thuận", "user_address": "Đường số 13, KCX Tân Thuận Đông" } } }
```
Bảng mô tả của trang lại liệt kê `info.address, info.phone, info.city, info.district, info.name, info.ward` (khác ví dụ) → code phải chấp nhận cả hai dạng.

`user_received_message` (OA) — https://docs.zaloplatforms.com/docs/OA/webhook/tin-nhan/su-kien-nguoi-dung-nhan-tin-nhan-tu-official-account
```json
{ "app_id": "360846524840903967", "sender": { "id": "388613280879808645" }, "recipient": { "id": "246845883529697922" },
  "event_name": "user_received_message", "message": { "msg_id": "43b59c025aebfb5e6fa" }, "timestamp": "1540363714911" }
```
Chỉ gửi khi người dùng nhận trên Zalo Mobile. Sự kiện "đã xem": `user_seen_message` (trang riêng, chưa đọc).

`user_withdraw` (quyền chủ thể dữ liệu: rút đồng ý/xóa/hạn chế/phản đối xử lý) — https://docs.zaloplatforms.com/docs/OA/webhook/quan-ly/su-kien-nguoi-dung-zalo-thuc-hien-quyen-chu-the-du-lieu — fields `app_id, oa_id, user_id_by_app, user_id, event_name:"user_withdraw", timestamp`; Zalo thông báo "để tiến hành xóa dữ liệu tương ứng của chủ thể dữ liệu". Cần xử lý trong app (xóa/ẩn ánh xạ user_id ↔ phụ huynh).

### 1.8. Kiểm tra hạn mức gửi tin cho 1 user

https://docs.zaloplatforms.com/docs/OA/tin-nhan/quan-ly-tin-nhan/kiem-tra-han-muc-gui-tin-nhan
```
POST https://openapi.zalo.me/v3.0/oa/quota/message
access_token: <token>   Content-Type: application/json
{ "user_id": "3665924733554159312" }
```
```json
{ "data": { "last_interaction": "1690184100000", "cs_reply": { "remain": 8, "total": 8 },
            "promotion": { "daily_remain": 0, "daily_total": 1, "monthly_remain": 4, "monthly_total": 6 } }, "error": 0, "message": "Success" }
```
Từ 01/01/2026 `cs_reply.remain` luôn = 8; sau 01/03/2026 dừng trả `cs_reply`. Dùng `last_interaction` để quyết định gửi CS hay chuyển sang ZBS.

### 1.9. Giới hạn tốc độ

https://docs.zaloplatforms.com/docs/OA/phu-luc/gioi-han-toc-do-api (nguyên văn): "Mọi lệnh gọi API từ ứng dụng khi đã vượt quá giới hạn tốc độ đều không được thực thi và sẽ trả về error code = -32. Các giới hạn này sẽ được tính dựa theo phút." "Official Account API: 4.000 requests/phút" (cấp ứng dụng); cấp OA theo gói (100 / 2.000 req/phút — zalo.solutions/oa/pricing); "Giới hạn tốc độ gọi tính trên Official Account không bao gồm API gửi tin ZBS Template Message." Header: `X-RateLimit-Limit`, `X-RateLimit-Remain`.

### 1.10. Mã lỗi OA API (bảng chính thức, trích nguyên văn cột "Thông báo")

Nguồn: https://docs.zaloplatforms.com/docs/OA/phu-luc/ma-loi (↔ developers.zalo.me/docs/official-account/phu-luc/ma-loi)

| Mã | Thông báo | Mô tả |
|---|---|---|
| 0 | Success | Request thành công |
| -32 | Your application reached limit call api / Your OA reached limit call api | Vượt quá giới hạn tốc độ request/phút |
| -100 | attachment_id was expired | attachment_id đã hết hạn |
| -200 | Send message failed | Gửi tin nhắn thất bại |
| -201 | `<data_field>` is invalid! | Tham số không hợp lệ |
| -204 | Offical Account is disable | Official Account đã bị xóa |
| -205 | Offical Account is not exist | OA không tồn tại |
| -209 | Not supported this api | ứng dụng chưa được kích hoạt |
| -210 | Parameter exceeds allowable limit | Tham số vượt quá giới hạn |
| -211 | Out of quota | Vượt quá quota của tính năng |
| -212 | App has not registed this api | chưa đăng ký API (Quản lý ứng dụng > Đăng ký sử dụng API) |
| -213 | User has not followed OA | Người dùng chưa quan tâm OA |
| -214 | Article is being processed | |
| -216 | Access token is invalid | Access token không hợp lệ |
| -217 | User has blocked invitation from OA | |
| -218 | Out of quota receive | Đã quá giới hạn gửi đến người dùng này |
| -219 | App is removed or disabled | |
| -220 | access_token is expired or removed | |
| -221 | The OA needs to be verified to use this feature | OA chưa xác thực |
| -223 | Official Account has not authorized this API / Your OA has reach the limit quota create article | |
| -224 | The OA needs to upgrade OA Tier Package to use this feature | OA chưa mua gói dịch vụ |
| -227 | User is banned or has been inactive for more than 45 days | |
| -230 | User has not interacted with the OA in the past 7 days | |
| -232 | User has not interacted with the OA, or the last interaction has expired | |
| -233 | message type is invalid or not support | |
| -234 | This message cannot be sent at night (10:00PM - 7:00AM) | |
| -235 | This API does not support this type of OA | |
| -237 | The group is disabled | Nhóm GMF hết hạn |
| -238 / -241 | asset_id is already used ... | |
| -240 | MessageV2 API has been shut down, please switch to MessageV3. See instructions here https://go.zalo.me/api-v3 | |
| -242 | Invalid appsecret_proof provided in the API argument | |
| -244 | User has restricted this message type from your OA | |
| -248 | Violates our platform standards. Learn more: https://go.zalo.me/oa-policy | |
| -249 | Template does not support send via UID | Template tạo trước 10/12/2025, OTP, Response, Journey không gửi UID |
| -320 | Your app needs to connect with Zalo Cloud Account to use paid features | |
| -321 | Zalo Cloud Account associated with this app is out of money or unable to be charged | |
| -403 | OA is not in group | |
| -1340 / -1341 | Cannot find this form / Official Account has no access to this form | |

Cảnh báo: bảng của doc.caresoft.vn (−201 = Invalid access token, −216 = "chưa mở tính năng OA notification"…) **mâu thuẫn** với bảng chính thức; không dùng để map lỗi. Luôn log cả `error` lẫn `message`.

---

## 2. ZNS → ZBS Template Message qua số điện thoại

### 2.1. Thay đổi tên/khái niệm (quan trọng cho tài liệu dự án)

Changelog chính thức 09/12/2025 (nguyên văn): "Từ ngày 01/01/2026, Zalo Business Solutions ra mắt **ZBS Template Message**– giải pháp tin nhắn cho Doanh nghiệp, trên cơ sở hợp nhất các loại tin UID Giao dịch, UID Truyền thông và Tin ZNS." Phân loại: "Tin Giao dịch: ZNS Template Tag 1 (Transaction), Tag 2 (Customer care), Tin UID Giao dịch; Tin Hậu mãi: ZNS Template Tag 3 (Promotion), Tin UID Truyền thông". "Tất cả ZBS Template Message cần được kiểm duyệt bởi Zalo Business Solutions trước khi gửi (không phân biệt hình thức gửi)." "Khách hàng đang sử dụng dịch vụ gửi tin qua SDT (ZNS): Không cần thay đổi." "Zalo Cloud Account (ZCA) ... Đổi tên thành Zalo Business Solutions Account (ZBS Account) từ ngày 01/01/2026." — https://developers.zalo.me/changelog/thong-bao-ra-mat-zbs-template-message-va-lo-trinh-chuyen-doi-7814

Nghĩa là: "ZNS" trong yêu cầu = **"ZBS Template Message gửi qua SĐT"**; endpoint cũ `business.openapi.zalo.me` vẫn dùng.

### 2.2. API gửi tin qua SĐT

Nguồn: https://docs.zaloplatforms.com/docs/ZBS/gui-tin-template-qua-sdt/api-gui-tin-qua-sdt/api-gui-tin ; https://zalo.solutions/zns/guidelines/en/gui-api
"Quyền cần có: Gửi tin qua số điện thoại"
```
POST https://business.openapi.zalo.me/message/template
Content-Type: application/json
access_token: <OA_ACCESS_TOKEN>

{ "phone": "84987654321", "template_id": "<template_id>",
  "template_data": { "ky": "1", "thang": "4/2020", "customer": "Nguyễn Thị Hoàng Anh", "cid": "PE010299485", ... },
  "tracking_id": "tracking_id" }
```
- Nguyên văn: "SĐT phải được liên kết với tài khoản Zalo và được viết ở định dạng chuẩn hóa theo mã quốc gia. (VD: SĐT 0987654321 viết theo định dạng chuẩn hóa của Việt Nam là 84987654321 hoặc +84987654321)".
- `tracking_id`: "Mã số đánh dấu lần gọi API của đối tác, do đối tác định nghĩa... Zalo khuyến khích sử dụng tham số có độ dài tối đa 48 ký tự và không chứa kí tự đặc biệt." (zalo.solutions ghi là bắt buộc).
- `sending_mode` (tùy chọn): `1` mặc định; `3` "Gửi vượt hạn mức... chỉ áp dụng cho các OA được whitelist". Lỗi `-161` sending_mode không hợp lệ, `-162` mode 3 không hỗ trợ tag 1,2.
- "API gửi tin qua SĐT có hỗ trợ mã hoá AES/CBC/PKCS5Padding" (thỏa thuận riêng).
- `template_data`: mọi giá trị là string, cấu trúc theo từng template (xem `template/info/v2`).

Response (nguyên văn):
```json
{ "error": 0, "message": "Success",
  "data": { "msg_id": "a4d0243feee163bd3af2", "sent_time": "1626926349402", "sending_mode": "1",
            "quota": { "dailyQuota": "500", "remainingQuota": "499" } } }
```
Biến thể: **development mode** (thêm `"mode": "development"`; "Chế độ development chỉ hỗ trợ gửi thử tin qua SĐT đến quản trị viên của ứng dụng hoặc quản trị viên của OA.") — https://docs.zaloplatforms.com/docs/ZBS/gui-tin-template-qua-sdt/api-gui-tin-qua-sdt/api-gui-tin-su-dung-development-mode ; hash phone (`is_hash_phone`, SHA-256 — **CHƯA XÁC MINH** chi tiết, chưa đọc trang `api-gui-tin-su-dung-hash-phone`); RSA (`api-gui-tin-voi-he-ma-hoa-rsa`, lỗi -142/-143).
Zalo.solutions: với tin qua SĐT, "fees apply only when the message reaches the recipient's device within the defined timeout" (tóm tắt) — https://zalo.solutions/zns/guidelines/en/gui-api .

### 2.3. API phụ trợ

| API | Endpoint | Ghi chú | Nguồn |
|---|---|---|---|
| Danh sách template | `GET https://business.openapi.zalo.me/template/all?offset=0&limit=100&status=2&filterPreset=1` | `limit` ≤100; `status` 1 Enable, 2 Pending review, 3 Reject, 4 Disable; response `data[]{templateId, templateName, createdTime, status (PENDING_REVIEW/DISABLE/ENABLE/REJECT), templateQuality (HIGH/MEDIUM/LOW/UNDEFINED)}`, `metadata.total` | https://docs.zaloplatforms.com/docs/ZBS/quan-ly-template/template-api/api-lay-danh-sach-template |
| Chi tiết template | `GET https://business.openapi.zalo.me/template/info/v2?template_id=12345` | `listParams[]{name, require, type, maxLength, minLength, acceptNull}`, `listButtons[]{type,title,content}`, `timeout` (ms), `previewUrl`, `templateTag` (TRANSACTION/CUSTOMER_CARE/PROMOTION), `price_sdt`, `price_uid`, `price` (deprecated), `reason` | https://docs.zaloplatforms.com/docs/ZBS/quan-ly-template/template-api/api-lay-thong-tin-chi-tiet-template |
| Quota | `GET https://business.openapi.zalo.me/message/quota` | `{ "data": { "dailyQuota": 500, "remainingQuota": 499, "monthlyPromotionQuota": 125, "remainingMonthlyPromotionQuota": 124, "estimatedNextMonthPromotionQuota": 2000, ... } }` | https://docs.zaloplatforms.com/docs/ZBS/gui-tin-template-qua-sdt/api-truy-xuat-thong-tin-gui-tin-qua-sdt/api-lay-thong-tin-quota-gui-tin-qua-sdt |
| Trạng thái tin | `GET https://business.openapi.zalo.me/message/status?message_id=<id>&phone=<phone>` | `data.status`: -1 không tồn tại, 0 đã đẩy lên server chưa tới máy, 1 đã tới máy; `data.delivery_time` | https://docs.zaloplatforms.com/docs/ZBS/gui-tin-template-qua-sdt/api-truy-xuat-thong-tin-gui-tin-qua-sdt/api-lay-thong-tin-trang-thai-gui-tin-qua-sdt |
| Webhook nhận tin | `event_name: "user_received_message"`, header `X-ZEvent-Server: ZNS` | `{"sender":{"id":"2893352839501541173"},"recipient":{"id":"84123456789"},"event_name":"user_received_message","message":{"delivery_time":"1602960467432","msg_id":"15a0cc0bbb13bd4ce403","tracking_id":"tracking_id"},"app_id":"2074138120372622546","timestamp":"1602560967477"}` — `recipient.id` là SĐT (đã SHA-256 nếu dùng hash phone) | https://docs.zaloplatforms.com/docs/ZBS/gui-tin-template-qua-sdt/webhook-gui-tin-qua-sdt/su-kien-nguoi-dung-nhan-tin-qua-sdt |

### 2.4. Hạn mức, chất lượng, giờ gửi

- Mốc daily quota mới (hoàn tất 16/01/2026): **1.000, 5.000, 20.000 (mặc định), 50.000, Unlimited** — https://zalo.solutions/news/thong-bao-ra-mat-zbs-template-message-giai-phap-tin-nhan-doanh-nghiep-theo-mau/cp1zx4bq8mzhhszgz0br1ocd ; cơ chế: tăng 1 bậc khi chất lượng 7 ngày "Tốt" và số tin thành công 7 ngày = 2× quota; giảm khi "Kém"; phạt tự động khi báo xấu/ngày > 2% quota; khuyến nghị tỷ lệ báo xấu "<0.1%" — https://zalo.solutions/business-message/guidelines/co-che-danh-gia-chat-luong-va-quyen-loi-gui-zbs-template-message
- Tin Hậu mãi (Tag 3): "Tối đa 1 tin/ngày (30 tin/tháng)" mỗi người dùng; cần người dùng đã nhận ≥1 tin Giao dịch/CSKH trong 6 tháng (lỗi -140); hạn mức tháng = 1/6 tổng tin Giao dịch+CSKH 2 tháng trước (zalo.solutions/news trên).
- Giờ gửi: zalo.solutions/news: "Người dùng nhận tin ZBS Template 24/24"; nhưng bảng mã lỗi vẫn có `-133 Không được gửi loại tin này từ 22h đến 7h sáng` (docs.zaloplatforms) — nguồn thứ cấp cũ ghi 22h–6h (goby, caresoft). Thực tế áp dụng theo loại template → **CHƯA XÁC MINH** phạm vi áp dụng -133 năm 2026.

### 2.5. Giá (ZBS Template Message)

https://zalo.solutions/zns/pricing (chưa gồm VAT): Template xác thực 300đ; yêu cầu chuyển khoản 300đ; voucher 300đ; "Các loại Template còn lại" 200đ; nút thao tác đầu tiên 0đ, từ nút thứ 2: 100đ/nút; "Khi gửi tin qua UID, đối tác sẽ được áp dụng mức trợ giá thấp hơn đơn giá gửi qua SĐT." Ví dụ trong tài liệu `template/info/v2`: `"price_sdt": "800", "price_uid": "560"`. Lịch sử: changelog nêu Tag/giá có thể thay đổi "cho đến khi có thông báo mới".

### 2.6. Mã lỗi ZBS/ZNS (bảng chính thức, tóm lược có giữ mã)

Nguồn: https://docs.zaloplatforms.com/docs/ZBS/bang-ma-loi ; bổ sung changelog V240801 (tách -112): https://developers.zalo.me/changelog/v240801-thong-bao-cap-nhat-bang-ma-loi-zns-7735 (nguyên văn: "-1121 parameter_name data breaks max length", "-1122 template data is missing a parameter parameter_name", "-1123 QR code cannot be generated", "-1124 parameter_name has invalid format").

Gửi qua SĐT: 0 thành công; -100 lỗi không xác định; -101 app không hợp lệ; -103 app chưa kích hoạt; -104 secret key sai; -107 ID thông báo sai; **-108 SĐT không hợp lệ (dùng 84xxxxx)**; -109 template_id sai; -110 phiên bản Zalo không hỗ trợ; -111 template không có dữ liệu; -113 button không hợp lệ; -115 ZBS Account không đủ số dư; -116 nội dung tham số sai; -117 OA/App chưa được cấp quyền dùng template; **-118 Tài khoản Zalo không tồn tại hoặc đã bị vô hiệu hóa**; -120 OA chưa mua gói; -121/-122 body lỗi; **-124 Access token không hợp lệ**; -1241 appsecret_proof sai; -125 OA ID sai; -126 ví development hết tiền; -127 template test chỉ gửi cho admin; -130 vượt ký tự; **-131 template chưa được phê duyệt**; -132 tham số sai; -133 cấm giờ 22h–7h; -135 OA chưa có quyền gửi SĐT (chưa xác thực/gói miễn phí); -136 cần kết nối ZBS Account; -137 thanh toán ZBS thất bại; -138 app chưa có quyền; **-139 người dùng từ chối loại tin**; **-140 người dùng không đủ điều kiện nhận loại tin theo chính sách**; **-141 người dùng từ chối nhận tin SĐT từ OA**; -142/-143 RSA key; **-144 OA vượt quota ngày**; -1441 vượt quota khuyến mãi tháng; -145 không được phép gửi loại nội dung; -147 template vượt giới hạn ngày; -1471/-1472 vượt giới hạn hậu mãi/khuyến mãi cho user; -148…-150 journey token; -153 dữ liệu sai quy định; -158/-159 file; -160 vượt quota tạo/sửa template; -161/-162 sending_mode. Gửi qua UID: dùng bảng mã lỗi OA (mục 1.10).

### 2.7. Điều kiện đăng ký ZBS (trường học / giáo viên cá nhân)

- ZBS Account: "Chỉ có số điện thoại chưa sở hữu ZBS Account (vai trò Quản trị viên cấp cao)"; "Tài khoản Zalo OA phải xác thực mới có thể kết nối."; "Anh/chị cần điền đầy đủ và chính xác thông tin doanh nghiệp."; "Tên tài khoản nên là tên đăng ký kinh doanh của Doanh Nghiệp" — https://oa.zalo.me/home/documents/guides/huong-dan-tao-zbs-account
- Quy trình ZNS: OA → xác thực OA ("Tên OA cần trùng khớp với thông tin Doanh nghiệp cung cấp trong hồ sơ xác thực") → App → access token → ZCA/ZBS → nạp tiền → tạo mẫu, chờ duyệt — https://zalo.solutions/blog/huong-dan-dang-ky-su-dung-dich-vu-zns/jlm44tzzwffh0od10ix6rra7
- Gửi ZBS Template qua OpenAPI chỉ với gói Tăng trưởng/Toàn diện (hoặc gói cũ) — https://zalo.solutions/oa/pricing
- Hồ sơ xác thực OA ngành Giáo dục: trường công lập theo Quyết định thành lập; tư thục theo ĐKKD/nhãn hiệu; cần "yếu tố kinh doanh" (ảnh cổng trường/biển hiệu, website, báo chí, Google Business, ảnh Quyết định thành lập) — https://oa.zalo.me/home/documents/guides/giao-duc-dao-tao-_1490110107847577545 ; https://oa.zalo.me/home/documents/guides/ho-so-xac-thuc_74
- Kết luận: **nhà trường (pháp nhân có Quyết định thành lập)** có thể dùng ZBS qua SĐT; **giáo viên cá nhân không có hồ sơ tổ chức → không đăng ký được** (suy luận từ các điều kiện trên; không có văn bản Zalo nói rõ "cấm cá nhân" → **CHƯA XÁC MINH** ở mức tuyên bố trực tiếp).

### 2.8. Lưu ý pháp lý khi gửi điểm qua ZBS/ZNS

Tag 2 (CUSTOMER_CARE) là loại phù hợp cho thông báo kết quả học tập (tin chăm sóc sau "giao dịch" dịch vụ giáo dục); nội dung mẫu phải qua kiểm duyệt ("Quy định chung khi kiểm duyệt mẫu": https://zalo.solutions/zns/guidelines/quy-dinh-chung-khi-kiem-duyet-mau-zns — chưa đọc chi tiết, **CHƯA XÁC MINH**). Tránh nhét điểm số chi tiết vào tin có người thứ ba nhìn thấy; cân nhắc gửi link tra cứu có mã.

### 2.9. API gửi ZBS Template qua UID (thay tin Giao dịch cũ)

Nguồn: https://docs.zaloplatforms.com/docs/ZBS/gui-tin-template-qua-uid/api-gui-tin-qua-uid ; PDF https://stc-cms-developers.zdn.vn/2025/12/ZBS_Template_Mesage_API_v1.pdf ("API sẽ chính thức release (có thể sử dụng) từ ngày 01/01/2026")
```
POST https://openapi.zalo.me/v3.0/oa/message/template
Content-Type: application/json
access_token: <OA_ACCESS_TOKEN>
{ "user_id": "3485904339058348590", "template_id": "433555", "template_data": { "ky": "1", "thang": "4/2020", ... } }
```
Response: `{ "data": { "message_id": "63ecf43f0df7dba892e6", "user_id": "2512523625412515", "quota": {...} }, "sent_time": "1626926349402", "error": 0, "message": "Success" }` (biến thể purchase_quota / reward_quota / tin tính phí). Quy định: "Tin Giao dịch: ... Tag 1 - TRANSACTION hoặc Tag 2 - CUSTOMER_CARE; Tin Hậu mãi: ... Tag 3 - PROMOTION" — https://docs.zaloplatforms.com/docs/ZBS/gui-tin-template-qua-uid/quy-dinh-gui-tin-qua-uid . Giá UID thấp hơn SĐT (`price_uid`). Template tạo trước 10/12/2025 không gửi được UID (lỗi -249). Không có `tracking_id` trong tài liệu UID.

---

## 3. Phương án không cần API (giáo viên cá nhân, không có OA)

### 3.1. Deep link `https://zalo.me/<số điện thoại>` — kết quả tự kiểm chứng (24/10/2026)

Lệnh `curl -L https://zalo.me/0912345678` với 3 User-Agent:
- **Desktop (Windows Chrome):** `HTTP 302 → https://id.zalo.me/account/login?continue=http%3A%2F%2Fzalo.me%2F0912345678`, trang đích `<title>Đăng nhập tài khoản Zalo</title>`. Tức trên web phải đăng nhập Zalo Web trước; sau đăng nhập hành vi mở hội thoại hay trang cá nhân **CHƯA XÁC MINH** (cần đăng nhập thật).
- **iOS Safari:** HTTP 200, trang chứa deep link `zalo://qr/link/0912345678` và link App Store `https://apps.apple.com/vn/app/zalo/id579523206`.
- **Android Chrome:** HTTP 200, script: `window.location.replace("zalo://zaloapp.com/qr/link/0912345678")`, sau 5 giây fallback `market://details?id=com.zing.zalo` (Google Play), nút "Mở Zalo" (`#btn-open`).
- Scheme `zalo://conversation?phone=...` **không xuất hiện** ở bất kỳ nguồn nào tra được → **CHƯA XÁC MINH / coi như không hỗ trợ**. Scheme thực tế Zalo dùng là `zalo://qr/link/<sđt>` (iOS) và `zalo://zaloapp.com/qr/link/<sđt>` (Android), tương đương quét QR danh thiếp.
- Hành vi trong app: các bài hướng dẫn mô tả link đưa tới **trang cá nhân** của chủ số, từ đó "kết bạn hoặc nhắn tin"; phụ thuộc cài đặt quyền riêng tư "cho phép người lạ tìm bằng số điện thoại" của phụ huynh (nguồn thứ cấp: https://dienthoaivui.com.vn/cach-lay-link-zalo , https://hoanghamobile.com/tin-tuc/cach-lay-link-zalo/ — **CHƯA XÁC MINH** trên thiết bị).
- Không có cách truyền sẵn nội dung tin nhắn qua link → kết hợp **copy clipboard** + mở link.

### 3.2. Khuyến nghị luồng "Manual" (không API)
1. Soạn tin theo mẫu (điểm, vi phạm, cảnh báo <5) trong app.
2. `navigator.clipboard.writeText(text)` (Clipboard API — https://developer.mozilla.org/en-US/docs/Web/API/Clipboard/writeText) → toast "Đã sao chép".
3. Trên mobile: `navigator.share({ text })` (Web Share API, yêu cầu HTTPS + user gesture, hỗ trợ Android Chrome/iOS Safari — https://developer.mozilla.org/en-US/docs/Web/API/Navigator/share) để chọn Zalo; không chọn được người nhận tự động.
4. Mở `https://zalo.me/<84|0...>` (hoặc deep link `zalo://zaloapp.com/qr/link/<sđt>` trên Android / `zalo://qr/link/<sđt>` trên iOS với fallback) → dán.
5. QR: render `https://zalo.me/<sđt>` thành QR để giáo viên quét bằng điện thoại thứ hai (thư viện QR bất kỳ).
6. Ghi log "đã mở/đã sao chép" tại app; trạng thái gửi do giáo viên xác nhận thủ công.

### 3.3. Zalo cá nhân không có API chính thức
- Zalo không công bố API cho tài khoản cá nhân; chỉ có OA/ZBS/Mini App/Zalo Bot (docs.zaloplatforms.com có mục `/docs/BOT` — Zalo Bot beta, chưa đọc, **CHƯA XÁC MINH** mức độ phù hợp).
- Thư viện `zca-js` (và các fork): README (nguyên văn) "This is an unofficial Zalo API for personal account. It work by simulating the browser to interact with Zalo Web." / "Using this API could get your account locked or banned." / "Use it at your own risk." — https://github.com/RFS-ADRENO/zca-js . Đăng nhập bằng QR hoặc cookie/IMEI/userAgent trích từ Zalo Web.
- Rủi ro: khóa tài khoản Zalo cá nhân của giáo viên, mất kênh liên lạc, vi phạm điều khoản (nội dung điều khoản Zalo tại zalo.me/dieukhoan là trang JS, không đọc được trong phiên → **CHƯA XÁC MINH** điều khoản cụ thể). Khuyến nghị: **không** tích hợp vào sản phẩm.

---

## 4. Zalo Mini App / Sổ liên lạc điện tử (so sánh ngắn)

- **Zalo Mini App**: chạy trong Zalo; lấy SĐT người dùng chỉ khi họ đồng ý: `getPhoneNumber()` (zmp-sdk ≥2.13.0) → `token` dùng 1 lần, hết hạn sau 2 phút → server gọi `GET https://graph.zalo.me/v2.0/me/info` với header `access_token`, `code` (token), `secret_key` → `data.number` (vd "849123456789"). Yêu cầu giải thích lý do xin SĐT, nếu không có thể bị từ chối khi duyệt — https://docs.zaloplatforms.com/docs/MA/api/user/user-information/getPhoneNumber . Mini App có thể `followOA`, `interactOA` (tạo tương tác hợp lệ để OA gửi tin Tư vấn) — https://docs.zaloplatforms.com/docs/MA/api/zalo/interactOA (chưa đọc chi tiết).
- **Sổ liên lạc điện tử trên Zalo Mini App** (nhà cung cấp bên thứ ba): xem điểm/nhận xét, chuyên cần, thông báo, thu chi, chat GVCN; "Mini App chỉ lấy được số điện thoại khi người dùng đồng ý cấp quyền chia sẻ"; thông báo đẩy dựa trên ZBS Template (mẫu phải duyệt), chi phí do trường/đơn vị vận hành — https://v9.com.vn/zalo-mini-app-so-lien-lac-dien-tu-truong-hoc/ (bài quảng bá của nhà cung cấp).
- **vnEdu Connect (VNPT)**: app riêng cho phụ huynh (điểm, điểm danh, thông báo, học phí), OTP qua SMS, không gửi thông báo qua Zalo theo trang VNPT — https://vnpt.vn/doanh-nghiep/tu-van/vnedu-connect.html
- **eNetViet, SMAS/SParent (Viettel)**: app/SMS/web; SMAS chỉ dùng Zalo để gửi mã xác thực đăng ký (nguồn thứ cấp thegioididong/download.vn) — **CHƯA XÁC MINH** tính năng Zalo của eNetViet.
- "Zalo for Education" như một sản phẩm riêng của Zalo: **không tìm thấy nguồn** → **CHƯA XÁC MINH** (có thể không tồn tại).

So sánh: Mini App/OA phù hợp cấp trường (pháp nhân, ngân sách, mẫu tin duyệt); app GVCN cá nhân nên dùng Manual + xuất dữ liệu cho hệ thống trường.

---

## 5. Khuyến nghị kiến trúc và tuân thủ dữ liệu

### 5.1. Provider abstraction
```ts
export type SendInput = { parentId: string; phone?: string; zaloUserId?: string; templateKey: string; data: Record<string,string>; text: string; idempotencyKey: string };
export type SendResult = { status: "sent"|"queued"|"manual"|"failed"; providerMessageId?: string; errorCode?: number; errorMessage?: string; costVnd?: number; raw?: unknown };
export interface MessageProvider { name: "mock"|"manual"|"oa_cs"|"zbs_uid"|"zbs_phone"; canSend(i: SendInput): Promise<{ok:boolean; reason?:string}>; send(i: SendInput): Promise<SendResult>; }
```
- `mock`: ghi log, trả `sent`.
- `manual`: trả `manual` + `{ deepLink, clipboardText, qrPayload }` (mục 3.2).
- `oa_cs`: điều kiện `last_interaction` ≤7 ngày (gọi `/v3.0/oa/quota/message` hoặc cache từ webhook); ưu tiên trong 48h (miễn phí). Lỗi -230/-232 → chuyển sang `zbs_*` hoặc `manual`.
- `zbs_uid`: cần `user_id` + template Tag 2 đã duyệt sau 10/12/2025; giá `price_uid`.
- `zbs_phone`: chỉ cần SĐT `84…`; giá `price_sdt`; `tracking_id` = idempotencyKey (≤48 ký tự, không ký tự đặc biệt).
- Chọn provider theo cấu hình trường/giáo viên; mọi provider đều ghi `message_log`.

### 5.2. Lưu trữ
- `zalo_oauth` (1 dòng/OA-App): `oa_id, app_id, access_token (mã hóa at-rest), refresh_token (mã hóa), access_expires_at = now + expires_in − 10 phút, refresh_expires_at = issued_at + 3 tháng, updated_at`. **Chỉ một nơi** làm mới (single-flight/lock), luôn lưu RT mới ngay (RT dùng 1 lần; AT cũ chết khi AT mới sinh). Refresh định kỳ ~24h hoặc khi gặp -216/-220. Cảnh báo admin trước khi RT hết hạn (phải cấp quyền lại qua OAuth).
- `parent_zalo_link`: `parent_id, oa_id, zalo_user_id, user_id_by_app, phone_shared, is_follower, last_interaction_at, consent_at, source (follow|submit_info|detail|manual)`; xóa/ẩn khi nhận `unfollow`/`user_withdraw`.
- `message_log`: `id, provider, parent_id, student_id, template_key, payload_hash (không lưu nội dung điểm dạng thô nếu không cần), tracking_id, provider_message_id, status (queued|sent|delivered|seen|failed|manual), error_code, error_message, cost_vnd, sent_at, delivered_at (từ webhook delivery_time / message/status), retries`.
- `webhook_event`: `event_id (msg_id|tracking_id|timestamp+sender), raw_body, signature_ok, processed_at` → chống trùng (Zalo gửi lại theo lịch 30s…1h, header `num_retry`).

### 5.3. Rate limit, retry
- Tôn trọng `X-RateLimit-Limit/Remain`; lỗi `-32` → backoff tới phút kế tiếp. Gói Tăng trưởng chỉ 100 req/phút/OA → hàng đợi (BullMQ/pg-boss) với concurrency thấp; `user/getlist` 50/user/trang.
- Retry: chỉ cho lỗi tạm (-32, -100 ZNS "unknown", 5xx/timeout); **không retry** lỗi điều kiện (-213/-230/-232/-244/-139/-140/-141/-118/-131/-224) — chuyển trạng thái và/hoặc fallback `manual`.
- Idempotency: `tracking_id` cho ZBS SĐT; với CS/UID không có tracking → khóa idempotency nội bộ trước khi gọi.
- Webhook: trả 200 trong <2s, xử lý bất đồng bộ; xác thực `X-ZEvent-Signature` bằng raw body; từ chối nếu thiếu OA secret.

### 5.4. Bảo vệ dữ liệu cá nhân (cập nhật 2026)
- **Nghị định 13/2023/NĐ-CP đã hết hiệu lực từ 01/01/2026**, thay bằng **Luật Bảo vệ dữ liệu cá nhân số 91/2025/QH15** (thông qua 26/6/2025, hiệu lực 01/01/2026, 5 chương 39 điều) và **Nghị định 356/2025/NĐ-CP** (ban hành 31/12/2025, hiệu lực 01/01/2026, 5 chương 42 điều, thay thế NĐ 13) — https://luatvietnam.vn/linh-vuc-khac/luat-bao-ve-du-lieu-ca-nhan-moi-nhat-va-van-ban-huong-dan-883-106497-article.html ; https://thuvienphapluat.vn/chinh-sach-phap-luat/vn/ho-tro-phap-luat/chinh-sach-moi/102230/nghi-dinh-13-2023-nd-cp-ve-bao-ve-du-lieu-ca-nhan-het-hieu-luc-tu-01-01-2026 ; https://lexnovum.com.vn/nhung-diem-moi-cua-phap-luat-bao-ve-du-lieu-ca-nhan-nam-2026-phan-2/
- Sự đồng ý (Điều 9, theo tóm tắt của luật sư): phải tự nguyện, rõ ràng, theo từng mục đích; "sự im lặng hoặc không phản hồi không được coi là sự đồng ý" — https://luatvietan.vn/nhung-diem-moi-cua-luat-bao-ve-du-lieu-ca-nhan-2025-so-voi-nghi-dinh-13-2023-nd-cp.html ; NĐ 356 bổ sung nghĩa vụ **lưu trữ và chứng minh sự đồng ý** (luatvietnam, trên). Toàn văn Điều 9/Điều 24 chưa đọc được trực tiếp (thuvienphapluat trả 403; các trang khác chỉ tóm tắt) → trích dẫn nguyên văn điều luật: **CHƯA XÁC MINH**.
- Trẻ em (Điều 24 theo bài của Bộ Công an, 12/08/2025): "người đại diện theo pháp luật thay mặt thực hiện các quyền của chủ thể dữ liệu cá nhân"; "từ đủ 07 tuổi trở lên thì phải có sự đồng ý của trẻ em và người đại diện theo pháp luật" (đối với xử lý nhằm công bố, tiết lộ thông tin đời sống riêng tư); phải ngừng xử lý khi rút đồng ý — https://bocongan.gov.vn/chinh-sach-phap-luat/bai-viet/bao-ve-du-lieu-ca-nhan-trong-mot-so-hoat-dong-1754989261 . Học sinh THCS (11–15 tuổi) là trẻ em (Luật Trẻ em 2016: dưới 16 tuổi — không tra cứu lại trong phiên này).
- Chế tài (nguồn thứ cấp luatvietan): tối đa 3 tỷ đồng với tổ chức; chuyển dữ liệu xuyên biên giới trái phép tới 5% doanh thu năm trước; mua bán dữ liệu tới 10 lần khoản thu — **CHƯA XÁC MINH** nguyên văn.
- Áp dụng cho app: (1) thu thập SĐT phụ huynh có cơ sở (hợp đồng/nhiệm vụ giáo dục của trường hoặc đồng ý rõ ràng, lưu bằng chứng: thời điểm, nội dung, kênh); (2) điểm số/vi phạm là dữ liệu của trẻ em → chỉ gửi cho người đại diện hợp pháp, xác minh ánh xạ SĐT ↔ phụ huynh (tránh gửi nhầm `user_id`); (3) tối thiểu hóa: tin nhắn nêu "có cảnh báo điểm dưới 5 môn X", chi tiết xem trong app có mã; (4) mã hóa token/SĐT, log truy cập, xóa khi hết năm học/khi phụ huynh rút đồng ý (`user_withdraw`, `unfollow`); (5) không chuyển dữ liệu ra nước ngoài (Zalo lưu tại VN; hạ tầng app nên đặt trong nước hoặc đánh giá tác động chuyển xuyên biên giới); (6) hiển thị chính sách quyền riêng tư trong app; (7) với ZBS, Zalo là bên xử lý theo hợp đồng dịch vụ — nêu trong thông báo xử lý dữ liệu.

### 5.5. Ma trận lựa chọn

| Tình huống | Provider | Chi phí | Điều kiện |
|---|---|---|---|
| GVCN cá nhân, không OA | `manual` (deep link + clipboard + QR) | 0 | Không |
| Trường có OA xác thực + gói Tăng trưởng/Toàn diện, phụ huynh vừa nhắn OA ≤48h | `oa_cs` | 0 | Tương tác ≤7 ngày; miễn phí trong 48h |
| Trường có OA + ZBS Account, phụ huynh đã quan tâm OA và đã ánh xạ user_id | `zbs_uid` (Tag 2) | ~`price_uid` (<SĐT) | Template duyệt sau 10/12/2025 |
| Trường có OA + ZBS Account, chỉ có SĐT | `zbs_phone` | ~200đ/tin + nút | Template duyệt, SĐT có Zalo, quota ngày |

---

## 6. Danh sách mục CHƯA XÁC MINH / lưu ý

1. docs.zaloplatforms.com là bản tĩnh chính thức của developers.zalo.me (suy luận từ thương hiệu, path trùng khớp; không có tuyên bố chính thức).
2. Cấu trúc query của `https://oauth.zaloapp.com/v4/oa/permission` lấy từ SDK PHP chính thức, không từ trang tài liệu (trang chỉ mô tả tạo link trong portal).
3. Hành vi `zalo.me/<sđt>` **sau khi app Zalo mở** (mở hội thoại hay trang cá nhân) và sau đăng nhập Zalo Web — chưa thử trên thiết bị.
4. `zalo://conversation?phone=` — không có nguồn; coi là không hỗ trợ.
5. Điều khoản Zalo về công cụ tự động (zalo.me/dieukhoan là trang JS) — chưa đọc được.
6. Nguyên văn Điều 9/Điều 24/Điều 39 Luật 91/2025/QH15 và mức phạt — chỉ có tóm tắt từ luật sư/Bộ Công an.
7. Phạm vi áp dụng lỗi -133 (22h–7h) trong 2026 khi Zalo tuyên bố ZBS "24/24".
8. Tham số hash phone (`is_hash_phone`), RSA, `user_external_id` update API — chưa đọc trang chi tiết.
9. Gói OA cũ (Nâng cao/Premium) và hạn mức 2.000/9.000 — chỉ nguồn thứ cấp.
10. "Zalo for Education" — không tìm thấy; eNetViet có gửi qua Zalo hay không — không xác nhận.