import test from 'node:test'
import assert from 'node:assert/strict'
import { gcjToWgs, regionOf, regionOfGoogle, wgsToGcj } from '../src/coords.js'
import worker from '../src/index.js'
import { counterpart, findLink, linksFor, parseAmap, parseEmbed, parseGoogle, resolve } from '../src/resolve.js'

const metres = (a, b) => Math.hypot((a.lat - b.lat) * 111320, (a.lng - b.lng) * 111320 * Math.cos(a.lat * Math.PI / 180))
const near = (a, b, m) => assert.ok(metres(a, b) < m, `相差 ${metres(a, b).toFixed(1)} 米`)
const noNetwork = () => { throw new Error('不應連網') }

// 預期值來自高德 uri.amap.com/marker?coordinate=wgs84 的實際轉換結果
const AMAP_REFERENCE = [
  ['香港', 22.2935, 114.1702, 22.290754665799, 114.17516248915],
  ['澳門', 22.1975, 113.5409, 22.194566786025, 113.546009657119],
  ['深圳', 22.5431, 114.0596, 22.540385742188, 114.064715983073],
  ['北京', 39.9075, 116.3913, 39.908900553386, 116.39754014757],
]
for (const [name, lat, lng, gLat, gLng] of AMAP_REFERENCE) {
  test(`座標轉換與高德一致：${name}`, () => {
    near(wgsToGcj({ lat, lng }), { lat: gLat, lng: gLng }, 1)
    near(gcjToWgs({ lat: gLat, lng: gLng }), { lat, lng }, 1)
  })
}

test('地區判斷', () => {
  const cases = { hk: [22.2937, 114.1704], mo: [22.1974, 113.5409], cn: [22.5344, 114.1121], other: [25.0336, 121.5645] }
  for (const [region, [lat, lng]] of Object.entries(cases)) assert.equal(regionOf({ lat, lng }), region)
  assert.equal(regionOf({ lat: 35.6586, lng: 139.7454 }), 'other')
  assert.equal(regionOfGoogle({ lat: 22.2937, lng: 114.1704 }).ambiguous, false)
})

test('從分享文字取出連結，並拒絕其他網站', () => {
  assert.equal(findLink('【香港文化中心】梳士巴利道10號 https://surl.amap.com/abc123，').href, 'https://surl.amap.com/abc123')
  assert.equal(findLink('香港文化中心\nhttps://maps.app.goo.gl/XyZ?g_st=ic').hostname, 'maps.app.goo.gl')
  for (const bad of ['', '沒有連結', 'https://example.com/?x=https://surl.amap.com/a', 'https://amap.com.evil.com/', 'https://evilgoogle.com/maps', 'http://127.0.0.1/']) {
    assert.equal(findLink(bad), null, bad)
  }
})

test('高德連結格式', () => {
  const p = (u) => parseAmap(new URL(u))
  assert.deepEqual(p('http://wb.amap.com/?p=B022F00F44%2C30.002582%2C117.989956%2C%E5%AE%8F%E6%9D%91%2C%E5%AE%8F%E6%9D%91%E8%A1%97&src=pc_share'),
    { at: { lat: 30.002582, lng: 117.989956 }, name: '宏村', address: '宏村街' })
  assert.equal(p('https://wb.amap.com/?q=31.2228%2C121.4684%2C%E5%B7%A8%E9%B9%BF%E8%B7%AF').name, '巨鹿路')
  assert.deepEqual(p('https://static5.gaode.com/a.html?schema=' + encodeURIComponent('amapuri://route/plan?slat=1&slon=2&dlat=31.21&dlon=121.37&dname=酒店&t=2')).at, { lat: 31.21, lng: 121.37 })
  assert.deepEqual(p('https://uri.amap.com/marker?position=114.1,22.3&name=A'), { at: { lat: 22.3, lng: 114.1 }, name: 'A' })
  assert.equal(p('https://surl.amap.com/abc'), null)
})

test('Google 連結格式', () => {
  const g = (u) => parseGoogle(new URL(u))
  // 圖釘座標優先於 @ 畫面中心
  const place = g('https://www.google.co.kr/maps/place/Starbucks/@22.3129764,114.0408852,17z/data=!4m6!3m5!1s0x3403fd34d1bf2575:0xf9264cc616601e3e!8m2!3d22.3129764!4d114.04304!16s')
  assert.deepEqual(place.at, { lat: 22.3129764, lng: 114.04304 })
  // 只有畫面中心時不可當成地點座標
  const viewOnly = g('https://www.google.com/maps/place/ABC/@22.31,114.04,17z/data=!4m2!3m1!1s0x3403fd34d1bf2575:0xf9264cc616601e3e')
  assert.equal(viewOnly.at, null)
  assert.equal(viewOnly.cid, '17953121378221694526')
  assert.equal(g('https://maps.google.com/?q=HK+Cultural+Centre&ftid=0x340400f3b16783a7:0xda44b020c9d402c9').cid, '15727889453556171465')
  assert.deepEqual(g('https://maps.google.com/?q=22.2937,114.1704').at, { lat: 22.2937, lng: 114.1704 })
  assert.deepEqual(g('https://www.google.com/maps/search/22.2937,+114.1704?entry=tts').at, { lat: 22.2937, lng: 114.1704 })
  assert.deepEqual(g('https://www.google.com/maps/@22.2937,114.1704,3a,75y,90t/data=!3m6').at, { lat: 22.2937, lng: 114.1704 })
  assert.deepEqual(g('https://www.google.com/maps/dir/A/B/@22,114,12z/data=!4m14!4m13!1m5!1m1!1s0x1:0x2!2m2!1d114.1!2d22.1!1m5!1m1!1s0x3:0x4!2m2!1d114.2!2d22.2').at, { lat: 22.2, lng: 114.2 })
})

test('讀取 Google 嵌入地圖頁', () => {
  const html = 'x,null,[["0x340400f3b16783a7:0xda44b020c9d402c9","香港文化中心 10 Salisbury Rd, 香港",[22.2938496,114.1703232],"15727889453556171465"],"香港文化中心",["10 Salisbury Rd","香港"],4.3'
  assert.deepEqual(parseEmbed(html), { at: { lat: 22.2938496, lng: 114.1703232 }, name: '香港文化中心', address: '10 Salisbury Rd 香港' })
  assert.equal(parseEmbed('<html>沒有</html>'), null)
})

test('香港：高德 → Google 街景要轉換座標', async () => {
  const r = await resolve('https://wb.amap.com/?p=B1,22.290975,114.175422,香港文化中心,梳士巴利道', noNetwork)
  near(r.google, { lat: 22.29372, lng: 114.17046 }, 5)
  assert.match(counterpart(r), /^comgooglemaps:\/\/\?center=22\.2937\d*,114\.1704\d*&mapmode=streetview$/)
})

test('香港：Google → 高德要轉換座標', async () => {
  const r = await resolve('https://maps.google.com/?q=22.29372,114.17046', noNetwork)
  near(r.amap, { lat: 22.290975, lng: 114.175422 }, 5)
  assert.match(counterpart(r), /^iosamap:\/\/path\?/)
})

test('內地和台灣不轉換座標；內地改開 Google 地圖', async () => {
  const cn = await resolve('https://wb.amap.com/?p=B1,39.90872,116.39748,天安門,', noNetwork)
  assert.deepEqual(cn.google, cn.amap)
  assert.equal(counterpart(cn), 'comgooglemaps://?q=39.90872,116.39748&center=39.90872,116.39748&zoom=17')
  const tw = await resolve('https://maps.google.com/?q=25.0336,121.5645', noNetwork)
  assert.deepEqual(tw.google, tw.amap)
})

test('深圳邊界的地點靠地址判斷地區', async () => {
  // 內地地點的 GCJ-02 座標剛好落在香港範圍內
  const at = { lat: 22.5318, lng: 114.1172 }
  assert.deepEqual(regionOfGoogle(at), { region: 'hk', ambiguous: true })
  const embed = `[["0x1:0x2","口岸",[${at.lat},${at.lng}],"2"],"口岸",["中國","广东省深圳市"]`
  const r = await resolve(`https://www.google.com/maps/place/X/data=!1s0x1:0x2!8m2!3d${at.lat}!4d${at.lng}`, async () => new Response(embed))
  assert.equal(r.region, 'cn')
  assert.deepEqual(r.amap, r.google)
})

test('跳轉到其他網站時停止', async () => {
  const calls = []
  const evil = async (u) => { calls.push(u); return new Response(null, { status: 302, headers: { location: 'http://127.0.0.1/admin' } }) }
  await assert.rejects(resolve('https://surl.amap.com/a', evil), /找不到地點/)
  assert.deepEqual(calls, ['https://surl.amap.com/a'])
})

test('名稱含特殊字元時網址仍然正確', () => {
  const l = linksFor({ amap: { lat: 1, lng: 2 }, google: { lat: 1, lng: 2 }, name: 'A&B, #1 店' })
  assert.equal(new URL(l.amapApp).searchParams.get('dname'), 'A&B, #1 店')
  assert.equal(new URL(l.amapWeb).searchParams.get('to').split(',').length, 3)
})

test('用 ID 查不到時改用地名，並提示核對', async () => {
  const embed = '[["0x1:0x2","某地 香港",[22.3,114.17],"2"],"某地",["香港"]'
  const r = await resolve('https://maps.google.com/?q=某地&ftid=0x1:0x2',
    async (u) => new Response(u.includes('cid=') ? '' : embed))
  assert.equal(r.google.lat, 22.3)
  assert.match(r.notes.join(), /地名搜尋得來/)
})

test('限流：按 IP 計算，超出時不會連接地圖服務', async () => {
  const link = 'https://maps.google.com/?q=22.29372,114.17046'
  const keys = []
  const call = (path, success) => worker.fetch(
    new Request(`https://x.test${path}?text=${encodeURIComponent(link)}`, { headers: { 'cf-connecting-ip': '203.0.113.7' } }),
    { LIMITER: { limit: async ({ key }) => { keys.push(key); return { success } } } })

  assert.equal((await call('/api/resolve', true)).status, 200)
  const blocked = await call('/api/resolve', false)
  assert.equal(blocked.status, 429)
  assert.equal(blocked.headers.get('retry-after'), '60')
  assert.match((await blocked.json()).error, /一分鐘後再試/)
  // 捷徑一定要收到可以打開的網址，由網頁顯示原因
  assert.equal(await (await call('/link', false)).text(), `https://x.test/?text=${encodeURIComponent(link)}`)
  assert.deepEqual(keys, Array(3).fill('203.0.113.7'))
})
