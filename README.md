# 地圖轉換

貼上高德或 Google 地圖的分享連結，在另一個地圖打開。運行在 Cloudflare Workers，不需要 API key。

非官方專案，與高德、Google 無關。部分功能靠解析 Google 嵌入地圖頁，並非官方 API，可能隨時失效；使用前請自行確認符合相關服務條款。

## 部署

```sh
npm install
npx wrangler login     # 只需一次，會打開瀏覽器授權
npm run deploy         # 完成後會顯示網址
```

第一次部署後，還要用得到的網址產生 iPhone 捷徑（見下文），否則網頁上的「下載捷徑」會失效。

之後改了程式，再執行一次 `npm run deploy` 就會更新。

## 網址

- `/`：網頁
- `/api/resolve?text=分享文字`：返回地點資料（JSON）
- `/link?text=分享文字`：返回對方地圖的網址（純文字），給 iPhone 捷徑使用

## iPhone 捷徑

網頁提供已簽署的捷徑 `public/convert-map.shortcut`。你的網址會寫死在裡面，所以這個檔案不在 repo 內，要自行產生（只能在 macOS 執行）。第一次部署後，以及每次更改網址後，都要執行：

```sh
python3 scripts/build-shortcut.py https://你的網址
npm run deploy
```

## 座標

| 地區 | 高德 | Google | 轉換 |
|---|---|---|---|
| 香港、澳門 | GCJ-02 | WGS-84 | 需要 |
| 內地 | GCJ-02 | 大多是 GCJ-02 | 不需要 |
| 台灣、海外 | WGS-84 | WGS-84 | 不需要 |

Google 在內地有部分地點用 WGS-84（例如深圳站），單靠座標分辨不到，會偏差數百米。

## 測試

```sh
npm test            # 不需要網絡
npm run test:live   # 用真實連結檢查高德和 Google 有沒有改格式
```

有些 VPN 會把 www.google.com 指向保留地址，令 `npm run dev` 連不到 Google，部署後不受影響。

## 授權

- 程式碼：[MIT](LICENSE)
- `src/regions.js` 的地區邊界資料：© [OpenStreetMap contributors](https://www.openstreetmap.org/copyright)，已簡化，以 [ODbL 1.0](https://opendatacommons.org/licenses/odbl/1-0/) 授權，不屬於 MIT 範圍。
