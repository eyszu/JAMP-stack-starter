import mortred, { HttpError } from 'mortred'
import { createAuth, sameOrigin, cors } from './auth.js'
import { createMailer } from './mail.js'
import { migrate } from './migrate.js'
import { apiRoutes } from './routes/api.js'


export async function createApp(config, { log = console, mailer = createMailer(config, { log }), autoMigrate = false } = {}) {
  const sql = new Bun.SQL(config.databaseUrl, { max: 10 })
  if (autoMigrate) await migrate(sql, { log: () => {} })
  const auth = createAuth(sql)
  const app = mortred({ trustProxy: config.trustProxy, debug: !config.production, logger: log, maxRequestBodySize: '8mb' })

  app.use((req, res, next) => {
    res.set({ 'x-content-type-options': 'nosniff', 'referrer-policy': 'strict-origin-when-cross-origin', 'x-frame-options': 'SAMEORIGIN' })
    return next()
  })
  app.use(cors)
  app.use(sameOrigin)
  app.use(mortred.json())
  app.get('/healthz', async (req, res) => { await sql`select 1`; res.text('ok') })

  app.use('/uploads', mortred.static(config.uploadDir, { maxAge: 31_536_000_000, immutable: true, dotfiles: 'deny' }))
  app.use('/api', apiRoutes({ sql, auth, mailer, config, log }))

  app.use((req, res, next) => next(new HttpError(404, `Cannot ${req.method} ${req.path}`)))
  app.onShutdown(() => sql.end())
  return { app, sql }

}
