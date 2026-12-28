# 地圖轉換

[English](README.md) | **繁體中文**

把高德地圖的連結轉到 Google 地圖打開，或把 Google 地圖的連結轉到高德打開。

高德和 Google 在香港、澳門使用不同的座標系統，直接複製座標會偏差數百米。這個工具會讀取分享連結，在需要時修正座標，再給出另一個地圖的連結。

- 可以在網頁使用，也可以用捷徑從 iPhone 分享選單使用
- 可以打開 Google 地圖、Google 街景和高德駕車路線
- 運行在 Cloudflare Workers，不需要 API key

> 非官方專案，與高德、Google 無關。部分功能靠解析 Google 嵌入地圖頁，並非官方 API，可能隨時失效；使用前請自行確認符合相關服務條款。

## 使用方法

要先部署自己的網站，見[部署](#部署)。

### 網頁

1. 在高德或 Google 地圖打開一個地點，複製分享連結。
2. 打開你的網站，貼上連結，按「轉換」。
3. 選擇用 Google 地圖、街景或高德打開。

可以貼上整段分享文字，程式會自動找出連結。

### iPhone 捷徑

1. 用 Safari 打開你的網站，展開「加到 iPhone 分享選單」，按「下載捷徑」。
2. 打開下載好的檔案，加入捷徑。
3. 在地圖 app 按「分享」→「轉換地圖」，就會直接打開另一個地圖。

第一次使用時，要允許它連接網站和打開地圖 app。如果分享選單沒有「轉換地圖」，先複製連結，再直接執行捷徑。

捷徑會打開：

| 連結來自 | 打開 |
|---|---|
| Google 地圖 | 高德駕車路線 |
| 高德（內地地點） | Google 地圖 |
| 高德（其他地點） | Google 街景 |

### HTTP API

| 網址 | 返回 |
|---|---|
| `GET /api/resolve?text=…` | 地點資料和各個連結（JSON） |
| `GET /link?text=…` | 另一個地圖 app 的連結（純文字） |

`text` 是經過 URL 編碼的分享連結或文字：

```sh
curl -G https://你的網址/api/resolve \
  --data-urlencode "text=https://maps.google.com/?q=22.29372,114.17046"
```

每個 IP 每分鐘大約可以轉換 30 次。超出後，`/api/resolve` 返回 `429`；`/link` 返回網頁的網址，由網頁顯示原因。

## 部署

需要 Node.js 和 Cloudflare 帳號。產生捷徑還需要 macOS。

```sh
npm install
npx wrangler login     # 只需一次，會打開瀏覽器授權
npm run deploy         # 完成後會顯示網址
```

捷徑裡寫有你的網址，所以不在 repo 內。第一次部署後，以及每次更改網址後，都要重新產生；未產生之前，網頁上的下載按鈕不能使用。

```sh
python3 scripts/build-shortcut.py https://你的網址
npm run deploy
```

要更改限流，請修改 [wrangler.jsonc](wrangler.jsonc) 的 `ratelimits`。限流是約數，每個 Cloudflare 機房分開計算。

## 開發

```sh
npm run dev         # 在本機運行
npm test            # 不需要網絡的測試
npm run test:live   # 用真實連結檢查高德和 Google 有沒有改格式
```

有些 VPN 會把 www.google.com 指向保留地址，令 `npm run dev` 連不到 Google，部署後不受影響。

## 座標

| 地區 | 高德 | Google | 轉換 |
|---|---|---|---|
| 香港、澳門 | GCJ-02 | WGS-84 | 需要 |
| 內地 | GCJ-02 | 大多是 GCJ-02 | 不需要 |
| 台灣、海外 | WGS-84 | WGS-84 | 不需要 |

Google 在內地有部分地點用 WGS-84（例如深圳站），單靠座標分辨不到，會偏差數百米。

## 授權

- 程式碼：[MIT](LICENSE)
- `src/regions.js` 的地區邊界資料：© [OpenStreetMap contributors](https://www.openstreetmap.org/copyright)，已簡化，以 [ODbL 1.0](https://opendatacommons.org/licenses/odbl/1-0/) 授權，不屬於 MIT 範圍。
