import { serveAutorouter } from '@tabletop/18xx-autorouter'
import solverUrl from '@tabletop/18xx-autorouter/solver.wasm?url'
import { RouteRules1839 } from '@tabletop/1839'

serveAutorouter(RouteRules1839, solverUrl)
