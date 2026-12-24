import { assert, assertExists, remove } from '@tabletop/common'
import { cardDefinition, hasImpact } from '../components/cards.js'
import { Empire } from '../components/empires.js'
import { Impact, MODES, Mode, UNIT_OF_MODE, UnitKind } from '../components/modes.js'
import { connectionsOf } from '../components/regions.js'
import type { Rules } from '../definition/gameConfig.js'
import { EffectKind, LossReason, RupeeReason, type Effect } from './effects.js'
import type { HydratedPaxGameState } from './gameState.js'
import { favorHolder } from './influence.js'
import { slotOf, type Payment } from './market.js'
import { PieceKind, SpyPost, type Piece } from './pieces.js'
import type { HydratedPaxPlayerState } from './playerState.js'
import { TaskKind, type Task, type TaskOf } from './tasks.js'

export enum Destination {
    Discards = 'discards',
    Hand = 'hand',
    Prize = 'prize'
}

// Pieces that can go to the place a task is filling, when the supply has run out.
export function sourcesFor(
    state: HydratedPaxGameState,
    task: TaskOf<TaskKind.Place> | TaskOf<TaskKind.PlaceGift>
): Piece[] {
    if (task.kind === TaskKind.Place && isCylinder(task.unit)) {
        const empire = state.getPlayerState(task.playerId).empire()
        return state.cylindersLeft(empire) > 0 ? [] : state.cylindersInPlay(empire)
    }
    return state.cubesLeft(task.playerId) > 0 ? [] : state.cubesInPlay(task.playerId)
}

export function isCylinder(unit: UnitKind): boolean {
    return unit === UnitKind.Army || unit === UnitKind.Road
}

// What a player would owe if these cards left the tableau, other than by a bribe.
export function owedFor(cardIds: readonly number[]): number {
    return cardIds
        .filter((cardId) => hasImpact(cardId, Impact.Leveraged))
        .reduce((sum, cardId) => sum + cardDefinition(cardId).rank, 0)
}

export function debtOptions(state: HydratedPaxGameState, playerId: string): Piece[] {
    const cards = state
        .getPlayerState(playerId)
        .tableau.map(({ cardId }): Piece => ({ kind: PieceKind.Card, cardId }))
    return [...state.cubesInPlay(playerId), ...cards]
}

export function overthrowOptions(
    state: HydratedPaxGameState,
    task: TaskOf<TaskKind.Overthrow>
): number[] {
    return state
        .getPlayerState(task.playerId)
        .tableau.map(({ cardId }) => cardDefinition(cardId))
        .filter((card) => card.mode === Mode.Political && card.region === task.region)
        .map((card) => card.id)
}

export function cardsByMode(player: HydratedPaxPlayerState): Map<Mode, number[]> {
    const cards = player.tableau.map(({ cardId }) => cardDefinition(cardId))
    return new Map(
        MODES.map((mode): [Mode, number[]] => [
            mode,
            cards.filter((card) => card.mode === mode).map((card) => card.id)
        ])
    )
}

export function rupeeSources(state: HydratedPaxGameState, playerId: string) {
    const playerIds = state.players
        .filter((player) => player.playerId !== playerId && player.rupees > 0)
        .map((player) => player.playerId)
    const cardIds = state.market
        .flat()
        .flatMap((card) => (card !== null && card.rupees > 0 ? [card.cardId] : []))
    return { playerIds, cardIds }
}

// Carries out what an action does to the table and everything that follows from it, noting each
// consequence. Anything that waits for a choice stays at the head of the state's tasks.
export class Affairs {
    readonly effects: Effect[] = []

    constructor(
        readonly state: HydratedPaxGameState,
        readonly rules: Rules
    ) {}

    giveRupees(playerId: string, amount: number, reason: RupeeReason) {
        if (amount === 0) return
        const player = this.state.getPlayerState(playerId)
        player.rupees += amount
        this.effects.push({ kind: EffectKind.Rupees, playerId, amount, reason })
    }

    payMarket(player: HydratedPaxPlayerState, payments: readonly Payment[]) {
        for (const { cardId, amount } of payments) {
            const slot = slotOf(this.state.market, cardId)
            assertExists(slot, 'Only a market card can take a payment')
            assert(player.rupees >= amount, 'The player cannot pay that much')
            player.rupees -= amount
            slot.card.rupees += amount
            if (!this.state.turn.paid.includes(cardId)) this.state.turn.paid.push(cardId)
            this.effects.push({ kind: EffectKind.MarketRupees, cardId, amount })
        }
    }

    setRegime(regime: Mode) {
        if (this.state.regime === regime) return
        this.state.regime = regime
        this.effects.push({ kind: EffectKind.Regime, regime })
    }

    // Takes a card out of a tableau: its spies go home, a leveraged one has to be paid for, and a
    // player left with nothing that ties them to an empire falls back on the Afghans.
    removeFromTableau(
        player: HydratedPaxPlayerState,
        cardId: number,
        destination: Destination,
        reason?: LossReason
    ) {
        const card = player.tableauCard(cardId)
        assertExists(card, 'That card is not in the tableau')
        remove(player.tableau, card)
        if (destination === Destination.Discards) this.state.discards.push(cardId)
        if (destination === Destination.Hand) {
            player.hand.push(cardId)
            this.effects.push({
                kind: EffectKind.CardTakenBack,
                playerId: player.playerId,
                cardId
            })
        }
        if (reason !== undefined) {
            this.effects.push({
                kind: EffectKind.CardLost,
                playerId: player.playerId,
                cardId,
                reason
            })
        }
        if (hasImpact(cardId, Impact.Leveraged)) this.callIn(player, cardId)
        this.checkDefaultLoyalty(player)
    }

    private callIn(player: HydratedPaxPlayerState, cardId: number) {
        const tasks: Task[] = [
            {
                kind: TaskKind.Debt,
                playerId: player.playerId,
                cardId,
                rupees: cardDefinition(cardId).rank
            }
        ]
        if (this.rules.favors) tasks.push({ kind: TaskKind.Investment, cardId })
        this.state.tasks.unshift(...tasks)
    }

    checkDefaultLoyalty(player: HydratedPaxPlayerState) {
        const tied =
            player.loyaltyCard !== undefined ||
            player.prizes.length > 0 ||
            player.patriots().length > 0
        if (tied || player.loyalty === Empire.Afghan) return
        this.declare(player, Empire.Afghan)
    }

    private declare(player: HydratedPaxPlayerState, empire: Empire) {
        player.loyalty = empire
        player.gifts = []
        this.effects.push({ kind: EffectKind.Loyalty, playerId: player.playerId, empire })
    }

    // Rule E4.5: a new loyalty costs the old one's Loyalty card, prizes, gifts and Patriots.
    changeLoyalty(player: HydratedPaxPlayerState, empire: Empire) {
        if (player.loyalty === empire) return
        this.declare(player, empire)
        player.loyaltyCard = undefined
        const given = player.prizes.filter((cardId) => cardDefinition(cardId).prize !== empire)
        player.prizes = player.prizes.filter((cardId) => !given.includes(cardId))
        this.state.discards.push(...given)
        const estranged = player
            .patriots()
            .filter((cardId) => cardDefinition(cardId).patriot !== empire)
        for (const cardId of estranged) {
            this.removeFromTableau(player, cardId, Destination.Discards, LossReason.Loyalty)
        }
    }

    // Takes one cube or cylinder of the player's or their empire's off the table.
    takeOff(playerId: string, empire: Empire, piece: Piece) {
        const state = this.state
        switch (piece.kind) {
            case PieceKind.Army:
                state.addArmies(piece.region, empire, -1)
                break
            case PieceKind.Road:
                state.addRoads(piece.connection, empire, -1)
                break
            case PieceKind.Tribe:
                state.addTribes(piece.region, playerId, -1)
                break
            case PieceKind.Spy:
                state.removeSpy(piece.cardId, playerId, piece.post)
                break
            case PieceKind.Gift:
                remove(state.getPlayerState(playerId).gifts, piece.gift)
                break
            case PieceKind.Card:
                this.removeFromTableau(
                    state.getPlayerState(playerId),
                    piece.cardId,
                    Destination.Discards
                )
        }
    }

    // Units a played card brings, in the order they are placed: the card's own, then those of its
    // Garrison and Informants.
    unitTasks(player: HydratedPaxPlayerState, cardId: number): Task[] {
        const card = cardDefinition(cardId)
        const place = (unit: UnitKind, count: number): Task => ({
            kind: TaskKind.Place,
            playerId: player.playerId,
            unit,
            count,
            cardId
        })
        const tasks = [place(UNIT_OF_MODE[card.mode], card.rank)]
        if (card.impacts.includes(Impact.Garrison)) tasks.push(place(UnitKind.Army, 1))
        if (card.impacts.includes(Impact.Informants)) tasks.push(place(UnitKind.Spy, 1))
        return tasks
    }

    tribesTask(player: HydratedPaxPlayerState, cardId: number, count: number): Task {
        return {
            kind: TaskKind.Place,
            playerId: player.playerId,
            unit: UnitKind.Tribe,
            count,
            cardId
        }
    }

    put(task: TaskOf<TaskKind.Place>, count: number) {
        const state = this.state
        const { region } = cardDefinition(task.cardId)
        switch (task.unit) {
            case UnitKind.Army:
                state.addArmies(region, state.getPlayerState(task.playerId).empire(), count)
                break
            case UnitKind.Tribe:
                state.addTribes(region, task.playerId, count)
                break
            case UnitKind.Spy:
                state.tableauCard(task.cardId).spies.push(
                    ...Array.from({ length: count }, () => ({
                        playerId: task.playerId,
                        post: SpyPost.Card
                    }))
                )
                break
            case UnitKind.Road:
                throw new Error('A road is placed on a connection of the player’s choice')
        }
    }

    settle(): Effect[] {
        while (this.state.tasks.length > 0) {
            const [task] = this.state.tasks
            if (!this.settleTask(task)) break
        }
        return this.effects
    }

    done(task: Task) {
        const index = this.state.tasks.indexOf(task)
        assert(index >= 0, 'That is already settled')
        this.state.tasks.splice(index, 1)
    }

    // Whether the task is out of the way, leaving the next one to settle.
    private settleTask(task: Task): boolean {
        switch (task.kind) {
            case TaskKind.Place:
                return this.settlePlacement(task)
            case TaskKind.PlaceGift:
                return this.settleGift(task)
            case TaskKind.Debt:
                return this.settleDebt(task)
            case TaskKind.Investment:
                return this.settleInvestment(task)
            case TaskKind.Overthrow:
                return this.settleOverthrow(task)
            case TaskKind.Rupee: {
                const { playerIds, cardIds } = rupeeSources(this.state, task.playerId)
                if (playerIds.length + cardIds.length > 0) return false
                this.done(task)
                return true
            }
            case TaskKind.Keep: {
                const player = this.state.getPlayerState(task.playerId)
                if ([...cardsByMode(player).values()].some((cards) => cards.length > 1))
                    return false
                this.done(task)
                return true
            }
            case TaskKind.Recall: {
                this.done(task)
                const player = this.state.getPlayerState(task.playerId)
                this.takeBack(
                    player,
                    player.tableau.map(({ cardId }) => cardId)
                )
                return true
            }
            case TaskKind.Shed: {
                if (this.state.getPlayerState(task.playerId).hand.length > 0) return false
                this.done(task)
                return true
            }
            case TaskKind.Trim: {
                const player = this.state.getPlayerState(task.playerId)
                if (player.tableau.length > player.tableauSize()) return false
                this.done(task)
                return true
            }
            case TaskKind.Answer:
                return false
        }
    }

    takeBack(player: HydratedPaxPlayerState, cardIds: readonly number[]) {
        for (const cardId of cardIds) this.removeFromTableau(player, cardId, Destination.Hand)
    }

    private settlePlacement(task: TaskOf<TaskKind.Place>): boolean {
        if (task.unit === UnitKind.Road) return false
        // A debt or a change of loyalty can cost the very card the spies were to stand on.
        if (task.unit === UnitKind.Spy && !this.state.ownerOf(task.cardId)) {
            this.done(task)
            return true
        }
        const empire = this.state.getPlayerState(task.playerId).empire()
        const supply = isCylinder(task.unit)
            ? this.state.cylindersLeft(empire)
            : this.state.cubesLeft(task.playerId)
        const count = Math.min(supply, task.count)
        if (count > 0) {
            this.put(task, count)
            this.effects.push({
                kind: EffectKind.Placed,
                playerId: task.playerId,
                unit: task.unit,
                count,
                region: cardDefinition(task.cardId).region,
                cardId: task.cardId,
                empire
            })
        }
        if (count === task.count) {
            this.done(task)
            return true
        }
        task.count -= count
        const sources = sourcesFor(this.state, task)
        if (sources.some((source) => !isWhereItGoes(source, task))) return false
        // Everything the supply lacks already stands where it would be placed.
        this.done(task)
        return true
    }

    private settleGift(task: TaskOf<TaskKind.PlaceGift>): boolean {
        if (this.state.cubesLeft(task.playerId) === 0) return false
        this.state.getPlayerState(task.playerId).gifts.push(task.gift)
        this.done(task)
        return true
    }

    // Rule glossary, Leveraged: the card's rank in rupees goes back to the box, and a cube or a
    // tableau card for each rupee lacking. With neither left the rest is forgiven.
    private settleDebt(task: TaskOf<TaskKind.Debt>): boolean {
        const player = this.state.getPlayerState(task.playerId)
        const paid = Math.min(player.rupees, task.rupees)
        if (paid > 0) this.giveRupees(player.playerId, -paid, RupeeReason.Debt)
        if (paid === task.rupees) {
            this.done(task)
            return true
        }
        task.rupees -= paid
        const options = debtOptions(this.state, player.playerId)
        if (options.length > 1) return false
        const [only] = options
        if (only === undefined) {
            this.effects.push({
                kind: EffectKind.Excused,
                playerId: player.playerId,
                rupees: task.rupees
            })
            this.done(task)
            return true
        }
        this.forfeit(task, only)
        return true
    }

    forfeit(task: TaskOf<TaskKind.Debt>, piece: Piece) {
        if (task.rupees === 1) this.done(task)
        else task.rupees -= 1
        this.effects.push({
            kind: EffectKind.PieceLost,
            playerId: task.playerId,
            piece,
            reason: LossReason.Debt
        })
        this.takeOff(task.playerId, this.state.getPlayerState(task.playerId).empire(), piece)
    }

    private settleInvestment(task: TaskOf<TaskKind.Investment>): boolean {
        this.done(task)
        const holder = favorHolder(this.state, Empire.British)
        if (holder) this.giveRupees(holder.playerId, 1, RupeeReason.Investment)
        return true
    }

    private settleOverthrow(task: TaskOf<TaskKind.Overthrow>): boolean {
        const options = overthrowOptions(this.state, task)
        if (options.length > 1) return false
        this.done(task)
        const [only] = options
        if (only !== undefined) {
            this.removeFromTableau(
                this.state.getPlayerState(task.playerId),
                only,
                Destination.Discards,
                LossReason.Overthrow
            )
        }
        return true
    }
}

// A unit that stands where the card would place one. Cole allows it to be "moved" there, which leaves
// everything as it is.
export function isWhereItGoes(
    source: Piece,
    task: Pick<TaskOf<TaskKind.Place>, 'unit' | 'cardId'>
): boolean {
    const { region } = cardDefinition(task.cardId)
    switch (source.kind) {
        case PieceKind.Army:
            return task.unit === UnitKind.Army && source.region === region
        case PieceKind.Tribe:
            return task.unit === UnitKind.Tribe && source.region === region
        case PieceKind.Spy:
            return (
                task.unit === UnitKind.Spy &&
                source.cardId === task.cardId &&
                source.post === SpyPost.Card
            )
        case PieceKind.Road:
            return task.unit === UnitKind.Road && connectionsOf(region).includes(source.connection)
        default:
            return false
    }
}
