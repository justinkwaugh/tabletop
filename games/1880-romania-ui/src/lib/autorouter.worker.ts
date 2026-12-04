import { serveAutorouter } from '@tabletop/18xx-autorouter'
import solverUrl from '@tabletop/18xx-autorouter/solver.wasm?url'
import { RouteRulesRomania } from '@tabletop/1880-romania'

serveAutorouter(RouteRulesRomania, solverUrl)
