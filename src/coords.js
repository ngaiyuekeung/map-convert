import { HK, MO, CN } from './regions.js'

// 高德：內地、香港、澳門用 GCJ-02；台灣和海外用 WGS-84。
// Google：內地大多是 GCJ-02；香港、澳門、台灣和海外用 WGS-84。
// 所以只有香港和澳門需要轉換。

const A = 6378245
const EE = 0.00669342162296594323
const { sin, cos, sqrt, abs, PI } = Math

function offset(lat, lng) {
  const x = lng - 105
  const y = lat - 35
  const common = (20 * sin(6 * x * PI) + 20 * sin(2 * x * PI)) * 2 / 3
  let dLat = -100 + 2 * x + 3 * y + 0.2 * y * y + 0.1 * x * y + 0.2 * sqrt(abs(x)) + common
  dLat += (20 * sin(y * PI) + 40 * sin(y / 3 * PI)) * 2 / 3
  dLat += (160 * sin(y / 12 * PI) + 320 * sin(y * PI / 30)) * 2 / 3
  let dLng = 300 + x + 2 * y + 0.1 * x * x + 0.1 * x * y + 0.1 * sqrt(abs(x)) + common
  dLng += (20 * sin(x * PI) + 40 * sin(x / 3 * PI)) * 2 / 3
  dLng += (150 * sin(x / 12 * PI) + 300 * sin(x / 30 * PI)) * 2 / 3
  const rad = lat / 180 * PI
  const magic = 1 - EE * sin(rad) ** 2
  return {
    lat: dLat * 180 / (A * (1 - EE) / (magic * sqrt(magic)) * PI),
    lng: dLng * 180 / (A / sqrt(magic) * cos(rad) * PI),
  }
}

export function wgsToGcj({ lat, lng }) {
  const d = offset(lat, lng)
  return { lat: lat + d.lat, lng: lng + d.lng }
}

export function gcjToWgs(point) {
  let guess = { ...point }
  for (let i = 0; i < 5; i++) {
    const g = wgsToGcj(guess)
    guess = { lat: guess.lat + point.lat - g.lat, lng: guess.lng + point.lng - g.lng }
  }
  return guess
}

function inside(rings, { lat, lng }) {
  let hit = false
  for (const r of rings) {
    for (let i = 0, j = r.length - 2; i < r.length; j = i, i += 2) {
      if ((r[i + 1] > lat) !== (r[j + 1] > lat) &&
          lng < (r[j] - r[i]) * (lat - r[i + 1]) / (r[j + 1] - r[i + 1]) + r[i]) hit = !hit
    }
  }
  return hit
}

/** 真實位置（WGS-84）所屬地區：'hk' | 'mo' | 'cn' | 'other' */
export function regionOf(wgs) {
  if (inside(HK, wgs)) return 'hk'
  if (inside(MO, wgs)) return 'mo'
  return inside(CN, wgs) ? 'cn' : 'other'
}

export const regionOfAmap = (point) => regionOf(gcjToWgs(point))

/**
 * Google 座標所屬地區。深圳／香港、珠海／澳門交界約 600 米內，
 * 單靠座標分不清（內地的點本身已偏移），此時 ambiguous 為 true。
 */
export function regionOfGoogle(point) {
  const asWgs = regionOf(point)
  const asGcj = regionOf(gcjToWgs(point))
  return { region: asWgs, ambiguous: asWgs !== asGcj && asWgs !== 'other' && asGcj !== 'other' }
}

const needsShift = (region) => region === 'hk' || region === 'mo'
export const amapToGoogle = (p, region) => (needsShift(region) ? gcjToWgs(p) : p)
export const googleToAmap = (p, region) => (needsShift(region) ? wgsToGcj(p) : p)
