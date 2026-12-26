# Personal Dashboard + AI Usage Monitor

Dashboard cá nhân chạy cục bộ trên máy Windows, hiển thị realtime thông số PC, thời tiết, YouTube, lịch làm việc đơn giản và quota AI (Antigravity + các API provider khác).

- **Không dùng database** (dữ liệu sống lưu trong RAM; cấu hình ở `config.local.json` và `.env`; tuỳ chọn hiển thị ở `localStorage`).
- **Mặc định chỉ bind `127.0.0.1`** để đảm bảo an toàn.
- **Không bịa số liệu**: chỉ số nào chưa lấy được sẽ hiện `--` kèm lý do; thẻ giả lập luôn gắn nhãn `Demo`.

---

## 1. Sao lưu, Upload lên GitHub & Cài đặt lại trên máy mới

### A. Danh sách file khi upload lên GitHub

| Trạng thái | File / Thư mục | Lý do / Cách tạo lại trên máy mới |
|---|---|---|
| **Cần upload** | `server/`, `shared/`, `docs/` | Toàn bộ mã nguồn backend, type dùng chung và ảnh tham chiếu. |
| **Cần upload** | `web/src/`, `web/index.html`, `web/tsconfig.json`, `web/vite.config.ts` | Mã nguồn và cấu hình frontend (không lấy `web/dist/`). |
| **Cần upload** | `package.json`, `package-lock.json`, `tsconfig.base.json`, `tsconfig.server.json` | Khai báo thư viện (khoá version) và cấu hình TypeScript. |
| **Cần upload** | `.gitignore`, `.env.example`, `config.example.json`, `schedule.example.json`, `start.bat`, `README.md` | File mẫu, script chạy nhanh 1-click và tài liệu hướng dẫn. |
| **KHÔNG upload** *(tự sinh lại)* | `node_modules/` | Thư viện npm rất nặng (đã trong `.gitignore`). Tạo lại bằng `npm install`. |
| **KHÔNG upload** *(tự sinh lại)* | `dist/`, `web/dist/` | File build đầu ra (đã trong `.gitignore`). Tạo lại bằng `npm run build`. |
| **KHÔNG upload** *(tự sinh lại)* | `*.log`, `Thumbs.db`, `.DS_Store` | File log và rác hệ điều hành (đã trong `.gitignore`). |
| **KHÔNG upload** *(bí mật / riêng tư)* | `.env` | Chứa API key (`OPENROUTER_API_KEY`, `DEEPSEEK_API_KEY`, `OPENAI_ADMIN_KEY`, `ANTHROPIC_ADMIN_KEY`, `YOUTUBE_API_KEY`) và link bí mật Google Calendar iCal (`GOOGLE_CALENDAR_ICAL_URL`). |
| **KHÔNG upload** *(riêng tư)* | `config.local.json` | Chứa vị trí thời tiết, URL LibreHardwareMonitor và danh sách AI provider đã thêm. |
| **KHÔNG upload** *(riêng tư)* | `schedule.json` | Chứa các sự kiện lịch cục bộ bạn tự thêm. |

> **Lưu ý sao lưu riêng:** Nếu bạn đã cấu hình dữ liệu thật trong `.env`, `config.local.json`, `schedule.json`, hãy **copy 3 file này ra USB hoặc thư mục riêng tư (Google Drive/OneDrive cá nhân)** trước khi xoá máy — tuyệt đối không đưa `.env` lên GitHub.
>
> **Tuỳ chọn giao diện trên trình duyệt (`localStorage`):** Các thiết lập như ẩn/hiện thẻ, bật *“Thay Máy lọc & Quạt bằng AI Usage”*, link YouTube gần nhất, âm lượng và chế độ đêm dịu được lưu trong trình duyệt. Sau khi cài lại Windows chỉ cần chỉnh lại trong nút **Tùy chỉnh** ở góc dưới phải.

### B. Cách upload sạch lên GitHub bằng Git (khuyên dùng)

Dùng Git thay vì kéo-thả trên web vì Git tự đọc [`.gitignore`](./.gitignore) để loại bỏ `node_modules/`, `dist/`, `web/dist/` và các file bí mật:

```bash
git init
git add .
git status
```

Kiểm tra kết quả `git status` — chắc chắn **không thấy** `.env`, `config.local.json`, `schedule.json`, `node_modules/`, `dist/`, `web/dist/`. Sau đó đẩy lên GitHub:

```bash
git commit -m "Initial commit"
git branch -M main
git remote add origin <URL_REPO_GITHUB_CUA_BAN>
git push -u origin main
```

### C. Cài đặt lại từ đầu sau khi cài lại Windows

1. **Cài phần mềm nền:**
   - **Node.js LTS** (bản 20+ khuyến nghị): https://nodejs.org
   - **Git** (hoặc tải file ZIP trực tiếp từ GitHub): https://git-scm.com
2. **Tải dự án về máy:**
   ```bash
   git clone <URL_REPO_GITHUB_CUA_BAN>
   cd <ten-thu-muc-du-an>
   ```
   *(Hoặc tải ZIP trên GitHub rồi giải nén ra thư mục tuỳ thích.)*
3. **Khôi phục cấu hình cá nhân (tuỳ chọn):**
   - Nếu bạn đã sao lưu 3 file `.env`, `config.local.json`, `schedule.json`: chép thẳng vào **thư mục gốc** của dự án.
   - Nếu **không** sao lưu: không cần tạo tay — cứ chạy app rồi nhập lại trực tiếp trong các trang **Settings**, **Usage**, **Lịch** (hoặc copy từ `.env.example`, `config.example.json`, `schedule.example.json`).
4. **Cài thư viện, build và chạy:**
   - **Cách dễ nhất (1 click):** Nhấp đúp **`start.bat`** — script sẽ tự chạy `npm install` (nếu thiếu `node_modules`), `npm run build:web` (nếu thiếu `web/dist`), `npm run build:server` (nếu thiếu `dist`), sau đó khởi động server và mở `http://localhost:4173`.
   - **Hoặc chạy tay trong CMD / PowerShell:**
     ```bash
     npm install
     npm run build
     npm start
     ```
   - *Lưu ý:* Nếu PowerShell trên máy mới chặn lệnh `npm` (lỗi ExecutionPolicy), chạy 1 lần lệnh sau hoặc dùng CMD:
     ```powershell
     Set-ExecutionPolicy -Scope CurrentUser RemoteSigned
     ```
5. **Cài thêm công cụ tuỳ chọn (nếu dùng):**
   - **Antigravity Desktop** (để dashboard tự dò quota live mỗi 60 giây).
   - **LibreHardwareMonitor** (bật *Options → Remote Web Server → Run* ở cổng `8085` để đọc nhiệt độ CPU/GPU).

---

## 2. Cài đặt và chạy nhanh

### Yêu cầu
- Windows 10/11
- Node.js LTS (khuyến nghị Node 20+)

### Cách nhanh nhất (1 click)
Nhấp đúp vào **`start.bat`**. Script sẽ tự cài đặt `node_modules`, build (nếu chưa có), chạy server và mở trình duyệt tại `http://localhost:4173`.

### Hoặc chạy bằng dòng lệnh
```bash
npm install
npm run build
npm start
```
Mở `http://localhost:4173`.

### Chế độ phát triển (dev)
```bash
npm run dev
```
- Frontend Vite: `http://127.0.0.1:4173`
- Backend API + WebSocket: `http://127.0.0.1:4174` (được Vite proxy tự động)

---

## 3. Cấu hình dữ liệu thật

### Thời tiết (Open-Meteo — không cần key)
Mặc định là **Bến Cát (11.15, 106.60)**. Đổi vị trí ngay trong trang **Settings** (hoặc bấm *Dùng vị trí trình duyệt*).

### Google Calendar (iCal — chỉ đọc)
1. Mở Google Calendar trên web → **Settings** (biểu tượng bánh răng).
2. Chọn lịch muốn hiển thị ở cột trái → **Integrate calendar**.
3. Copy **Secret address in iCal format** (link `.ics`).
4. Dán vào ô *Google Calendar iCal URL* trong trang **Settings** (hoặc thêm `GOOGLE_CALENDAR_ICAL_URL=...` vào file `.env`).

### Nhiệt độ CPU (tuỳ chọn)
Windows không cho đọc trực tiếp nhiệt độ CPU nếu không có driver cảm biến. Nếu muốn xem nhiệt độ CPU/GPU trên máy Intel/AMD:
1. Tải và chạy **LibreHardwareMonitor**.
2. Vào **Options → Remote Web Server → Run** (mặc định cổng `8085`).
3. Đảm bảo URL trong Settings là `http://127.0.0.1:8085/data.json`.
Nếu không chạy, dashboard hiển thị `--` thay vì bịa số.

### YouTube Player & Tìm kiếm
- Dán link video hoặc playlist bất kỳ trực tiếp trên thẻ nhạc (nút biểu tượng liên kết).
- Trình phát luôn mở hiển thị dạng khung video nổi (không giấu ẩn iframe).
- *(Tuỳ chọn)* Nếu muốn tìm kiếm video ngay trong hộp thoại Tìm kiếm, tạo **YouTube Data API v3 key** từ Google Cloud Console và nhập vào **Settings** (hoặc `YOUTUBE_API_KEY` trong `.env`).

---

## 4. AI Usage Monitor

### Antigravity (tự động)
Backend tự dò tiến trình `language_server` của Antigravity Desktop có `--csrf_token` và gọi RPC cục bộ `POST /exa.language_server_pb.LanguageServerService/RetrieveUserQuotaSummary` trên `127.0.0.1` mỗi 60 giây.
- **Lưu ý**: Đây là API nội bộ không chính thức, có thể đổi khi Antigravity cập nhật. Nếu Antigravity Desktop chưa mở, dashboard giữ snapshot gần nhất trong RAM kèm thông báo **"Mở Antigravity để cập nhật"**.
- Bấm vào chip **`XX% left`** ở góc dưới cột trái Home để mở popup Usage theo đúng giao diện Antigravity.
- Vào nút **Tùy chỉnh** (góc dưới phải) → bật **"Thay Máy lọc & Quạt bằng AI Usage"** để đưa 2 thẻ Usage ra ngay màn hình chính.

### Thêm model / provider khác
Vào trang **Usage → + Thêm model**, chọn loại, nhập key, bấm **Kiểm tra kết nối**, rồi **Lưu**:
- **OpenRouter** (`Live`): `GET /api/v1/key` & `/api/v1/credits`
- **DeepSeek** (`Live`): `GET https://api.deepseek.com/user/balance` (nhập thêm *mức đã nạp* để tính %)
- **OpenAI** (`Ước tính`): cần **Admin key** để gọi `/v1/organization/costs`
- **Anthropic** (`Ước tính`): cần **Admin key** để gọi `/v1/organizations/cost_report`
- **Custom JSON API** (`Live`): tuỳ chỉnh URL, header (`{{KEY}}`), đường dẫn JSON tới remaining/limit/reset
- **Manual** (`Nhập tay`): cho Gemini API hoặc gói chat web, tự đếm ngược và reset theo chu kỳ

---

## 5. Lưu ý bảo mật & Nút nguồn
- Server chỉ lắng nghe `127.0.0.1` và kiểm tra nghiêm ngặt `Host` và `Origin` cho cả HTTP lẫn WebSocket.
- Mọi thao tác thay đổi cấu hình, lịch, thiết bị Demo hoặc lệnh nguồn đều yêu cầu header `x-dashboard-token` (token phiên ngẫu nhiên tạo mỗi lần khởi động).
- Key API chỉ nằm ở backend (`.env`) và được che dạng `sk-…abcd` khi trả về UI.
- Các nút nguồn chỉ chạy đúng các lệnh cố định: `LockWorkStation`, `SetSuspendState 0,1,0`, `shutdown /s /t 15` (giữ nút 2 giây), `shutdown /a`.
- **Lưu ý Hibernate**: Nếu máy đang bật Hibernate (`powercfg /a`), nút **Ngủ** có thể đưa máy vào chế độ Ngủ đông thay vì Sleep. Settings sẽ tự phát hiện và cảnh báo.

---

## 6. Khắc phục lỗi thường gặp
| Vấn đề | Nguyên nhân / Cách xử lý |
|---|---|
| `Mở Antigravity để cập nhật` | Antigravity Desktop chưa chạy hoặc phiên bản hiện tại dùng tiến trình không mở `language_server --csrf_token`. |
| Nhiệt độ CPU hiện `--` | Chưa bật LibreHardwareMonitor Web Server ở `127.0.0.1:8085`. |
| Cột HDD không hiện | Máy không có ổ HDD vật lý (chỉ có SSD), hệ thống tự ẩn cột HDD. |
| Provider báo HTTP 429 | Đã vượt giới hạn gọi API — backend tự giãn chu kỳ (exponential backoff). |
| Cổng 4173 đang bận | Tắt tiến trình Node cũ đang chiếm cổng 4173 hoặc đổi biến môi trường `PORT`. |

---

## 7. Kiểm tra & Test
```bash
npm run typecheck
npm test
npm run build
```
