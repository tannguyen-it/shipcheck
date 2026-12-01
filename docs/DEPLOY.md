# Deploy ShipCheck (Windows, about 20 minutes the first time)

## 0. Tài khoản (làm một lần)
1. Đăng ký Codegeist: https://codegeist2026.devpost.com/ → **Join hackathon**.
2. Tạo tài khoản Atlassian nếu chưa có, rồi tạo API token: https://id.atlassian.com/manage-profile/security/api-tokens
3. Cài Node.js 22 LTS: https://nodejs.org (chọn "LTS", bấm Next đến hết).

## 1. Đăng nhập Forge và tạo dev site
Mở **PowerShell** trong thư mục `shipcheck`:

```powershell
npm install -g @forge/cli
forge login                     # nhập email + API token
forge site provision            # tạo site dev miễn phí (Jira, Confluence, Rovo) — ghi lại địa chỉ *.atlassian.net
npm install
forge register shipcheck        # ghi app id thật vào manifest.yml
```

## 2. Deploy và cài
```powershell
forge deploy
forge install --site TEN-SITE.atlassian.net --product jira
forge install --site TEN-SITE.atlassian.net --product confluence
```
Nếu Forge hỏi về Rovo/MCP thì chọn đồng ý (Yes).

## 3. Tạo dữ liệu demo
```powershell
$env:SITE="https://TEN-SITE.atlassian.net"
$env:FORGE_EMAIL="email-cua-anh"
$env:FORGE_API_TOKEN="token-cua-anh"
node scripts/seed-demo.mjs
```
Sau đó mở Jira, vào project **SHIP** và bấm **ShipCheck** ở thanh bên. Rovo: mở chat Rovo, chọn agent **Release Captain**.

## 4. Link cài đặt cho giám khảo (bắt buộc khi nộp)
```powershell
forge deploy -e production
```
Vào https://developer.atlassian.com/console/myapps/ → ShipCheck → **Distribution** → bật sharing → copy **Installation link**.

## Cách khác: để Claude deploy từ cloud
Thêm `*.atlassian.com`, `*.atlassian.net`, `*.atlassian-dev.net` vào Allowed domains của môi trường cloud, và đặt
biến môi trường `FORGE_EMAIL` + `FORGE_API_TOKEN`. Khi đó Claude chạy toàn bộ các bước 1–4 (trừ bước tạo token).
