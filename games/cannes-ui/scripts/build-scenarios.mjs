// Writes the positions the dev harness offers under Scenarios, one file each in ../src/scenarios.
// Build the logic package first: node scripts/build-scenarios.mjs [name …]
import { readdirSync, rmSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { scenarioJson } from '@tabletop/common'
import { startingPositionFile } from '@tabletop/common/testing'
import { POSITIONS } from './positions.mjs'

const OUT = join(dirname(fileURLToPath(import.meta.url)), '..', 'src', 'scenarios')
const NAMES = {
    ann: 'Thunderstruck_Merchant',
    bob: 'QuartermasterOdalys',
    cas: 'cartographer_joe',
    dee: 'Wilhelmina_vdBerg'
}

function arranged(slug, name, game, state) {
    return JSON.parse(startingPositionFile({ slug, name, game, state }).contents)
}

// A game played from its start keeps its history.
function played(slug, name, game, state, actions) {
    const id = `scenario-${slug}`
    return {
        game: { ...game, id, name, activePlayerIds: [...state.activePlayerIds] },
        state: { ...state, gameId: id },
        actions: actions.map((action) => ({ ...action, gameId: id }))
    }
}

const only = process.argv.slice(2)
for (const file of only.length > 0 ? [] : readdirSync(OUT)) {
    if (file.endsWith('.json')) rmSync(join(OUT, file))
}
for (const [slug, build] of Object.entries(POSITIONS)) {
    if (only.length > 0 && !only.includes(slug)) continue
    const table = build()
    const game = {
        ...table.game,
        players: table.game.players.map((player) => ({ ...player, name: NAMES[player.id] }))
    }
    const name = slug.replaceAll('-', ' ')
    const scenario = table.arranged
        ? arranged(slug, name, game, table.state)
        : played(slug, name, game, table.state, table.actions)
    const contents = scenarioJson(scenario)
    writeFileSync(join(OUT, `${slug}.json`), contents)
    console.log(slug, `${Math.round(contents.length / 1024)} KB`)
}
