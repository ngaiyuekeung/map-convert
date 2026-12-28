import { UserError, counterpart, linksFor, resolve } from './resolve.js'

const HEADERS = { 'cache-control': 'no-store', 'x-content-type-options': 'nosniff' }

class RateLimitError extends UserError {}

async function resolveLimited(request, env, text) {
  const key = request.headers.get('cf-connecting-ip') ?? 'unknown'
  const { success } = await env.LIMITER.limit({ key })
  if (!success) throw new RateLimitError('使用次數太多，請一分鐘後再試。')
  return resolve(text)
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url)
    const text = (url.searchParams.get('text') ?? '').slice(0, 4000)

    // 網頁使用
    if (url.pathname === '/api/resolve') {
      try {
        const place = await resolveLimited(request, env, text)
        return Response.json({ ...place, links: linksFor(place) }, { headers: HEADERS })
      } catch (error) {
        if (!(error instanceof UserError)) console.error(error)
        const message = error instanceof UserError ? error.message : '轉換時出錯，請再試一次。'
        if (error instanceof RateLimitError) {
          return Response.json({ error: message }, { status: 429, headers: { ...HEADERS, 'retry-after': '60' } })
        }
        return Response.json({ error: message }, { status: 422, headers: HEADERS })
      }
    }

    // iPhone 捷徑使用：永遠返回一個可以打開的網址，失敗時打開網頁顯示原因
    if (url.pathname === '/link') {
      let target
      try {
        target = counterpart(await resolveLimited(request, env, text))
      } catch (error) {
        if (!(error instanceof UserError)) console.error(error)
        target = `${url.origin}/?text=${encodeURIComponent(text)}`
      }
      return new Response(target, { headers: { ...HEADERS, 'content-type': 'text/plain; charset=utf-8' } })
    }

    return new Response('Not found', { status: 404 })
  },
}
