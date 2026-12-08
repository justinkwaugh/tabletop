import { serveAutorouter } from '@tabletop/18xx-autorouter'
import solverUrl from '@tabletop/18xx-autorouter/solver.wasm?url'
import { RouteRules1848 } from '@tabletop/1848'

serveAutorouter(RouteRules1848, solverUrl)
