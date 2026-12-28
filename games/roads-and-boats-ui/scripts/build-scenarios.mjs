// Writes the positions the dev harness offers under Scenarios, one file each in ../src/scenarios.
// Build the logic package first: node scripts/build-scenarios.mjs [name …]
import { readdirSync, rmSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { scenarioJson } from '@tabletop/common'
import { startingPositionFile } from '@tabletop/common/testing'
import {
    BUILDINGS,
    MEDIUM_LIMITS,
    Medium,
    TRANSPORTER_LIMIT,
    mediumOf,
    siteProblem,
    tileOf
} from '@tabletop/roads-and-boats'
import { POSITIONS } from './positions.mjs'

const OUT = join(dirname(fileURLToPath(import.meta.url)), '..', 'src', 'scenarios')
const NAMES = [
    'Thunderstruck_Merchant',
    'QuartermasterOdalys',
    'ProfessorPlumbob',
    'cartographer_joe',
    'Wilhelmina_vdBerg',
    'GrainAndGlory77'
]

// A position set up by hand has no actions behind it.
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
function checkFleets(slug, state) {
    for (const { playerId } of state.players) {
        const fleet = state.transportersOf(playerId)
        const onLand = fleet.filter(({ kind }) => mediumOf(kind) === Medium.Land)
        if (fleet.length > TRANSPORTER_LIMIT || onLand.length > MEDIUM_LIMITS[Medium.Land]) {
            throw Error(`${playerId} has too many transporters in ${slug}`)
        }
    }
}

// A school takes its site, so it would stand in its own way.
function checkSites(slug, state) {
    const land = state.land()
    for (const { type, place, school } of state.buildings) {
        const { site } = BUILDINGS[type]
        const problem = school ? undefined : siteProblem(state, land, tileOf(place), site)
        if (problem) throw Error(`${type} on ${place} in ${slug}: ${problem}`)
    }
}

for (const [slug, build] of Object.entries(POSITIONS)) {
    if (only.length > 0 && !only.includes(slug)) continue
    const table = build()
    checkFleets(slug, table.hydrated)
    if (table.arranged) checkSites(slug, table.hydrated)
    const game = {
        ...table.game,
        players: table.game.players.map((player, seat) => ({ ...player, name: NAMES[seat] }))
    }
    const name = slug.replaceAll('-', ' ')
    const scenario = table.arranged
        ? arranged(slug, name, game, table.state)
        : played(slug, name, game, table.state, table.processed)
    const contents = scenarioJson(scenario)
    writeFileSync(join(OUT, `${slug}.json`), contents)
    console.log(slug, `${Math.round(contents.length / 1024)} KB`)
}
