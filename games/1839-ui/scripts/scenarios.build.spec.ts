import { mkdirSync, writeFileSync } from 'node:fs'
import { describe, it } from 'vitest'
import { Random, autorouter, botMove, playUntil } from '../../1839/test/bot.js'
import { RouteRules1839 } from '../../1839/src/routes.js'
import { isRTrain } from '../../1839/src/trains.js'
import { kit, type Table } from '../../1839/test/kit.js'
import { Map1839, RuhrgebiedIds1839 } from '../../1839/src/map.js'
import { isGovernmentStation } from '../../1839/src/government.js'
import { treasurySales } from '../../1839/src/treasurySales.js'
import { homePairs } from '../../1839/src/cities.js'
import { isLocal } from '../../1839/src/companies.js'
import { CompanyRules1839 } from '../../1839/src/stock.js'
import {
    StationPlacement,
    controllingOwner,
    nextOperatingCompany,
    trainsOwnedBy
} from '@tabletop/18xx'
import { StationRules1839, kabinetOwnerId, kabinetStations } from '../../1839/src/stations.js'
import { kabinetRequestable } from '../../1839/src/kabinetRequest.js'
import { diepenbrockTrainOwner, trainGiftCompanyIds } from '../../1839/src/diepenbrock.js'

// Writes the harness's scenarios from seeded bot games, with the logic package's bot:
// pnpm exec vitest run --config scripts/vitest.config.ts
const folder = new URL('../src/scenarios/', import.meta.url)

type Stop = (game: Table) => boolean

function save(slug: string, game: Table) {
    mkdirSync(folder, { recursive: true })
    // Each scenario is its own local game.
    const id = `scenario-1839-${slug}`
    const file = {
        game: { ...game.game, id, name: slug.replace(/-/g, ' ') },
        state: { ...game.state, gameId: id },
        actions: game.actions.map((action) => ({ ...action, gameId: id }))
    }
    writeFileSync(new URL(`${slug}.json`, folder), JSON.stringify(file))
    console.log(
        slug,
        game.state.activePlayerIds,
        game.state.phaseId,
        game.actions.length,
        game.state.machineState
    )
}

const inState =
    (machineState: string): Stop =>
    (table) =>
        table.state.machineState === machineState

describe('1839 harness scenarios', () => {
    it('private auction, part sold', () => {
        save(
            'private-auction',
            playUntil(4, 1, (table) => {
                const sale = table.state.descendingSale
                return (
                    table.state.machineState === 'DescendingSale' &&
                    !!sale &&
                    sale.awards.length === 3
                )
            })
        )
    })

    it('home stations', () => {
        save(
            'home-station',
            playUntil(
                4,
                3,
                (table) =>
                    table.state.machineState === 'PlacingHomes' &&
                    table.valid().includes('PlaceHome')
            )
        )
    })

    it('a local to take from a closed private', () => {
        save('take-local', playUntil(4, 3, inState('TakingLocal')))
    })

    it('a nationalization decision', () => {
        save('nationalization', playUntil(4, 5, inState('Nationalizing')))
    })

    it('a company redeeming the shares sold', () => {
        save(
            'redeem-sold-shares',
            playUntil(4, 5, (table) => table.valid().includes('RedeemSoldShares'), { seeds: 80 })
        )
    })

    it('a stock round with pooled shares a company may redeem', () => {
        save(
            'redeem-pool',
            playUntil(4, 5, (table) => table.valid().includes('RedeemPoolShares'), { seeds: 80 })
        )
    })

    it('a local to start', () => {
        save(
            'start-local',
            playUntil(
                4,
                7,
                // A local, not only a major: one is unstarted and two homes are still open to it.
                (table) =>
                    table.state.machineState === 'StockRound' &&
                    table.valid().includes('StartCompany') &&
                    table.state.phaseId !== 'light-yellow' &&
                    homePairs(table.state).length > 0 &&
                    table.state.companies.some(
                        (company) =>
                            isLocal(company.id) &&
                            !company.started &&
                            CompanyRules1839.startMarketSpaces(table.state, company.id).length > 0
                    ),
                { seeds: 10 }
            )
        )
    })

    it('a fee the treasury cannot pay', () => {
        save(
            'company-fee',
            playUntil(
                4,
                9,
                (table) =>
                    table.state.machineState === 'PayingFee' && table.valid().includes('PayFee'),
                { seeds: 80 }
            )
        )
    })

    it('treasury shares sold toward a fee', () => {
        save(
            'treasury-sale',
            playUntil(
                4,
                9,
                (table) =>
                    table.valid().includes('SellTreasuryShares') &&
                    treasurySales(table.hydrated).length > 0,
                { seeds: 120 }
            )
        )
    })

    it('stations to swap', () => {
        save(
            'swap-stations',
            playUntil(
                4,
                11,
                (table) =>
                    table.state.machineState === 'PlacingStation' &&
                    table.valid().includes('SwapStations'),
                { seeds: 120 }
            )
        )
    })

    it('a swap to answer', () => {
        save('answer-swap', playUntil(4, 11, inState('AnsweringStation'), { seeds: 120 }))
    })

    it('the Kabinet-Rochussen', () => {
        save(
            'kabinet',
            playUntil(
                4,
                11,
                (table) =>
                    table.state.machineState === 'PlacingStation' &&
                    table.valid().includes('MoveStation'),
                { seeds: 120 }
            )
        )
    })

    it('another director’s station step, the Kabinet-Rochussen’s owner off turn', () => {
        save(
            'kabinet-request',
            playUntil(
                4,
                11,
                (table) => {
                    const ownerId = kabinetOwnerId(table.hydrated)
                    const companyId = table.state.stationStep?.companyId
                    return (
                        table.state.machineState === 'PlacingStation' &&
                        !table.state.kabinetRequest &&
                        !!ownerId &&
                        !!companyId &&
                        // The harness's off-turn view is the first player not on turn.
                        table.game.players.find(
                            ({ id }) => !table.state.activePlayerIds.includes(id)
                        )?.id === ownerId &&
                        kabinetRequestable(table.hydrated, ownerId, companyId) &&
                        kabinetStations(table.hydrated, companyId).length > 0
                    )
                },
                { seeds: 120 }
            )
        )
    })

    it('Diepenbrock’s owner off turn, the train still to give', () => {
        save(
            'diepenbrock-off-turn',
            playUntil(
                4,
                1,
                (table) => {
                    // The harness's off-turn view is the first player not on turn.
                    const offTurn = table.game.players.find(
                        ({ id }) => !table.state.activePlayerIds.includes(id)
                    )?.id
                    return (
                        !!offTurn &&
                        diepenbrockTrainOwner(table.state) === offTurn &&
                        table.valid(offTurn).includes('GiveTrainOutOfTurn') &&
                        trainGiftCompanyIds(table.hydrated, offTurn).some(
                            (companyId) =>
                                controllingOwner(table.hydrated, companyId)?.playerId !== offTurn
                        )
                    )
                },
                { seeds: 40 }
            )
        )
    })

    it('a station step paused for the Kabinet-Rochussen’s owner', () => {
        const game = playUntil(
            4,
            11,
            (table) => {
                const ownerId = kabinetOwnerId(table.hydrated)
                const companyId = table.state.stationStep?.companyId
                return (
                    table.state.machineState === 'PlacingStation' &&
                    !table.state.kabinetRequest &&
                    !!ownerId &&
                    !!companyId &&
                    table.player !== ownerId &&
                    kabinetRequestable(table.hydrated, ownerId, companyId) &&
                    kabinetStations(table.hydrated, companyId).length > 0
                )
            },
            { seeds: 60 }
        )
        const ownerId = kabinetOwnerId(game.hydrated)
        const companyId = game.state.stationStep?.companyId
        game.act('RequestKabinet', { companyId, outOfTurn: true, supersedable: true }, ownerId)
        save('kabinet-paused', game)
    })

    it('a train to give', () => {
        save(
            'give-train',
            playUntil(4, 11, (table) => table.valid().includes('GiveTrain'), { seeds: 120 })
        )
    })

    it('a run with R trains and government stations', () => {
        save(
            'run-routes',
            playUntil(
                3,
                13,
                (table) =>
                    table.state.machineState === 'RunningTrains' &&
                    table.state.stations.some(
                        (station) => station.status === 'placed' && isGovernmentStation(station)
                    ) &&
                    trainsOwnedBy(table.hydrated, {
                        kind: 'company',
                        companyId: nextOperatingCompany(table.state) ?? ''
                    }).length > 1,
                { seeds: 40 }
            )
        )
    })

    it('a run with an R train beside another train', () => {
        save(
            'r-train-run',
            playUntil(
                4,
                13,
                (table) => {
                    if (table.state.machineState !== 'RunningTrains') return false
                    const companyId = nextOperatingCompany(table.state)
                    if (!companyId) return false
                    const trains = trainsOwnedBy(table.hydrated, {
                        kind: 'company',
                        companyId
                    })
                    // An R5, R4+1 or R4, not a P train, with another train to run beside it.
                    const isR = (definitionId: string) => /^R/.test(definitionId)
                    return trains.length > 1 && trains.some((train) => isR(train.definitionId))
                },
                { seeds: 40 }
            )
        )
    })

    it('a run whose plain trains meet at a stop', () => {
        // The bot's run is the autorouter's best: the position before one where two trains that are
        // not R trains both reach a city or town, which pays only the first (§16.3.1.2).
        const sharesStop = (game: Table): boolean => {
            const companyId = game.state.routeStep?.companyId
            if (game.state.machineState !== 'RunningTrains' || !companyId) return false
            const { result } = autorouter.solve(game.state, RouteRules1839, companyId, {
                timeLimitMs: 250
            })
            const plain = result.routes.filter((route) => !isRTrain(route.definitionId))
            const stops = plain.map(
                (route) =>
                    new Set(
                        route.visits
                            .filter((visit) => !Map1839.location(visit.locationId).stopGroup)
                            .map((visit) => `${visit.locationId}:${visit.nodeId}`)
                    )
            )
            return stops.some((first, index) =>
                stops.slice(index + 1).some((second) => [...first].some((id) => second.has(id)))
            )
        }
        for (let seed = 21; seed < 61; seed++) {
            const game = kit.table(4, seed)
            const random = new Random(seed)
            for (let count = 0; count < 4000 && game.state.machineState !== 'GameOver'; count++) {
                if (game.state.phaseId !== 'light-yellow' && sharesStop(game)) {
                    save('shared-stop', game)
                    return
                }
                const next = botMove(game, random)
                game.act(next.type, next.fields, next.playerId)
            }
        }
        throw new Error('No run shared a stop')
    })

    it('a local running through a city the government fills', () => {
        // The position before a local's best run passes through a city with no space left, a
        // government station among those filling it; majors may not pass it (§14.4).
        const passesGovernmentCity = (game: Table): boolean => {
            const companyId = game.state.routeStep?.companyId
            if (game.state.machineState !== 'RunningTrains' || !companyId || !isLocal(companyId))
                return false
            const { state } = game
            const { result } = autorouter.solve(state, RouteRules1839, companyId, {
                timeLimitMs: 250
            })
            const map = new StationPlacement(state, StationRules1839).mapState
            const blocked = (locationId: string, nodeId: string) => {
                const node = map.tile(locationId).face.nodes.find((entry) => entry.id === nodeId)
                if (node?.kind !== 'city') return false
                const here = state.stations.filter(
                    (station) =>
                        station.status === 'placed' &&
                        station.position.locationId === locationId &&
                        station.position.nodeId === nodeId
                )
                return (
                    here.length >= node.stationSlots &&
                    here.some((station) => isGovernmentStation(station)) &&
                    !here.some((station) => station.companyId === companyId)
                )
            }
            return result.routes.some((route) =>
                route.visits.slice(1, -1).some((visit) => blocked(visit.locationId, visit.nodeId))
            )
        }
        for (let seed = 21; seed < 81; seed++) {
            const game = kit.table(4, seed)
            const random = new Random(seed)
            for (let count = 0; count < 4000 && game.state.machineState !== 'GameOver'; count++) {
                if (passesGovernmentCity(game)) {
                    save('local-past-government', game)
                    return
                }
                const next = botMove(game, random)
                game.act(next.type, next.fields, next.playerId)
            }
        }
        throw new Error('No local ran through a city the government fills')
    })

    it('a run paying the Ruhrgebied double the off-board at its other end', () => {
        // The position before a major's best run ends at the Ruhrgebied and another off-board,
        // the Ruhrgebied paying twice that off-board, more than any stop on the route (§16.3.1).
        const paysDouble = (game: Table): boolean => {
            const companyId = game.state.routeStep?.companyId
            if (game.state.machineState !== 'RunningTrains' || !companyId || isLocal(companyId))
                return false
            const { result } = autorouter.solve(game.state, RouteRules1839, companyId, {
                timeLimitMs: 250
            })
            return result.routes.some((route) => {
                const paid = (locationId: string) =>
                    route.payments
                        .filter((payment) => payment.locationId === locationId)
                        .reduce((total, payment) => total + payment.amount, 0)
                const ends = [route.visits[0], route.visits[route.visits.length - 1]]
                const ruhr = ends.find((end) => RuhrgebiedIds1839.includes(end.locationId))
                const other = ends.find((end) => end !== ruhr)
                if (!ruhr || !other || !Map1839.location(other.locationId).stopGroup) return false
                const double = 2 * paid(other.locationId)
                const largest = Math.max(
                    ...route.visits
                        .filter((visit) => visit !== ruhr && visit !== other)
                        .map((visit) => paid(visit.locationId)),
                    paid(other.locationId)
                )
                return double > largest && paid(ruhr.locationId) === double
            })
        }
        for (let seed = 21; seed < 101; seed++) {
            const game = kit.table(4, seed)
            const random = new Random(seed)
            for (let count = 0; count < 4000 && game.state.machineState !== 'GameOver'; count++) {
                if (paysDouble(game)) {
                    save('ruhrgebied-double', game)
                    return
                }
                const next = botMove(game, random)
                game.act(next.type, next.fields, next.playerId)
            }
        }
        throw new Error('No run paid the Ruhrgebied double')
    })

    it('the purple phase', () => {
        save(
            'purple-phase',
            playUntil(
                4,
                13,
                (table) =>
                    table.state.phaseId === 'purple' &&
                    table.state.machineState === 'BuyingTrains' &&
                    table.valid().length > 1,
                { seeds: 40 }
            )
        )
    })
})
