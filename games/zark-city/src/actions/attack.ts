import * as Type from 'typebox'
import { Compile } from 'typebox/compile'
import { GameAction, HydratableAction } from '@tabletop/common'
import { ActionType } from '../definition/actions.js'
import type { HydratedZarkCityGameState } from '../model/gameState.js'
import { FactionId } from '../model/board.js'
import { Visibility } from '@tabletop/common'
import { holdsAll, PyramidSize } from '@tabletop/card-territory'
import { PieceId, Pyramid, STOCK } from '../model/board.js'
import { attackPoints, CardId } from '../model/cards.js'
import { isTurnFaction } from './acting.js'

export type AttackMetadata = Type.Static<typeof AttackMetadata>
export const AttackMetadata = Type.Object({
    removed: Pyramid,
    // The card it stood on.
    cardId: CardId,
    added: Type.Optional(PieceId),
    // The change drawn for points left over.
    drawn: Visibility.protect(Type.Array(CardId), { policy: Visibility.Policy.Actor }),
    drawnCount: Type.Integer({ minimum: 0, maximum: 2 })
})

export function attackTotal(cardIds: readonly number[]): number {
    return cardIds.reduce((total, cardId) => total + attackPoints(cardId), 0)
}

// Whether the cards pay for an attack on a pyramid of these pips, every card counting.
export function paysFor(cardIds: readonly number[], pips: number): boolean {
    const points = cardIds.map(attackPoints)
    if (points.some((point) => point === 0)) return false
    const total = attackTotal(cardIds)
    return total >= pips && total - Math.min(...points) < pips
}

// Points spent over a pyramid's size draw cards: this attack reveals cards when it does.
export function drawsChange(cardIds: readonly number[], pieceId: number): boolean {
    return attackTotal(cardIds) > STOCK.sizeOf(pieceId)
}

// The turn's option to demolish another colour's pyramid on or beside a card the player
// occupies, or convert it to one of theirs, spending face cards and aces worth at least its
// size. Every card spent must count, and points left over draw that many cards.
export type Attack = Type.Static<typeof Attack>
export const Attack = Type.Evaluate(
    Type.Intersect([
        Type.Omit(GameAction, ['playerId']),
        Type.Object({
            type: Type.Literal(ActionType.Attack),
            playerId: Type.String(),
            factionId: FactionId,
            pieceId: PieceId,
            cardIds: Type.Array(CardId, { minItems: 1, maxItems: 3 }),
            // Convert: the size of the player's pyramid put in its place.
            convertTo: Type.Optional(Type.Enum(PyramidSize)),
            metadata: Type.Optional(AttackMetadata)
        })
    ])
)

export const AttackValidator = Compile(Attack)

export function isAttack(action?: GameAction): action is Attack {
    return action?.type === ActionType.Attack
}

export class HydratedAttack extends HydratableAction<typeof Attack> implements Attack {
    declare type: ActionType.Attack
    declare playerId: string
    declare factionId: number
    declare pieceId: number
    declare cardIds: number[]
    declare convertTo?: PyramidSize
    declare metadata?: AttackMetadata

    constructor(data: Attack) {
        super(data, AttackValidator)
    }

    problem(state: HydratedZarkCityGameState): string | undefined {
        if (!isTurnFaction(state, this.playerId, this.factionId)) return 'It is not your turn'
        const victim = state.board.pyramid(this.pieceId)
        if (victim === undefined) return 'That pyramid is not on the board'
        if (STOCK.factionOf(victim.id) === this.factionId) return "Attack another colour's pyramid"
        if (!state.board.reaches(this.factionId, victim)) {
            return 'Attack beside or on a card you occupy'
        }
        if (new Set(this.cardIds).size !== this.cardIds.length) return 'Spend each card once'
        if (!holdsAll(state.faction(this.factionId).knownHand(), this.cardIds)) {
            return 'Those cards are not in your hand'
        }
        if (!paysFor(this.cardIds, STOCK.sizeOf(victim.id))) return 'Those cards do not pay for it'
        if (drawsChange(this.cardIds, victim.id) && this.revealsInfo !== true) {
            return 'This attack reveals cards'
        }
        if (this.convertTo !== undefined) {
            if (this.convertTo > STOCK.sizeOf(victim.id)) return 'Convert to its size or smaller'
            if (state.board.freePiece(this.factionId, this.convertTo) === undefined) {
                return 'You have none of that size left'
            }
        }
        return undefined
    }

    isValid(state: HydratedZarkCityGameState): boolean {
        return this.problem(state) === undefined
    }

    apply(state: HydratedZarkCityGameState) {
        if (!this.isValid(state)) throw Error('Invalid Attack action')
        const faction = state.faction(this.factionId)
        const victim = state.board.removePyramid(this.pieceId)
        faction.takeFromHand(this.cardIds)
        state.discard.push(...this.cardIds)
        let added: number | undefined
        if (this.convertTo !== undefined) {
            added = state.board.freePiece(this.factionId, this.convertTo)
            if (added === undefined) throw Error('A pyramid of the size is in the stash')
            state.board.addPyramid({ id: added, x: victim.x, y: victim.y })
        }
        const change = attackTotal(this.cardIds) - STOCK.sizeOf(victim.id)
        const drawn = change > 0 ? state.drawCards(change) : []
        faction.addToHand(drawn)
        this.metadata = {
            removed: victim,
            cardId: state.board.requireTerritory(victim).cardId,
            ...(added === undefined ? {} : { added }),
            drawn,
            drawnCount: drawn.length
        }
    }
}
