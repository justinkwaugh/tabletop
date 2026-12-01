import { mkdirSync, writeFileSync } from 'node:fs'
import { describe, it } from 'vitest'
import { trainsOwnedBy } from '@tabletop/18xx'
import { botMove, Random } from '../test/bot.js'
import { kit, type Table } from '../test/kit.js'
import { RestoredTwoId, TenderId } from './trains.js'

// Writes the harness's scenarios from seeded bot games: run with SCENARIOS=1.
const folder = new URL('../../1880-romania-ui/src/scenarios/', import.meta.url)

// The first of the seeded games to reach the position within a harness-sized history.
function playUntil(
    players: number,
    seed: number,
    done: (game: Table) => boolean,
    limit = 3000,
    board?: string
) {
    for (let tried = seed; tried < seed + 60; tried++) {
        const game = kit.table(players, tried, board ? { board } : undefined)
        const random = new Random(tried)
        for (let count = 0; count < limit && !done(game); count++) {
            if (game.state.machineState === 'GameOver') break
            const next = botMove(game, random)
            game.act(next.type, next.fields, next.playerId)
        }
        if (done(game)) return game
    }
    throw new Error('The position never came')
}

function save(slug: string, game: Table) {
    mkdirSync(folder, { recursive: true })
    // Each scenario is its own local game.
    const id = `scenario-1880-romania-${slug}`
    const file = {
        game: { ...game.game, id, name: slug.replace(/-/g, ' ') },
        state: { ...game.state, gameId: id },
        actions: game.actions.map((action) => ({ ...action, gameId: id }))
    }
    writeFileSync(new URL(`${slug}.json`, folder), JSON.stringify(file))
}

const inPhase = (game: Table, letter: string) => game.state.phaseId.startsWith(letter)

// eslint-disable-next-line turbo/no-undeclared-env-vars -- a manual run's switch
describe.skipIf(!process.env.SCENARIOS)('1880 Romania harness scenarios', () => {
    it('writes the private auction', () => {
        save('private-auction', kit.table(4, 1))
    }, 300_000)
    it('writes the TR’s par after P8', () => {
        save(
            'tr-par',
            playUntil(4, 1, (game) => game.state.pendingPar?.companyId === 'TR')
        )
    }, 300_000)
    it('writes the choice of investors', () => {
        save(
            'choosing-investors',
            playUntil(
                4,
                1,
                (game) => game.state.machineState === 'ChoosingInvestors' && !game.state.pendingPar
            )
        )
    }, 300_000)
    it('writes the first stock round', () => {
        save(
            'first-stock-round',
            playUntil(4, 1, (game) => game.state.machineState === 'StockRound')
        )
    }, 300_000)
    it('writes an investor laying track', () => {
        save(
            'investor-laying-track',
            playUntil(
                4,
                3,
                (game) =>
                    game.state.machineState === 'LayingTrack' &&
                    game.state.trackStep?.companyId.startsWith('F') === true &&
                    game.state.operatingSet?.roundNumber === 2
            )
        )
    }, 300_000)
    it('writes a company laying track in phase B', () => {
        save(
            'company-laying-track',
            playUntil(
                4,
                2,
                (game) =>
                    game.state.machineState === 'LayingTrack' &&
                    inPhase(game, 'B') &&
                    game.state.trackStep?.companyId.startsWith('F') === false &&
                    game.valid().includes('LayTile')
            )
        )
    }, 300_000)
    it('writes a stock round interrupting an operating round', () => {
        save(
            'interrupting-stock-round',
            playUntil(
                4,
                2,
                (game) =>
                    game.state.machineState === 'StockRound' &&
                    !!game.state.stockRoundInterruption?.started &&
                    inPhase(game, 'B')
            )
        )
    }, 300_000)
    it('writes the investor merger choice', () => {
        save(
            'investor-merger',
            playUntil(4, 1, (game) => !!game.state.investorMerger, 6000)
        )
    }, 300_000)
    it('writes Electroputere’s exchange', () => {
        save(
            'electroputere-exchange',
            playUntil(4, 1, (game) => game.state.machineState === 'ExchangingRocket', 6000)
        )
    }, 300_000)
    it('writes a run with REMAR’s tender', () => {
        // Seed 8's company with the tender runs a lone 2R, which the tender takes to a third stop.
        save(
            'tender-run',
            playUntil(
                4,
                8,
                (game) => {
                    const companyId = game.state.routeStep?.companyId
                    if (game.state.machineState !== 'RunningTrains' || !companyId) return false
                    const trains = trainsOwnedBy(game.hydrated, { kind: 'company', companyId })
                        .map((train) => train.definitionId)
                        .filter((definitionId) => definitionId !== TenderId)
                    return (
                        game.state.tenderCompanyId === companyId &&
                        trains.length === 1 &&
                        trains[0] === RestoredTwoId
                    )
                },
                6000
            )
        )
    }, 300_000)
    it('writes a company buying trains in phase C', () => {
        save(
            'phase-c-trains',
            playUntil(
                5,
                3,
                (game) =>
                    game.state.machineState === 'BuyingTrains' &&
                    inPhase(game, 'C') &&
                    game.valid().includes('BuyTrain'),
                6000
            )
        )
    }, 300_000)
    it('writes a Transylvania game in phase B', () => {
        save(
            'transylvania-phase-b',
            playUntil(
                2,
                1,
                (game) =>
                    game.state.machineState === 'LayingTrack' &&
                    inPhase(game, 'B') &&
                    game.valid().includes('LayTile'),
                3000,
                'transylvania'
            )
        )
    }, 300_000)
    it('writes a three-player Regatul României stock round', () => {
        save(
            'regatul-stock-round',
            playUntil(
                3,
                1,
                (game) => game.state.machineState === 'StockRound' && inPhase(game, 'B'),
                3000,
                'kingdom'
            )
        )
    }, 300_000)
    it('writes Amira’s first stock round', () => {
        save(
            'amira-first-stock-round',
            playUntil(2, 1, (game) => game.state.machineState === 'StockRound', 3000, 'amira')
        )
    }, 300_000)
    const amiraOperating = (game: Table, step: string, action: string) =>
        game.state.machineState === step &&
        !!game.state.amira?.companyIds.includes(
            (step === 'LayingTrack' ? game.state.trackStep : game.state.stationStep)?.companyId ??
                ''
        ) &&
        game.valid().includes(action)
    it('writes a player building Amira’s track', () => {
        save(
            'amira-track',
            playUntil(
                2,
                1,
                (game) =>
                    amiraOperating(game, 'LayingTrack', 'LayTile') &&
                    (game.state.amira?.companyIds.length ?? 0) > 1,
                4000,
                'amira'
            )
        )
    }, 300_000)
    it('writes a player placing Amira’s station', () => {
        save(
            'amira-station',
            playUntil(
                2,
                1,
                (game) => amiraOperating(game, 'PlacingStation', 'PlaceStation'),
                4000,
                'amira'
            )
        )
    }, 300_000)
    it('writes a finished game with Amira', () => {
        save(
            'amira-finished-game',
            playUntil(2, 1, (game) => game.state.machineState === 'GameOver', 8000, 'amira')
        )
    }, 300_000)
    it('writes a finished game', () => {
        save(
            'finished-game',
            playUntil(4, 2, (game) => game.state.machineState === 'GameOver', 8000)
        )
    }, 300_000)
})
