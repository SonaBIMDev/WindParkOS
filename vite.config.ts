import { defineConfig, loadEnv } from 'vite'

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '')

  console.log('[vite.config] ANTHROPIC KEY ?', env.VITE_ANTHROPIC_API_KEY ? '✅ OUI' : '❌ NON')
  console.log('[vite.config] OWM KEY ?', env.VITE_OWM_API_KEY ? '✅ OUI' : '❌ NON')

  const owmKey = env.VITE_OWM_API_KEY || ''

  return {
    root: '.',
    publicDir: 'public',

    server: {
      port: 5173,
      proxy: {
        // Proxy Overpass OSM
        '/overpass': {
          target: 'https://overpass.kumi.systems',
          changeOrigin: true,
          rewrite: (path) => path.replace(/^\/overpass/, ''),
          secure: true,
        },

        // Proxy Anthropic — clé injectée via header
        '/anthropic': {
          target: 'https://api.anthropic.com',
          changeOrigin: true,
          rewrite: (path) => path.replace(/^\/anthropic/, ''),
          secure: true,
          configure: (proxy) => {
            proxy.on('proxyReq', (proxyReq) => {
              proxyReq.setHeader('x-api-key', env.VITE_ANTHROPIC_API_KEY || '')
              proxyReq.setHeader('anthropic-version', '2023-06-01')
              proxyReq.setHeader('anthropic-dangerous-direct-browser-access', 'true')
              proxyReq.removeHeader('origin')
              proxyReq.removeHeader('referer')
            })
          },
        },

        // Proxy OWM API — clé injectée via modification de l'URL dans proxyReq
        '/owm': {
          target: 'https://api.openweathermap.org',
          changeOrigin: true,
          secure: true,
          rewrite: (path) => path.replace(/^\/owm/, ''),
          configure: (proxy) => {
            proxy.on('proxyReq', (proxyReq) => {
              // Ajouter appid au path (qui inclut le query string)
              const originalPath = proxyReq.path
              const sep = originalPath.includes('?') ? '&' : '?'
              proxyReq.path = originalPath + sep + 'appid=' + owmKey
              proxyReq.removeHeader('origin')
              proxyReq.removeHeader('referer')
            })
          },
        },

        // Proxy tiles vent OWM — clé injectée dans proxyReq.path
        '/owm-tiles': {
          target: 'https://tile.openweathermap.org',
          changeOrigin: true,
          secure: true,
          rewrite: (path) => path.replace(/^\/owm-tiles/, ''),
          configure: (proxy) => {
            proxy.on('proxyReq', (proxyReq) => {
              const originalPath = proxyReq.path
              const sep = originalPath.includes('?') ? '&' : '?'
              proxyReq.path = originalPath + sep + 'appid=' + owmKey
              proxyReq.removeHeader('origin')
              proxyReq.removeHeader('referer')
            })
          },
        },
      },
    },
  }
})