# Map Convert

**English** | [繁體中文](README.zh-HK.md)

Open an Amap (高德地圖) link in Google Maps, or a Google Maps link in Amap.

Amap and Google Maps use different coordinate systems in Hong Kong and Macau, so copying coordinates from one to the other puts the pin hundreds of metres away. Map Convert reads a share link, corrects the coordinates where needed, and gives you links that open the same place in the other app.

- Works as a web page, and from the iPhone share sheet through a Shortcut
- Opens Google Maps, Google Street View and Amap driving directions
- Runs on Cloudflare Workers with no API keys
- The web page is in Traditional Chinese

> Unofficial project, not affiliated with Amap or Google. Some lookups parse Google's embedded map page, which is not an official API and may stop working at any time. Check that your use complies with the relevant terms of service.

## Usage

You need your own deployment first; see [Deploy](#deploy).

### Web page

1. In Amap or Google Maps, open a place and copy its share link.
2. Open your site, paste the link and tap **轉換** (Convert).
3. Choose where to open it: Google Maps, Street View or Amap.

You can paste the whole share message; the link is picked out of the text.

### iPhone Shortcut

1. Open your site in Safari, expand **加到 iPhone 分享選單** (Add to the iPhone share sheet) and tap **下載捷徑** (Download Shortcut).
2. Open the downloaded file and add the Shortcut.
3. In a map app, tap **Share**, then **轉換地圖**. The other map opens directly.

The first time you run it, allow it to connect to your site and open the map app. If it is missing from the share sheet, copy the link and run the Shortcut on its own.

What the Shortcut opens:

| Link from | Opens |
|---|---|
| Google Maps | Amap driving directions |
| Amap, mainland China | Google Maps |
| Amap, anywhere else | Google Street View |

### HTTP API

| Endpoint | Returns |
|---|---|
| `GET /api/resolve?text=…` | Place details and links, as JSON |
| `GET /link?text=…` | One link for the other map app, as plain text |

`text` is the URL-encoded share link or message:

```sh
curl -G https://YOUR_SITE/api/resolve \
  --data-urlencode "text=https://maps.google.com/?q=22.29372,114.17046"
```

Each IP address can make about 30 conversions a minute. Beyond that, `/api/resolve` returns `429`, and `/link` returns the address of the web page, which shows the error.

## Deploy

You need Node.js and a Cloudflare account. Building the Shortcut also needs macOS.

```sh
npm install
npx wrangler login     # once; opens a browser
npm run deploy         # prints your site's URL
```

The Shortcut contains your site's URL, so it is not in this repository. Build it after the first deployment, and again whenever the URL changes. Until you do, the download button on the page will not work.

```sh
python3 scripts/build-shortcut.py https://YOUR_SITE
npm run deploy
```

To change the rate limit, edit `ratelimits` in [wrangler.jsonc](wrangler.jsonc). Limits are approximate and counted separately in each Cloudflare location.

## Development

```sh
npm run dev         # run locally
npm test            # offline tests
npm run test:live   # check real links, in case Amap or Google changed their formats
```

Some VPNs resolve www.google.com to a reserved address, which stops `npm run dev` from reaching Google. Deployed sites are not affected.

## Coordinates

| Region | Amap | Google | Conversion |
|---|---|---|---|
| Hong Kong, Macau | GCJ-02 | WGS-84 | Needed |
| Mainland China | GCJ-02 | Mostly GCJ-02 | Not needed |
| Taiwan, elsewhere | WGS-84 | WGS-84 | Not needed |

Google uses WGS-84 for some places in mainland China, such as Shenzhen Railway Station. Coordinates alone cannot reveal which ones, so those results can be off by several hundred metres.

## License

- Code: [MIT](LICENSE)
- Region boundaries in `src/regions.js`: © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright), simplified, under the [ODbL 1.0](https://opendatacommons.org/licenses/odbl/1-0/). They are not covered by the MIT license.
