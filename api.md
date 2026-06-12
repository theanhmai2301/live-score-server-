# live-score-server — API reference

Tài liệu để gắn vào app Android/iOS. Mọi endpoint là **HTTP GET**, trả **JSON**, đã chuẩn hóa qua Internal Data Model (không phụ thuộc cấu trúc provider gốc).

- **Base URL (local):** `http://localhost:3000`
- **Versioned:** mọi route dữ liệu nằm dưới `/v1`.

---

## 0. Hai khái niệm bắt buộc nắm

### a) `id` toàn cục
Mọi entity có `id` dạng `"<provider>:<entity>:<nativeId>"`, ví dụ:
`api-football:match:1520718`, `flashscore:match:jXP8f29S`, `football-data-org:league:2021`, `api-football:team:42`, `api-football:player:1100`.

**Luồng app:** lấy danh sách → nhặt `id` → gọi endpoint chi tiết với `id` đó. App **không cần** biết provider; server tự định tuyến theo `id`.

### b) Cửa sổ mùa giải theo provider (lý do data có/không về)
| Provider (tiền tố id) | Mùa phủ | Ghi chú |
|---|---|---|
| `football-data-org` | **mùa hiện tại** | sạch, có sẵn 13 giải lớn; mùa cũ → trả `null`/404 |
| `api-football` | **2022, 2023, 2024** | giàu nhất (đủ 4 leaderboard, tiểu sử cầu thủ); mùa hiện tại → trả `null` |
| `flashscore` | **mọi mùa** | lineup/stats/timeline + duyệt trận lịch sử; không có leaderboard |

→ Chọn `id` đúng provider theo mùa cần. Nếu trả `null`/404 “check season/provider window” = sai cửa sổ mùa, **không phải lỗi**.

---

## 1. Bảng tổng hợp toàn bộ endpoint

| # | Method & Path | Tham số | Trả về |
|---|---|---|---|
| 1 | `/health` | — | Trạng thái + quota từng provider |
| 2 | `/v1/matches?date=YYYY-MM-DD` | `date` | Danh sách trận theo ngày (API-Football: hôm nay ±1) |
| 3 | `/v1/matches/live` | — | Trận đang đá |
| 4 | `/v1/matches/:id` | `id` | **Chi tiết đầy đủ 1 trận** (summary+lineups+timeline+statistics+playerStats) |
| 5 | `/v1/matches/:id/lineups` | `id` | Đội hình + formation + grid |
| 6 | `/v1/matches/:id/statistics` | `id` | Thống kê đội (xG, possession, shots…) |
| 7 | `/v1/matches/:id/player-statistics` | `id` | Thống kê từng cầu thủ |
| 8 | `/v1/matches/:id/timeline` | `id` | Diễn biến (goal/card/sub/VAR) |
| 9 | `/v1/leagues?provider=&country=&search=` | tùy chọn | Danh sách giải |
| 10 | `/v1/leagues/:id/standings?season=` | `id`,`season?` | **Bảng xếp hạng** |
| 11 | `/v1/leagues/:id/top-scorers?season=` | `id`,`season?` | **Vua phá lưới** |
| 12 | `/v1/leagues/:id/top-assists?season=` | `id`,`season?` | **Top kiến tạo** |
| 13 | `/v1/leagues/:id/top-yellow-cards?season=` | `id`,`season?` | **Top thẻ vàng** |
| 14 | `/v1/leagues/:id/top-red-cards?season=` | `id`,`season?` | **Top thẻ đỏ** |
| 15 | `/v1/leagues/:id/matches?season=` | `id`,`season?` | **Duyệt trận của giải/mùa** → lấy match id |
| 16 | `/v1/teams/:id` | `id` | **Hồ sơ đội** (squad, coach, venue…) |
| 17 | `/v1/players/:id?season=` | `id`,`season?` | **Hồ sơ + tiểu sử cầu thủ** |

> `:id` chứa dấu `:` (hợp lệ trong path). Không còn chứa `/`. Khi nhúng vào URL có thể URL-encode cho an toàn.

---

## 2. Trận đấu

### 2.1 Danh sách theo ngày / live — `#2`, `#3`
`GET /v1/matches?date=2026-06-11` → `{ "date": "...", "matches": [Match] }`
`GET /v1/matches/live` → `{ "matches": [Match] }`

**Match:**
```jsonc
{
  "id": "api-football:match:1520718",
  "league": { "id": "...", "name": "Serie B", "logo": "...", "season": "2026" },
  "round": { "name": "Regular Season - 11" },
  "status": { "phase": "finished", "detail": "FT", "raw": "FT" },  // phase: scheduled|live|paused|finished|postponed|cancelled|abandoned
  "kickoff": "2026-06-11T00:30:00+00:00",
  "clock": { "minute": 90, "injuryTime": 4 },                      // null khi không live
  "venue": { "name": "Ilha do Retiro", "city": null, "capacity": null },
  "referee": { "name": "Afro Rocha...", "nationality": "Brazil" },
  "home": { "id": "...", "name": "Sport Recife", "shortName": null, "logo": "...", "winner": null },
  "away": { "id": "...", "name": "Athletic Club", "logo": "...", "winner": null },
  "score": {
    "current": { "home": 1, "away": 1 },
    "halftime": { "home": 0, "away": 1 }, "fulltime": { "home": 1, "away": 1 },
    "extratime": null, "penalty": null
  }
}
```

### 2.2 Chi tiết đầy đủ — `#4`
`GET /v1/matches/{id}` → `{ match, lineups, timeline, statistics, playerStatistics }` (mục nào provider không có = `null`).

### 2.3 Lineups — `#5`  (để vẽ sân)
```jsonc
{
  "matchId": "...", "confirmed": true,
  "home": {
    "team": { "id": "...", "name": "Arsenal", "logo": "..." },
    "formation": "4-3-3",
    "coach": { "name": "Arteta M." },
    "startXI": [
      { "playerId": "...", "name": "Raya D.", "shirtNumber": 22, "positionCode": "G", "position": "goalkeeper", "grid": "1:1", "captain": false },
      { "playerId": "...", "name": "White B.", "shirtNumber": 4, "positionCode": "D", "grid": "2:1" }
    ],
    "substitutes": [ /* grid = null */ ]
  },
  "away": { /* ... */ }
}
```
`grid = "row:col"` — row 1 = hàng thủ môn, tăng dần về phía khung thành đối phương; col trái→phải.

### 2.4 Statistics — `#6`
```jsonc
{ "matchId": "...",
  "home": { "possessionPct": 69, "shotsTotal": 26, "shotsOnTarget": 5, "shotsOffTarget": 7,
            "corners": 8, "offsides": 2, "fouls": 8, "yellowCards": 4, "redCards": null,
            "saves": 1, "passesTotal": 650, "passAccuracyPct": 88, "xg": 3.12 },
  "away": { /* ... */ } }
```

### 2.5 Player statistics — `#7`
```jsonc
{ "matchId": "...",
  "home": [ { "player": {"id":"...","name":"..."}, "teamId":"...", "minutes":90, "rating":7.3,
              "goals":1, "assists":0, "shotsTotal":3, "passesTotal":25, "tackles":2,
              "yellowCards":0, "redCards":0, "captain":false, "substitute":false } ],
  "away": [ /* ... */ ] }
```

### 2.6 Timeline — `#8`
```jsonc
{ "matchId": "...", "events": [
  { "type":"goal", "minute":43, "extraMinute":null, "side":"home",
    "player":{"id":"...","name":"Tomiyasu T."}, "assist":{"name":"Odegaard M."} },
  { "type":"substitution", "minute":59, "side":"home",
    "player":{"name":"Zinchenko O."}, "playerOff":{"name":"Gabriel"} },   // player = vào, playerOff = ra
  { "type":"yellow_card", "minute":39, "side":"home", "player":{"name":"Partey T."} }
]}
// type: goal|own_goal|penalty_goal|missed_penalty|yellow_card|red_card|second_yellow|substitution|var|...
```

---

## 3. Giải đấu

### 3.1 Danh sách giải — `#9`
- `GET /v1/leagues` → mặc định **football-data.org** (13 giải lớn, mùa hiện tại, id dùng được ngay cho standings/scorers).
- `GET /v1/leagues?provider=api-football&search=premier` → nguồn API-Football (id cho mùa 2022-2024).
- `GET /v1/leagues?provider=flashscore&country=england` → nguồn Flashscore (id để **duyệt trận lịch sử**).

Trả `{ "count": n, "leagues": [League] }`, mỗi League: `{ id, name, type, logo, country:{name,code,flag}, seasons? }`.

### 3.2 Bảng xếp hạng — `#10`
`GET /v1/leagues/{leagueId}/standings?season=2023`
```jsonc
{ "league": { "id":"...", "name":"Premier League", "season":"2023" },
  "tables": [ [   // mảng bảng (giải cúp có nhiều bảng); giải vô địch QG có 1 bảng
    { "rank":1, "team":{"id":"...","name":"Manchester City","logo":"..."},
      "points":91, "played":38, "win":28, "draw":7, "lose":3,
      "goalsFor":96, "goalsAgainst":34, "goalDiff":62,
      "form":["W","W","W","W","W"], "description":"Champions League", "group":null }
  ] ] }
```
- football-data id (vd `football-data-org:league:2021`) → mùa hiện tại.
- API-Football id (vd `api-football:league:39`) → `season=2022|2023|2024`.
- Flashscore id → mọi mùa (chưa bật ở bản này).

### 3.3 Leaderboards — `#11`–`#14`
`GET /v1/leagues/{leagueId}/top-scorers?season=2023` (tương tự top-assists / top-yellow-cards / top-red-cards)
```jsonc
{ "league": { "id":"...", "name":"Premier League", "season":"2023" },
  "kind": "scorers",
  "entries": [
    { "rank":1, "player":{"id":"...","name":"E. Haaland","photo":"..."},
      "team":{"id":"...","name":"Manchester City","logo":"..."}, "value":27 }
  ] }
```
- **API-Football** (`season=2022-2024`): đủ cả 4 bảng.
- **football-data.org** (hiện tại): chỉ **top-scorers** và **top-assists** (không có thẻ).

### 3.4 Duyệt trận của giải/mùa — `#15`
`GET /v1/leagues/{leagueId}/matches?season=2023-2024` → `{ "count": n, "matches": [Match] }`
- **Flashscore id** (vd `flashscore:league:england:198~premier-league:dYlOSQOD`): mọi mùa lịch sử; `season` dạng `"2023-2024"`. Trả `match.id` = `flashscore:match:...` → mở chi tiết ở `#4`.
- **football-data id**: mùa hiện tại; **API-Football id**: `season=2022-2024` (dạng `"2023"`).

> Đây là cầu nối để app mở chi tiết (lineup/stats) các **trận đã qua**: duyệt giải → lấy match id → gọi `/v1/matches/{id}`.

---

## 4. Đội bóng — `#16`
`GET /v1/teams/{teamId}` (vd `api-football:team:42`, `football-data-org:team:57`)
```jsonc
{
  "team": {
    "id":"...", "name":"Arsenal", "code":"ARS", "logo":"...",
    "country": { "name":"England" }, "founded": 1886, "national": false,
    "venue": { "name":"Emirates Stadium", "city":"London", "capacity":60383, "surface":"grass" },
    "coach": { "id":"...", "name":"Mikel Arteta", "nationality":{"name":"Spain"} }
  },
  "squad": [
    { "player": { "id":"...", "fullName":"Bukayo Saka", "position":"forward" }, "shirtNumber": 7 }
  ],
  "form": [], "statistics": null, "honors": [],   // honors trống: không provider free nào trả trực tiếp
  "recentResultIds": [], "upcomingFixtureIds": [],
  "sources": ["football-data-org", "api-football"]   // ← đã bổ sung sân từ API-Football
}
```

### 4.1 Tự động bổ sung sân vận động (enrichment, tối ưu quota)
football-data có sẵn **logo + HLV + tên sân** nhưng thiếu **sức chứa/thành phố/ảnh sân**. Endpoint tự bù theo hướng **ít request nhất**:
1. Lấy từ provider sở hữu `id` (cache trước).
2. Nếu thiếu (logo null **hoặc** sân chưa có sức chứa) → gọi **đúng 1 request** `searchTeams` của provider khác (API-Football `/teams?search=` trả luôn team + venue), **khớp theo năm thành lập** (`founded` — khóa an toàn) → gộp sân/logo.
3. Thử hết không có → trả nguyên dữ liệu owner.

Tối ưu so với lấy hồ sơ đầy đủ (vốn tốn 3 request): chỉ **1 request**, **chỉ khi thiếu**, **cache lâu** (đội ít đổi). `sources` cho biết đã gộp từ đâu.

---

## 5. Cầu thủ — `#17`
`GET /v1/players/{playerId}?season=2023` (vd `api-football:player:1100`)
```jsonc
{
  "profile": {
    "id":"...", "fullName":"Erling Braut Haaland", "displayName":"E. Haaland",
    "nationality":{"name":"Norway"}, "birthDate":"2000-07-21", "age":25,
    "heightCm":195, "weightKg":88, "preferredFoot":"unknown", "position":"forward",
    "photo":"...", "currentTeam":{"id":"...","name":"Manchester City","logo":"..."}
  },
  "biography": {
    "transfers": [ { "date":"2022-07-01", "from":{"name":"Borussia Dortmund"}, "to":{"name":"Manchester City"}, "fee":"€ 75M" } ],
    "careerHistory": [ { "team":{"name":"Manchester City"}, "from":"2022-07-01", "loan":false } ],
    "awards": [ { "name":"Premier League", "season":"2023/2024" } ],
    "totals": { "appearances":null, "goals":44, "assists":7, "yellowCards":2, "redCards":0 },
    "statsBySeason": [ { "season":"2023", "team":{"name":"Manchester City"}, "league":{"name":"Premier League"}, "appearances":32, "goals":27, "assists":5, "rating":7.36 } ]
  }
}
```
- **API-Football** (`api-football:player:...`, `season=2022-2024`): đầy đủ (transfers, awards, stats theo mùa).
- **football-data** (`football-data-org:player:...`): bản thân chỉ có profile cơ bản (không ảnh, biography rỗng)…

### 5.1 Tự động bổ sung đa nguồn (enrichment) — KHÔNG trả rỗng
Endpoint cầu thủ tự **gộp dữ liệu từ provider khác** để không trả về rỗng:
1. Lấy từ provider sở hữu `id` (đọc cache trước).
2. Nếu **thiếu ảnh hoặc tiểu sử**, tự tra cứu các provider khác **theo tên + ngày sinh (DOB)** → khớp chính xác bằng DOB (không đoán bừa) → lấy ảnh + tiểu sử → **gộp lại**.
3. Chỉ khi **thử hết** mà không nguồn nào có thì mới trả phần tối thiểu.

Kết quả có thêm trường `sources` cho biết đã gộp từ đâu:
```jsonc
{ "profile": { "fullName":"Erling Haaland", "photo":"https://media.api-sports.io/...1100.png", "currentTeam":{"name":"Manchester City"}, "heightCm":195 },
  "biography": { "transfers":[…4…], "awards":[…23…], "statsBySeason":[…10…] },
  "sources": ["football-data-org", "api-football"] }   // ← đã bổ sung ảnh+bio từ API-Football
```
> Ví dụ thật: `GET /v1/players/football-data-org:player:38101` (Haaland) — bản thân football-data **rỗng ảnh+bio**, sau enrichment có đủ ảnh, Man City, 195cm, 4 transfers, 23 awards, 10 mùa.
> **Lưu ý quota:** enrichment gọi thêm API-Football (gói Free **100 req/ngày**) — đã cache + early-exit theo DOB để tiết kiệm; production nên dùng key trả phí hoặc cache bền (Redis/disk).

---

## 6. Lỗi & quy ước
- 400 `BAD_ID` / `BAD_DATE`: tham số sai.
- 404 `NOT_FOUND`: không có dữ liệu (vd sai cửa sổ mùa).
- 501 `NOT_IMPLEMENTED`: chưa có provider cho capability.
- 502/504 `PROVIDER_ERROR`: provider gốc lỗi/timeout.
Body lỗi: `{ "error": { "code": "...", "message": "..." } }`.

---

## 7. Luồng gợi ý cho app
1. **Trang chủ / Live:** `#3` `/v1/matches/live` hoặc `#2` theo ngày → list → mở `#4`.
2. **Theo giải (mùa hiện tại):** `#9` `/v1/leagues` → chọn giải (id football-data) → `#10` standings, `#11/#12` scorers/assists.
3. **Lịch sử (trận đã qua):** `#9` `?provider=flashscore&country=` → `#15` `/matches?season=2023-2024` → match id → `#4` chi tiết (lineup/stats/timeline).
4. **Thống kê sâu mùa 2022-2024:** `#9` `?provider=api-football` → `#10`–`#14` (đủ 4 leaderboard) với `season=2023`.
5. **Đội / cầu thủ:** từ bất kỳ id đội/cầu thủ trong response → `#16` / `#17`.
