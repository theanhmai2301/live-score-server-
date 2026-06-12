# live-score-server

Backend bóng đá **provider-agnostic** — chuẩn hóa dữ liệu từ nhiều nhà cung cấp về **một Internal Data Model** duy nhất, đủ chi tiết cho ứng dụng kiểu Sofascore / FotMob / Flashscore. Android và iOS chỉ nói chuyện với Data Model này; đổi/thêm nhà cung cấp **không phải sửa client**.

> Trạng thái hiện tại: nền tảng + lát cắt **lineup / statistics / events cho trận đã qua** đã hoạt động đầu cuối, với 2 adapter thật (API-Football cho live/recent, Flashscore cho lịch sử). Các phần còn lại của spec đã có sẵn type trong Data Model và chỗ cắm provider — xem [Roadmap](#roadmap).

---

## 1. Yêu cầu & cài đặt

Máy chưa có Node. Cài Node LTS (≥ 20):

```powershell
winget install OpenJS.NodeJS.LTS
# mở terminal mới rồi kiểm tra:
node -v
```

Cài deps + cấu hình key:

```powershell
cd C:\Users\maing\vscode\project\live-score-server
npm install
Copy-Item .env.example .env   # .env đã điền sẵn 5 key bạn cung cấp
```

## 2. Chạy

```powershell
npm run dev      # dev server (hot reload) tại http://localhost:3000
# hoặc
npm run build; npm start

npm run probe    # chạy thử adapter, in ra dữ liệu đã chuẩn hóa (không cần server)
npm run typecheck
```

`npm run probe` lấy 1 trận đã kết thúc hôm nay (API-Football) + 1 trận lịch sử Arsenal 2-1 Everton 2023-24 (Flashscore) rồi in formation, grid của từng cầu thủ, possession/shots/xG, số sự kiện — để bạn thấy ngay output chuẩn hóa.

---

## 3. Kiến trúc

```
        Android / iOS                 ← chỉ thấy Internal Data Model (JSON ổn định)
             │  HTTP /v1/...
        ┌────▼─────────────┐
        │   API routes     │  src/api
        ├──────────────────┤
        │   Services       │  src/services   orchestration, ghép MatchDetail
        ├──────────────────┤
        │   Registry       │  src/providers/registry.ts
        │   (capability →  │  ── định tuyến qua config, đổi provider không sửa code khác
        │    provider)     │
        ├───────┬──────────┤
   ┌────▼──┐ ┌──▼────────┐ │
   │API-   │ │Flashscore │ │  src/providers/<name>/{client,mappers,index}
   │Football│ │(sportdb)  │ │  ── mỗi adapter map RAW → Internal Data Model
   └───────┘ └───────────┘ │
        │  raw JSON          │
   ┌────▼────────────────────▼─┐
   │  Internal Data Model      │  src/domain   ← nguồn sự thật duy nhất cho client
   └───────────────────────────┘
```

**Quy tắc vàng:** raw JSON của provider **không bao giờ** rời khỏi `src/providers/<name>/`. Mọi thứ ra ngoài đều là type trong `src/domain`.

### ID toàn cục
Client chỉ thấy id mờ dạng `"<provider>:<entity>:<nativeId>"`, ví dụ `api-football:match:1520718`, `flashscore:match:jXP8f29S`. Server giải mã ngược để biết phải gọi provider nào (`src/domain/ids.ts`). Nhờ vậy có thể trộn nguồn (live từ API-Football, lịch sử từ Flashscore) trong suốt với client.

---

## 4. API endpoints (v1)

| Method & path | Mô tả |
|---|---|
| `GET /health` | Trạng thái + quota từng provider |
| `GET /v1/matches?date=YYYY-MM-DD` | Trận theo ngày |
| `GET /v1/matches/live` | Trận đang đá |
| `GET /v1/matches/:id` | **MatchDetail đầy đủ** (summary + lineups + timeline + statistics + player stats) |
| `GET /v1/matches/:id/lineups` | Đội hình + formation + grid |
| `GET /v1/matches/:id/statistics` | Thống kê đội (possession, shots, xG…) |
| `GET /v1/matches/:id/player-statistics` | Thống kê từng cầu thủ |
| `GET /v1/matches/:id/timeline` | Dòng sự kiện (goal, card, sub, VAR…) |
| `GET /v1/leagues?country=england` | Danh sách giải theo quốc gia (Flashscore) |

Ví dụ:
```powershell
curl "http://localhost:3000/v1/matches?date=2026-06-11"
curl "http://localhost:3000/v1/matches/flashscore:match:jXP8f29S"
curl "http://localhost:3000/v1/matches/flashscore:match:jXP8f29S/lineups"
```

### Định dạng grid cho client vẽ sân
Mỗi cầu thủ đá chính có `grid: "row:col"` (row 1 = hàng thủ môn, tăng dần về phía khung thành đối phương; col tăng trái→phải):

```json
{ "playerId": "api-football:player:180917", "name": "Thiago Couto",
  "shirtNumber": 26, "positionCode": "G", "grid": "1:1" }
```
Helper `parseGrid()` trong `src/domain/lineup.ts` tách sẵn thành `{row, col}`. Formation 4-3-3 / 4-2-3-1 / 3-5-2 / 5-4-1 đều dựng được trực tiếp từ các grid này.

---

## 5. Đổi / thêm nhà cung cấp

1. **Đổi nguồn:** sửa `routing` trong `.env` (hoặc `src/config.ts`). Ví dụ cho lịch sử dùng provider khác:
   ```
   HISTORY_PROVIDER=anysport
   ```
   Registry tự chọn provider đầu tiên (theo thứ tự ưu tiên) có khai báo capability tương ứng. Không đụng tới service/route/client.

2. **Thêm provider mới:** tạo `src/providers/<name>/{types,mappers,index}.ts`, implement interface `FootballProvider` (`src/providers/types.ts`) — chỉ khai báo những `capabilities` bạn hỗ trợ — rồi đăng ký 1 dòng trong `src/providers/registry.ts`. Mapper chịu trách nhiệm biến raw → Internal Data Model.

---

## 6. Nhà cung cấp đã tích hợp (đã verify thực tế)

| Provider | Vai trò | Lineup (grid) | Stats + xG | Events | Lịch sử |
|---|---|:--:|:--:|:--:|:--:|
| **API-Football** v3 | live / recent (primary) | ✅ | ✅ | ✅ | ❌ Free chỉ hôm nay ±1 |
| **Flashscore** (sportdb.dev) | trận lịch sử + giải | ✅ | ✅ (xG) | ✅ | ✅ nhiều mùa |
| football-data.org | (chỗ cắm sẵn) metadata | — | — | — | ✅ |
| FootyStats | (chỗ cắm sẵn) xG sâu | — | — | — | ✅ |
| anysport.io | (chỗ cắm sẵn) | — | — | — | ✅ |

> **Lưu ý quota:** API-Football Free = **100 request/ngày**. Cache in-memory + single-flight (`src/util/cache.ts`) giảm mạnh số lần gọi: nhiều client xem cùng 1 trận live chỉ tạo 1 request upstream.

---

## 7. Roadmap (map với spec đầy đủ)

Internal Data Model đã định nghĩa type cho **toàn bộ** spec; phần chưa nối provider:

- [x] Match detail: lineup (grid), statistics (xG), events, player stats — **xong** (API-Football + Flashscore)
- [x] Live score / live matches — xong (API-Football)
- [x] Danh sách giải theo quốc gia — xong (Flashscore)
- [x] Standings / Top scorers / assists / yellow / red — **xong** (API-Football 2022-2024 + football-data.org current).
- [x] Duyệt trận lịch sử theo giải/mùa — **xong** (Flashscore, mọi mùa).
- [x] Team profile (squad, coach, venue) — **xong** (API-Football + football-data.org).
- [x] Player profile + tiểu sử (transfers, trophies, season stats) — **xong** (API-Football).
- [ ] Team honors (cúp đội) — chưa provider free nào trả trực tiếp.
- [ ] Cross-provider entity resolution (gộp 1 trận từ nhiều nguồn) — id scheme đã chuẩn bị.
- [ ] WebSocket/SSE đẩy live thay vì poll.
- Toàn bộ endpoint: xem **`api.md`**.

---

## 8. Cấu trúc thư mục

```
src/
  domain/        Internal Data Model (ids, enums, match, lineup, event, statistics, team, player, league…)
  providers/
    types.ts     interface FootballProvider + Capability
    http.ts      HTTP client dùng chung (timeout, retry, cache, single-flight)
    registry.ts  định tuyến capability → provider
    api-football/  client + mappers + provider (primary: live/recent)
    flashscore/    client + mappers + provider (historical)
  services/      match.service, league.service (orchestration)
  api/           routes + error mapping
  config.ts      đọc .env, bảng routing
  index.ts       bootstrap Fastify
scripts/
  probe-providers.ts   demo đầu cuối dữ liệu đã chuẩn hóa
```

---

## 9. Deploy lên máy thật (production)

API thật đã verify sống (2026-06-12): API-Football 100 req/ngày, football-data, Flashscore, AnySport, FootyStats — link + key thật nằm sẵn trong `.env`.

### Bước chạy production
```bash
# 1) Cài Node LTS (>=20) trên máy đích
#    Windows: winget install OpenJS.NodeJS.LTS   |   Ubuntu: nvm install --lts

# 2) Lấy mã nguồn + cài deps + build
npm ci                 # hoặc npm install
cp .env.example .env   # rồi điền KEY THẬT (đã có sẵn key của bạn)
npm run build          # ra dist/

# 3) Chạy (chọn 1 trong 3)
npm start                      # = node dist/src/index.js  (đơn giản)
pm2 start ecosystem.config.cjs # giữ sống + tự restart + chạy khi boot  (khuyến nghị)
#   pm2 save && pm2 startup
```
Server lắng nghe `0.0.0.0:3000` (đổi qua `.env`: `PORT`, `HOST`). Mở firewall cổng đó nếu app gọi qua mạng/Internet.

### Khuyến nghị production
- **Giữ `CACHE_PERSIST=true`** — cache `.cache/http-cache.json` sống sót restart, giảm mạnh số request lên API (xem [§7 evaluation 1000 user] trong chat).
- **1 instance** (PM2 fork). Muốn scale nhiều instance → chuyển cache sang **Redis** trước (cache hiện in-process + đĩa local).
- **Reverse proxy + HTTPS**: đặt Nginx/Caddy (hoặc Cloudflare) trước, bật cache-header để CDN gánh traffic tĩnh.
- **Nâng key trả phí** nếu nhiều user dùng dữ liệu đa dạng (gói Free API-Football = 100/ngày là trần thật, không phải server).
- **Health check** cho load balancer / uptime monitor: `GET /health`.

### Chỉ deploy bản build (không kèm devDeps)
```bash
npm run build
npm prune --omit=dev    # bỏ tsx/typescript/autocannon, chỉ giữ fastify/cors/dotenv
node dist/src/index.js
```
