import {
    FACINGS,
    neighbours,
    PYRAMID_SIZES,
    sameSpace,
    type Space,
    spaceOf,
    targetSpaceOf
} from '@tabletop/card-territory'
import { STOCK } from './board.js'
import type { HydratedZarcanaGameState } from './gameState.js'
import { Power } from './powers.js'
import {
    copyable,
    devilSpaces,
    drawAtOnce,
    isLegalUse,
    type PowerUse,
    recallLimit,
    UseKind,
    usedPower,
    usesOfPower
} from './uses.js'

// Every use of the current power that the rules allow, one choice of each kind: the Devil turns
// one pyramid, a draw takes as many as it may.
export function* legalUses(state: HydratedZarcanaGameState): Generator<PowerUse> {
    for (const use of possibleUses(state)) {
        if (isLegalUse(state, use)) yield use
    }
}

export function hasLegalUse(state: HydratedZarcanaGameState): boolean {
    return !legalUses(state).next().done
}

function* possibleUses(state: HydratedZarcanaGameState): Generator<PowerUse> {
    const frame = state.currentFrame()
    if (frame === undefined) return
    for (const kind of usesOfPower(frame.power)) {
        if (kind === UseKind.Copy) {
            for (const space of copyable(state)) yield { kind, ...space }
            continue
        }
        for (const minionId of state.minionIds()) yield* usesBy(state, kind, minionId)
    }
}

function* usesBy(
    state: HydratedZarcanaGameState,
    kind: Exclude<UseKind, UseKind.Copy>,
    minionId: number
): Generator<PowerUse> {
    const minion = state.board.requirePyramid(minionId)
    const target = targetSpaceOf(minion)
    const inTarget = state.board.pyramidsAt(target).map((piece) => piece.id)
    const power = usedPower(state.requireFrame().power, kind)
    switch (kind) {
        case UseKind.Grow:
            for (const pieceId of inTarget) yield { kind, minionId, pieceId }
            return
        case UseKind.Clone:
            for (const size of PYRAMID_SIZES) yield { kind, minionId, size }
            return
        case UseKind.Move:
            for (const space of moveDestinations(state, power, minion, target)) {
                yield { kind, minionId, ...space }
            }
            return
        case UseKind.Build:
            yield { kind, minionId }
            if (power === Power.Sun) {
                for (const cardId of state.turnFaction().knownHand()) {
                    yield { kind, minionId, cardId }
                }
            }
            return
        case UseKind.Attack:
            for (const pieceId of inTarget) {
                yield { kind, minionId, pieceId }
                if (power === Power.Death) yield { kind, minionId, pieceId, combined: true }
                if (power === Power.Emperor) {
                    for (const demand of [3, 2, 1]) yield { kind, minionId, pieceId, demand }
                }
            }
            return
        case UseKind.AttackCard:
            yield { kind, minionId }
            if (power === Power.Tower) yield { kind, minionId, regardless: true }
            return
        case UseKind.Convert:
            for (const pieceId of inTarget) {
                for (const size of PYRAMID_SIZES) yield { kind, minionId, pieceId, size }
            }
            return
        case UseKind.DestroySpace:
            yield { kind, minionId }
            return
        case UseKind.PlaceInWasteland:
            for (const space of state.board.wastelands()) {
                for (const size of PYRAMID_SIZES) yield { kind, minionId, ...space, size }
            }
            return
        case UseKind.ReorientAround:
            for (const space of devilSpaces(minion)) {
                for (const piece of state.board.pyramidsAt(space)) {
                    for (const facing of FACINGS) {
                        if (facing === piece.facing) continue
                        yield { kind, minionId, facings: [{ pieceId: piece.id, facing }] }
                    }
                }
            }
            return
        case UseKind.Trade:
            for (const faction of state.factions) {
                if (faction.id !== STOCK.factionOf(minionId)) {
                    yield { kind, minionId, factionId: faction.id }
                }
            }
            return
        case UseKind.Draw:
            yield { kind, minionId, count: drawAtOnce(state, power) }
            return
        case UseKind.Recall:
            for (let count = recallLimit(state); count >= 1; count--) {
                yield { kind, minionId, count }
            }
            return
        case UseKind.Transport:
            for (const space of [
                ...state.board.territories.map(spaceOf),
                ...state.board.wastelands()
            ]) {
                yield { kind, minionId, ...space }
            }
            return
    }
}

function moveDestinations(
    state: HydratedZarcanaGameState,
    power: Power,
    from: Space,
    target: Space
): Space[] {
    if (power === Power.Rod) return [target]
    if (power === Power.Gateway) {
        return state.board.territories.map(spaceOf).filter((space) => !sameSpace(space, from))
    }
    return neighbours(from)
}
