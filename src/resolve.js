import { amapToGoogle, googleToAmap, regionOfAmap, regionOfGoogle } from './coords.js'

/** 可以直接顯示給用戶看的錯誤 */
export class UserError extends Error {}

const AMAP_HOST = /(^|\.)(amap|gaode)\.com$/
const GOOGLE_HOST = /^((www|maps)\.)?google\.(com|[a-z]{2}|com?\.[a-z]{2})$/
const GOOGLE_SHORT = /^(maps\.app\.goo\.gl|goo\.gl)$/

function sourceOf(url) {
  if (url.protocol !== 'https:' && url.protocol !== 'http:') return null
  if (AMAP_HOST.test(url.hostname)) return 'amap'
  if (GOOGLE_HOST.test(url.hostname) || GOOGLE_SHORT.test(url.hostname)) return 'google'
  return null
}

/** 分享文字可能是「【地名】地址 https://...」，取出第一條支援的連結 */
export function findLink(text) {
  for (const [raw] of String(text).matchAll(/https?:\/\/[^\s"'<>，。】」]+/g)) {
    try {
      const url = new URL(raw)
      if (sourceOf(url)) return url
    } catch { /* 不是有效網址，看下一條 */ }
  }
  return null
}

function point(lat, lng) {
  const p = { lat: Number(lat), lng: Number(lng) }
  const ok = lat !== '' && lng !== '' && lat != null && lng != null &&
    Math.abs(p.lat) <= 90 && Math.abs(p.lng) <= 180 && (p.lat !== 0 || p.lng !== 0)
  return ok ? p : null
}

function pointFromText(text) {
  const m = /^\s*(?:loc:)?\s*(-?\d+(?:\.\d+)?)\s*,\s*(-?\d+(?:\.\d+)?)\s*$/.exec(text ?? '')
  return m && point(m[1], m[2])
}

export function parseAmap(url) {
  const q = url.searchParams

  // 地點分享：p=ID,緯度,經度,名稱,地址
  if (q.get('p')) {
    const [, lat, lng, name, ...address] = q.get('p').split(',')
    const at = point(lat, lng)
    if (at) return { at, name, address: address.join(',') }
  }
  // 地圖選點：q=緯度,經度,名稱
  if (q.get('q')) {
    const [lat, lng, ...name] = q.get('q').split(',')
    const at = point(lat, lng)
    if (at) return { at, name: name.join(',') }
  }
  // 路線分享：schema=amapuri://route/plan?...&dlat=&dlon=&dname=
  const schema = q.get('schema')
  if (schema?.includes('?')) {
    const s = new URLSearchParams(schema.slice(schema.indexOf('?') + 1))
    const at = point(s.get('dlat'), s.get('dlon'))
    if (at) return { at, name: s.get('dname') }
  }
  // 網頁版：regeo?lat=&lng=&name= 、marker?position=經度,緯度 、navigation?to=經度,緯度,名稱
  const at = point(q.get('lat'), q.get('lng') ?? q.get('lon'))
  if (at) return { at, name: q.get('name') }
  for (const key of ['position', 'to']) {
    const [lng, lat, name] = (q.get(key) ?? '').split(',')
    const p = point(lat, lng)
    if (p) return { at: p, name: name || q.get('name') }
  }
  return null
}

const lastMatch = (text, re) => [...text.matchAll(re)].at(-1)

export function parseGoogle(url) {
  let path = url.pathname
  try { path = decodeURIComponent(path) } catch { /* 保留原樣 */ }
  path = path.replace(/[\u200e\u200f\u202a-\u202e]/g, '')
  const q = url.searchParams
  const segment = /\/maps\/(?:place|search)\/([^/@]+)/.exec(path)?.[1]?.replaceAll('+', ' ').trim()
  const isDir = path.includes('/maps/dir/')

  const fid = q.get('ftid') ?? (isDir ? null : /!1s(0x[0-9a-f]+:0x[0-9a-f]+)/i.exec(path)?.[1])
  const cid = /^0x[0-9a-f]+:0x[0-9a-f]+$/i.test(fid ?? '')
    ? BigInt(fid.split(':')[1]).toString()
    : /^\d+$/.exec(q.get('cid') ?? '')?.[0]

  const text = [q.get('destination'), q.get('daddr'), q.get('query'), q.get('q')].find(Boolean)
  const label = [segment, text].find((s) => s && !pointFromText(s))

  // 由最準確到最粗略。@緯度,經度 只是畫面中心，有地點 ID 時不可以用它。
  const pin = lastMatch(path, /!3d(-?\d+\.\d+)!4d(-?\d+\.\d+)/g)
  const dest = isDir && lastMatch(path, /!1d(-?\d+\.\d+)!2d(-?\d+\.\d+)/g)
  const view = /@(-?\d+\.\d+),(-?\d+\.\d+)/.exec(path)
  const at = (pin && point(pin[1], pin[2])) ||
    (dest && point(dest[2], dest[1])) ||
    pointFromText(segment) || pointFromText(text) ||
    pointFromText(q.get('viewpoint')) || pointFromText(q.get('cbll')) ||
    (!cid && !label && !isDir && ((view && point(view[1], view[2])) || pointFromText(q.get('ll')))) ||
    null

  return at || cid || label ? { at, cid, name: label } : null
}

/** 從 Google 嵌入地圖頁讀出 [ID, "名稱 地址", [緯度, 經度], cid], "名稱", [地址...] */
export function parseEmbed(html) {
  const m = /\["0x[0-9a-f]+:0x[0-9a-f]+","((?:[^"\\]|\\.)*)",\[(-?[\d.]+),(-?[\d.]+)\](?:,"\d+")?\](?:,"((?:[^"\\]|\\.)*)")?(?:,(\["(?:[^"\\]|\\.)*"(?:,"(?:[^"\\]|\\.)*")*\]))?/.exec(html)
  const at = m && point(m[2], m[3])
  if (!at) return null
  const str = (s) => (s ? JSON.parse(`"${s}"`) : '')
  return { at, name: str(m[4]) || str(m[1]), address: m[5] ? JSON.parse(m[5]).join(' ') : '' }
}

const HEADERS = { 'user-agent': 'curl/8.0', 'accept-language': 'zh-HK,zh;q=0.9,en;q=0.8' }

async function request(fetcher, url, redirect) {
  try {
    return await fetcher(url, { headers: HEADERS, redirect, signal: AbortSignal.timeout(8000) })
  } catch (error) {
    console.error('連接失敗', new URL(url).hostname, String(error))
    throw new UserError('連接地圖服務逾時或失敗，請再試一次。')
  }
}

/** 逐步跟隨跳轉，每一步都只允許高德或 Google 的網址 */
async function follow(fetcher, start) {
  let url = start
  for (let hop = 0; hop < 6; hop++) {
    const source = sourceOf(url)
    if (!source) break
    const place = source === 'amap' ? parseAmap(url)
      : GOOGLE_SHORT.test(url.hostname) ? null : parseGoogle(url)
    if (place) return { source, place }

    url.protocol = 'https:'
    const res = await request(fetcher, url.href, 'manual')
    await res.body?.cancel()
    const next = res.headers.get('location')
    if (!next) {
      if (res.status === 404) throw new UserError('這條連結已失效，請重新分享一次。')
      break
    }
    url = new URL(next, url)
  }
  throw new UserError('這條連結裡找不到地點。請在地圖中打開單一地點，再分享一次。')
}

async function lookup(fetcher, { cid, name }) {
  const query = cid ? `cid=${cid}` : `q=${encodeURIComponent(name)}`
  const res = await request(fetcher, `https://www.google.com/maps?${query}&output=embed&hl=zh-HK`, 'follow')
  return res.ok ? parseEmbed(await res.text()) : null
}

function regionFromAddress(address) {
  if (/香港|Hong Kong/i.test(address)) return 'hk'
  if (/澳門|澳门|Macau|Macao/i.test(address)) return 'mo'
  if (/中國|中国|China|廣東|广东|深圳|珠海/i.test(address)) return 'cn'
  return null
}

const round = (p) => ({ lat: Number(p.lat.toFixed(6)), lng: Number(p.lng.toFixed(6)) })

export async function resolve(text, fetcher = fetch) {
  const link = findLink(text)
  if (!link) throw new UserError('找不到高德或 Google 地圖的連結。')

  const { source, place } = await follow(fetcher, link)

  if (source === 'amap') {
    const region = regionOfAmap(place.at)
    return {
      source, region, name: place.name || '', address: place.address || '', notes: [],
      amap: round(place.at), google: round(amapToGoogle(place.at, region)),
    }
  }

  const notes = []
  let { at, name = '' } = place
  let address = ''
  let guess = at && regionOfGoogle(at)
  if (!at || guess.ambiguous) {
    let found = place.cid ? await lookup(fetcher, { cid: place.cid }) : null
    const byName = !found && !at && Boolean(name)
    if (byName) found = await lookup(fetcher, { name })
    if (found) {
      at ??= found.at
      name ||= found.name
      address = found.address
      if (byName) notes.push('連結沒有座標，位置是用地名搜尋得來的，請核對。')
    }
    if (!at) throw new UserError('Google 沒有提供這個地點的座標。請在 Google 地圖長按該位置放下圖釘，再分享圖釘。')
    guess = regionOfGoogle(at)
  }
  let { region } = guess
  if (guess.ambiguous) {
    const known = regionFromAddress(address)
    if (known) region = known
    else notes.push('這個位置很接近邊界，可能有數百米誤差，請核對。')
  }
  if (region === 'cn') notes.push('Google 在內地的座標不統一，部分地點會偏差數百米。如位置不對，請改用「用地名搜尋」。')
  return {
    source, region, name, address, notes,
    google: round(at), amap: round(googleToAmap(at, region)),
  }
}

/** 產生各個按鈕的目標網址 */
export function linksFor({ amap, google, name }) {
  const label = name || '目的地'
  const g = `${google.lat},${google.lng}`
  const enc = encodeURIComponent
  return {
    amapApp: `iosamap://path?sourceApplication=mapconvert&sid=&did=&dlat=${amap.lat}&dlon=${amap.lng}&dname=${enc(label)}&dev=0&t=0`,
    amapWeb: `https://uri.amap.com/navigation?to=${amap.lng},${amap.lat},${enc(label.replaceAll(',', ' '))}&mode=car&coordinate=gaode&callnative=1&src=mapconvert`,
    amapSearch: name ? `https://uri.amap.com/search?keyword=${enc(name)}&callnative=1&src=mapconvert` : null,
    streetViewApp: `comgooglemaps://?center=${g}&mapmode=streetview`,
    googleMapApp: `comgooglemaps://?q=${g}&center=${g}&zoom=17`,
    streetView: `https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=${enc(g)}`,
    googleMap: `https://www.google.com/maps/search/?api=1&query=${enc(g)}`,
  }
}

/** 捷徑使用：直接給出「對方」的網址 */
export function counterpart(place) {
  const links = linksFor(place)
  if (place.source === 'google') return links.amapApp
  return place.region === 'cn' ? links.googleMapApp : links.streetViewApp
}
