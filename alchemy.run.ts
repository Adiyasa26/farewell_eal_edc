import * as Cloudflare from '@alchemy.run/cloudflare'
// Optional Neon provisioning: uncomment and merge `Neon.providers()` with
// `Layer.mergeAll(Cloudflare.providers(), Neon.providers())` below to manage
// a Neon Postgres project and branch directly inside this Alchemy stack:
//
// import * as Neon from '@alchemy.run/neon'
// import * as Layer from 'effect/Layer'
//
// const dbProject = yield* Neon.Project('Database', {
//   name: 'company-farewell-awards',
//   region: 'aws-ap-southeast-1',
//   pgVersion: 17,
//   migrations: './drizzle',
// })
// const dbBranch = yield* Neon.Branch('DatabaseBranch', {
//   projectId: dbProject.projectId,
//   name: 'main',
// })
import * as Alchemy from 'alchemy'
import * as Config from 'effect/Config'
import * as Effect from 'effect/Effect'

export default Alchemy.Stack(
  'company-farewell-awards',
  {
    providers: Cloudflare.providers(),
    state: Alchemy.localState(),
    secrets: [Alchemy.Secrets.DotEnv(), Alchemy.Secrets.ProcessEnv()],
  },
  Effect.gen(function* () {
    const app = yield* Cloudflare.Website.Vite('App', {
      env: {
        DATABASE_URL: Config.Redacted('DATABASE_URL'),
        CLERK_SECRET_KEY: Config.Redacted('CLERK_SECRET_KEY'),
        VITE_CLERK_PUBLISHABLE_KEY: Config.String('VITE_CLERK_PUBLISHABLE_KEY'),
        ADMIN_CLERK_ORG_IDS: Config.String('ADMIN_CLERK_ORG_IDS').pipe(
          Config.withDefault(''),
        ),
      },
    })

    return {
      url: app.url,
    }
  }),
)
