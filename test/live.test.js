// 使用真實的公開分享連結，檢查高德和 Google 有沒有改格式：npm run test:live
import test from 'node:test'
import assert from 'node:assert/strict'
import { resolve } from '../src/resolve.js'

const CASES = [
  ['高德 app 地點', 'https://surl.amap.com/8bM7orMB7A0', 'amap', 29.866, 118.437],
  ['高德地圖選點', 'https://surl.amap.com/4mkKGuyJ2bz', 'amap', 31.2228, 121.4684],
  ['高德路線', 'https://surl.amap.com/1TLYABJ8hb55', 'amap', 31.2189, 121.375],
  ['Google 短連結（有座標）', 'https://maps.app.goo.gl/5BUwihQ38GBiN9HY8', 'google', 22.313, 114.043],
  ['Google 短連結（只有 ID）', 'https://maps.app.goo.gl/7FwpzeMNooVL19E36', 'google', 30.130, 31.317],
  ['Google app 格式（名稱 + ID）', 'https://maps.google.com?q=Hong+Kong+Cultural+Centre&ftid=0x340400f3b16783a7:0xda44b020c9d402c9', 'google', 22.2938, 114.1703],
  ['Google 只有地名', 'https://www.google.com/maps/search/深圳站/', 'google', 22.533, 114.115],
  ['Google 邊界地點', 'https://maps.google.com?q=Shenzhen+Railway+Station&ftid=0x3403f5c2fe132d75:0x174ad268195d6576', 'google', 22.533, 114.115],
]
for (const [name, link, source, lat, lng] of CASES) {
  test(name, async () => {
    const r = await resolve(link)
    console.log(name, JSON.stringify(r))
    assert.equal(r.source, source)
    assert.ok(Math.abs(r[source].lat - lat) < 0.05 && Math.abs(r[source].lng - lng) < 0.05)
  })
}

test('Worker 完整流程：/link 返回高德 app 網址', async () => {
  const { default: worker } = await import('../src/index.js')
  const link = 'https://maps.google.com?q=Hong+Kong+Cultural+Centre&ftid=0x340400f3b16783a7:0xda44b020c9d402c9'
  const res = await worker.fetch(new Request('https://x.test/link?text=' + encodeURIComponent(link)),
    { LIMITER: { limit: async () => ({ success: true }) } })
  assert.match(await res.text(), /^iosamap:\/\/path\?.*dlat=22\.291\d*&dlon=114\.175/)
})
