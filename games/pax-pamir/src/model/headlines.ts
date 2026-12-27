import { assertExists } from '@tabletop/common'
import { cardDefinition } from '../components/cards.js'
import { Empire } from '../components/empires.js'
import {
    BAD_WEATHER_HEADLINES,
    Headline,
    ISOLATED_BY,
    RESURGENTS
} from '../components/khyberKnives.js'
import { Mode } from '../components/modes.js'
import { REGIONS, Region, connectionsOf } from '../components/regions.js'
import type { Affairs } from './affairs.js'
import { EffectKind, RupeeReason } from './effects.js'
import type { HydratedPaxGameState } from './gameState.js'
import { favorHolder, rulerOf } from './influence.js'
import { PieceKind, type MapUnit, type Piece } from './pieces.js'
import { TaskKind, type Task, type TaskOf } from './tasks.js'

export const REINFORCEMENTS = 3
export const RIOT_LOSSES = 4

export type StandingUnits = { unit: MapUnit; count: number }

// The units a player chooses from when some have to leave the map.
export function withdrawable(
    state: HydratedPaxGameState,
    { empire, region }: Pick<TaskOf<TaskKind.Withdraw>, 'empire' | 'region'>
): StandingUnits[] {
    const regions = region === undefined ? REGIONS : [region]
    const connections = [...new Set(regions.flatMap((each) => connectionsOf(each)))]
    const empires = empire === undefined ? Object.values(Empire) : [empire]
    const owners = empire === undefined ? state.turnManager.turnOrder : []
    const units: StandingUnits[] = [
        ...regions.flatMap((each) => [
            ...empires.map((of): StandingUnits => ({
                unit: { kind: PieceKind.Army, region: each, empire: of },
                count: state.armies(each, of)
            })),
            ...owners.map((playerId): StandingUnits => ({
                unit: { kind: PieceKind.Tribe, region: each, playerId },
                count: state.tribes(each, playerId)
            }))
        ]),
        ...connections.flatMap((connection) =>
            empires.map((of): StandingUnits => ({
                unit: { kind: PieceKind.Road, connection, empire: of },
                count: state.roads(connection, of)
            }))
        )
    ]
    return units.filter(({ count }) => count > 0)
}

// What a player can lose to Europe Frustrated.
export function sacrifices(state: HydratedPaxGameState, playerId: string): Piece[] {
    const player = state.getPlayerState(playerId)
    return [
        ...player.patriots().map((cardId): Piece => ({ kind: PieceKind.Card, cardId })),
        ...player.gifts.map((gift): Piece => ({ kind: PieceKind.Gift, gift }))
    ]
}

// Carries out a Headline, bought by a player or gone from the market with nobody to stop it. What needs
// a choice goes to the head of the state's tasks.
export function report(affairs: Affairs, headline: Headline, buyerId?: string) {
    const { state } = affairs
    const turnPlayerId = state.turnPlayerId()
    assertExists(turnPlayerId, 'Headlines come up in a turn')
    const order = [turnPlayerId, ...state.playersAfter(turnPlayerId).slice(0, -1)]
    const tasks: Task[] = []
    // Units an empire loses are of the buyer's choice, or of whoever has the most influence in it.
    const shrink = (empire: Empire, count: number) => {
        affairs.changePool(empire, -count)
        const excess = -state.cylindersLeft(empire)
        const holder = favorHolder(state, empire)?.playerId
        if (excess > 0) {
            tasks.push({
                kind: TaskKind.Withdraw,
                playerId: buyerId ?? holder ?? turnPlayerId,
                cardId: headline,
                count: excess,
                empire
            })
        }
    }
    const pay = (empire?: Empire, rupees = 2) => {
        for (const playerId of order) {
            if (empire !== undefined && state.getPlayerState(playerId).loyalty !== empire) continue
            affairs.giveRupees(playerId, rupees, RupeeReason.Headline)
        }
    }

    switch (headline) {
        case Headline.SplendidIsolation:
        case Headline.BritainRecoils:
            shrink(Empire.British, 4)
            affairs.changePool(Empire.Afghan, 1)
            break
        case Headline.RussoTurkishWar:
            shrink(Empire.Russian, 2)
            affairs.changePool(Empire.Afghan, 1)
            break
        case Headline.LadySaleCaptured:
            affairs.changePool(Empire.British, 2)
            affairs.changePool(Empire.Afghan, 1)
            break
        case Headline.WomenOfKabul:
            affairs.changePool(Empire.Afghan, 2)
            for (const player of state.loyalPlayers(Empire.British)) {
                sendSpiesHome(affairs, player.playerId, Region.Kabul)
            }
            break
        case Headline.OutrageInKabul:
            affairs.changePool(Empire.Afghan, 2)
            pay(Empire.Afghan)
            break
        case Headline.SlaveryAbolitionAct:
            affairs.changePool(Empire.British, 2)
            pay(Empire.British)
            break
        case Headline.ConfidenceFailure:
            for (const playerId of order) {
                const count = Math.floor(state.getPlayerState(playerId).hand.length / 2)
                if (count > 0) tasks.push({ kind: TaskKind.Drop, playerId, count })
            }
            break
        case Headline.PersianImperialism: {
            affairs.changePool(Empire.Russian, 2)
            affairs.endHeadline(Headline.PersianIsolationism)
            const ruler = rulerOf(state, Region.Persia)
            if (ruler) {
                tasks.push({
                    kind: TaskKind.Reinforce,
                    playerId: ruler.playerId,
                    region: Region.Persia,
                    count: REINFORCEMENTS
                })
            }
            break
        }
        case Headline.FamineInIndia:
            affairs.setRegime(Mode.Military)
            break
        case Headline.BenignNeglect:
            pay(undefined, 1)
            affairs.setRegime(Mode.Economic)
            break
        case Headline.TranscaspianIsolationism:
        case Headline.PersianIsolationism: {
            const region = ISOLATED_BY.get(headline)
            assertExists(region, 'An isolationism closes a region')
            for (const { unit, count } of withdrawable(state, { region })) {
                if (unit.kind !== PieceKind.Road) affairs.removeUnit(unit, count)
            }
            break
        }
        case Headline.RiotsInKabul: {
            const ruler = rulerOf(state, Region.Kabul)
            if (ruler) {
                tasks.push({
                    kind: TaskKind.Withdraw,
                    playerId: ruler.playerId,
                    cardId: headline,
                    count: RIOT_LOSSES,
                    region: Region.Kabul
                })
            }
            break
        }
        case Headline.EuropeFrustrated:
            for (const empire of [Empire.Russian, Empire.British]) {
                const holder = favorHolder(state, empire)
                if (holder) tasks.push({ kind: TaskKind.GiveUp, playerId: holder.playerId })
            }
            break
        case Headline.IncreasingOverhead:
            tasks.push(...order.map((playerId): Task => ({ kind: TaskKind.Overhead, playerId })))
            break
    }
    if (RESURGENTS.includes(headline)) {
        let rupees = 0
        for (const playerId of order) {
            const half = Math.floor(state.getPlayerState(playerId).rupees / 2)
            affairs.giveRupees(playerId, -half, RupeeReason.Headline)
            rupees += half
        }
        lasting(state).push({ cardId: headline, rupees })
    } else if (headline === Headline.BadWeather) {
        lasting(state).push({ cardId: headline, left: BAD_WEATHER_HEADLINES })
    } else if (headline === Headline.FamineInIndia || ISOLATED_BY.has(headline)) {
        lasting(state).push({ cardId: headline })
    } else {
        state.discards.push(headline)
    }
    state.tasks.unshift(...tasks)
}

function lasting(state: HydratedPaxGameState) {
    return (state.headlines ??= [])
}

// Every Headline that is bought or leaves the market, sabotaged or not, brings better weather.
export function clearWeather(affairs: Affairs) {
    const weather = affairs.state.headline(Headline.BadWeather)
    if (weather?.left === undefined) return
    weather.left -= 1
    if (weather.left === 0) affairs.endHeadline(Headline.BadWeather)
}

// Once a Topple that was bought is resolved, what lasted until it is over. The rupees kept are shared
// out evenly, and what is left over is lost (Cole, 1659961).
export function closeChapter(affairs: Affairs) {
    const { state } = affairs
    for (const { cardId, rupees } of [...lasting(state)]) {
        if (cardId === Headline.BadWeather) continue
        affairs.endHeadline(cardId)
        const share = Math.floor((rupees ?? 0) / state.players.length)
        for (const playerId of state.turnManager.turnOrder) {
            affairs.giveRupees(playerId, share, RupeeReason.Headline)
        }
    }
}

function sendSpiesHome(affairs: Affairs, playerId: string, region: Region) {
    const seats = affairs.state
        .spySeats(playerId)
        .filter(({ card }) => cardDefinition(card.cardId).region === region)
    for (const cardId of new Set(seats.map(({ card }) => card.cardId))) {
        const { spies } = affairs.state.tableauCard(cardId)
        const lost = spies.filter((spy) => spy.playerId === playerId)
        for (const spy of lost) spies.splice(spies.indexOf(spy), 1)
        affairs.effects.push({
            kind: EffectKind.SpiesLost,
            playerId,
            cardId,
            count: lost.length
        })
    }
    if (seats.length > 0) affairs.harm(playerId)
}
