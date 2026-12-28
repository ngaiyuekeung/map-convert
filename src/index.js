import { UserError, counterpart, linksFor, resolve } from './resolve.js'

const HEADERS = { 'cache-control': 'no-store', 'x-content-type-options': 'nosniff' }

export default {
  async fetch(request) {
    const url = new URL(request.url)
    const text = (url.searchParams.get('text') ?? '').slice(0, 4000)

    // 網頁使用
    if (url.pathname === '/api/resolve') {
      try {
        const place = await resolve(text)
        return Response.json({ ...place, links: linksFor(place) }, { headers: HEADERS })
      } catch (error) {
        if (!(error instanceof UserError)) console.error(error)
        const message = error instanceof UserError ? error.message : '轉換時出錯，請再試一次。'
        return Response.json({ error: message }, { status: 422, headers: HEADERS })
      }
    }

    // iPhone 捷徑使用：永遠返回一個可以打開的網址，失敗時打開網頁顯示原因
    if (url.pathname === '/link') {
      let target
      try {
        target = counterpart(await resolve(text))
      } catch (error) {
        if (!(error instanceof UserError)) console.error(error)
        target = `${url.origin}/?text=${encodeURIComponent(text)}`
      }
      return new Response(target, { headers: { ...HEADERS, 'content-type': 'text/plain; charset=utf-8' } })
    }

    return new Response('Not found', { status: 404 })
  },
}
