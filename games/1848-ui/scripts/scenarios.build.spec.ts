import { mkdirSync, writeFileSync } from 'node:fs'
import { describe, it } from 'vitest'
import { trainsOwnedBy } from '@tabletop/18xx'
import { botMove, Random } from '../../1848/test/bot.js'
import { kit, type Table } from '../../1848/test/kit.js'
import { isGhanTrain } from '../../1848/src/trains.js'
import { compulsoryPurchase } from '../../1848/src/trainRules.js'
import { BankOfEnglandId1848 } from '../../1848/src/companies.js'

// Writes the harness's scenarios from seeded bot games, with the logic package's bot:
// pnpm exec vitest run --config scripts/vitest.config.ts
const folder = new URL('../src/scenarios/', import.meta.url)

type Stop = (game: Table) => boolean

/**
 * The first of the seeded games to reach the position within a harness-sized history. A stop may
 * look at the action just played; `before` then keeps the position before it.
 */
function playUntil(
    players: number,
    seed: number,
    done: Stop,
    { limit = 4000, seeds = 40, before = false } = {}
): Table {
    for (let tried = seed; tried < seed + seeds; tried++) {
        const game = kit.table(players, tried)
        const random = new Random(tried)
        for (let count = 0; count < limit; count++) {
            if (game.state.machineState === 'GameOver') break
            const previous = { state: game.state, actions: game.actions.length }
            const next = botMove(game, random)
            game.act(next.type, next.fields, next.playerId)
            if (done(game)) {
                if (before) {
                    game.state = previous.state
                    game.actions.length = previous.actions
                }
                return game
            }
        }
    }
    throw new Error('The position never came')
}

function save(slug: string, game: Table) {
    mkdirSync(folder, { recursive: true })
    // Each scenario is its own local game.
    const id = `scenario-1848-${slug}`
    const file = {
        game: { ...game.game, id, name: slug.replace(/-/g, ' ') },
        state: { ...game.state, gameId: id },
        actions: game.actions.map((action) => ({ ...action, gameId: id }))
    }
    writeFileSync(new URL(`${slug}.json`, folder), JSON.stringify(file))
}

const lastAction = (game: Table) => game.actions.at(-1)
const played = (game: Table, type: string) =>
    game.actions.slice(-6).some((action) => action.type === type)

describe('1848 harness scenarios', () => {
    it('private sale, part sold', () => {
        const game = playUntil(4, 1, (table) => {
            const sale = table.state.descendingSale
            return (
                table.state.machineState === 'DescendingSale' &&
                !!sale &&
                sale.awards.length === 2 &&
                Object.values(sale.prices).some((price) => price < 100)
            )
        })
        save('private-sale', game)
    })

    it('a stock round with Bank of England shares held', () => {
        const game = playUntil(4, 3, (table) => {
            const state = table.state
            return (
                state.machineState === 'StockRound' &&
                state.stockRound.number >= 2 &&
                state.certificates.some(
                    (certificate) =>
                        certificate.companyId === BankOfEnglandId1848 &&
                        certificate.owner.kind === 'player'
                ) &&
                table.valid().includes('BuyShares')
            )
        })
        save('boe-stock-round', game)
    })

    it('an operating turn that may borrow', () => {
        const game = playUntil(4, 5, (table) => {
            const state = table.state
            return (
                state.machineState === 'LayingTrack' &&
                table.valid().includes('TakeLoan') &&
                (state.trackStep?.lays.length ?? 0) === 0
            )
        })
        save('loan-available', game)
    })

    it('a compulsory train purchase', () => {
        const game = playUntil(4, 7, (table) => compulsoryPurchase(table.state), {
            seeds: 80
        })
        save('compulsory-purchase', game)
    })

    it('the forced Tasmania placement', () => {
        const game = playUntil(4, 9, (table) => table.state.machineState === 'PlacingTasmania', {
            seeds: 80
        })
        save('tasmania-forced', game)
    })

    it('a receivership', () => {
        const game = playUntil(
            4,
            11,
            (table) =>
                table.state.receiverships.length === 1 &&
                played(table, 'CloseCorporation') &&
                table.state.activePlayerIds.length > 0,
            { seeds: 80 }
        )
        save('receivership', game)
    })

    it('a 2E run to Alice Springs', () => {
        const game = playUntil(
            4,
            13,
            (table) => {
                const action = lastAction(table)
                if (action?.type !== 'RunTrains' || !('companyId' in action)) return false
                const companyId = String(action.companyId)
                const ghan = trainsOwnedBy(table.hydrated, {
                    kind: 'company',
                    companyId
                }).find((train) => isGhanTrain(train.definitionId))
                return !!ghan && JSON.stringify(action).includes(`"trainId":"${ghan.id}"`)
            },
            { seeds: 120, before: true }
        )
        save('ghan-run', game)
    })

    it('a K-K run', () => {
        const game = playUntil(
            4,
            15,
            (table) => {
                const action = lastAction(table)
                return (
                    action?.type === 'RunTrains' &&
                    JSON.stringify(action).includes('"sourceIds":["K"]')
                )
            },
            { seeds: 80, before: true }
        )
        save('kk-run', game)
    })
})
