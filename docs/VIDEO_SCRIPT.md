# Kịch bản video demo ShipCheck (mục tiêu ~3:30, giới hạn < 5:00)

**Chuẩn bị:**
- Dùng Chrome, zoom 110%, đóng các tab khác. Đăng nhập site `one-atlas-hqog.atlassian.net`.
- Mở sẵn các tab: (1) Jira project Shipyard Mobile → Releases, (2) ShipCheck, (3) Rovo chat, (4) Confluence space EO.
- Công cụ quay: **Xbox Game Bar** (Win + G → nút Record) hoặc **OBS**. Thu tiếng bằng micro. Nếu ngại giọng, quay không tiếng rồi dùng công cụ text-to-speech đọc lời thoại bên dưới (ví dụ Clipchamp có sẵn trên Windows, mục "Text to speech").
- Không dùng nhạc có bản quyền (luật cấm). Clipchamp có nhạc miễn phí.

| # | Thời gian | Màn hình (anh làm gì) | Lời thoại (tiếng Anh) |
|---|---|---|---|
| 1 | 0:00–0:20 | Tab Jira → **Releases**, rê chuột qua version 2.4.0 | "Every release ends with the same question: are we actually ready to ship? The answer is scattered across Jira tickets and Confluence pages, and nobody turns it into a decision." |
| 2 | 0:20–0:35 | Bấm tab **ShipCheck** | "ShipCheck is a Forge app that turns that context into a readiness score from 0 to 100 and a clear Go, Go with risks, or No-go verdict." |
| 3 | 0:35–1:15 | Chỉ vào **60/100 NO-GO**, rồi khung **Top risks**, rồi bảng **Checks** | "Release 2.4.0 scores 60 out of 100 and it's a No-go. Why? One high-priority bug is still open, and that's a hard stop. Only 7 of 12 items are done, and there are no release notes yet. Every point is explained: seven deterministic checks, each weighted, each linked to the exact work items." |
| 4 | 1:15–1:30 | Bấm link **SHIP-8** trong bảng, cho thấy bug, rồi quay lại | "One click takes you straight to the blocker: a duplicate charge on payment retry. Nobody wants to ship that." |
| 5 | 1:30–1:50 | Bấm **Draft release notes**, cuộn qua đoạn markdown | "ShipCheck also drafts release notes from the completed work, grouped into features, improvements and fixes." |
| 6 | 1:50–2:15 | Gõ `EO` vào ô space key → bấm **Publish go/no-go page** → bấm link mở trang Confluence | "And it records the decision. One click publishes a go/no-go page to Confluence, with the score, every check and the linked work items, ready for the release meeting." |
| 7 | 2:15–3:00 | Tab Rovo → chọn **Release Captain** → gõ `Is release 2.4.0 of SHIP ready to ship?` → chờ trả lời → gõ tiếp `What should we fix first?` | "The same engine powers Release Captain, a Rovo agent. Ask it in plain language. The agent never guesses: it calls ShipCheck actions and explains the verdict, with the work item keys, and tells you what to fix first." |
| 8 | 3:00–3:20 | (Tuỳ chọn, nếu đã thử được MCP) Claude/Cursor gọi `get-release-readiness`. Nếu chưa: hiện file `manifest.yml` đoạn `rovo:mcp` | "Through the Atlassian MCP server, the same tools work inside Claude, Cursor or VS Code, so your coding agent can check readiness before it tags a release." |
| 9 | 3:20–3:35 | Quay lại tab ShipCheck, kéo xuống biểu đồ **Readiness trend** (nếu đã có từ 2 lần check trở lên) | "Every check is recorded, so teams see readiness trend toward release day. ShipCheck runs entirely on Atlassian: no external services, no data leaves your site. Ship with confidence." |

**Sau khi quay:**
1. Cắt phần thừa đầu/cuối (Clipchamp hoặc Photos).
2. Upload YouTube, tiêu đề: `ShipCheck - Release readiness for Jira (Codegeist 2026)`, chế độ **Public** (không chọn Unlisted hay Private).
3. Gửi link cho Claude.

**Mẹo:** trước khi quay, bấm **Re-check** 2 lần cách nhau vài phút để biểu đồ trend có điểm. Nếu muốn có cảnh "từ No-go thành Go", sau cảnh 9 có thể đóng SHIP-8 (chuyển sang Done) rồi Re-check để thấy điểm tăng. Cảnh này rất ấn tượng nếu còn thời gian.
