import { sizeName, type Space, targetSpaceOf } from '@tabletop/card-territory'
import { assertExists } from '@tabletop/common'
import { CHOOSE, pieceTargetKey, spaceTargetKey } from '@tabletop/card-territory-ui'
import {
    attackOutcome,
    cardName,
    grownPiece,
    type HydratedZarcanaGameState,
    isLegalUse,
    Power,
    type PowerUse,
    recallable,
    STOCK,
    UseKind,
    usedPower
} from '@tabletop/zarcana'
import { cardInSentence, sizeWord } from './names.js'

// A use of the power being used, as the player picks it: the pyramid using it, what it acts on
// on the board (a pyramid or a space; none for a draw or a trade), and how it reads in the list
// of what can be done there; and, where it sends something, the space it goes to, chosen after.
export type UseChoice = {
    key: string
    use: PowerUse
    minion?: number
    target?: string
    destination?: string
    label: string
}

// The card face up on a space, as a sentence names it.
export function territoryName(state: HydratedZarcanaGameState, space: Space): string {
    const cardId = state.board.faceUpCard(space)
    return cardId === undefined ? 'the territory' : cardInSentence(cardId)
}

// Whether a use does just what another on offer does: the Tower discarding a card whoever stands on
// it, where nobody does.
export function saysTheSame(state: HydratedZarcanaGameState, use: PowerUse): boolean {
    if (use.kind !== UseKind.AttackCard || !use.regardless) return false
    return isLegalUse(state, { kind: use.kind, minionId: use.minionId })
}

// A choice's label, in the family's words for the deeds its titles share (CHOOSE): the target
// the prompt has named called "it".
export function useChoice(
    state: HydratedZarcanaGameState,
    use: PowerUse,
    playerName: (playerId: string) => string
): UseChoice {
    const key = JSON.stringify(use)
    if (use.kind === UseKind.Copy) {
        const cardId = state.board.faceUpCard(use)
        return {
            key,
            use,
            target: spaceTargetKey(use),
            label: CHOOSE.use(cardId === undefined ? undefined : cardName(cardId))
        }
    }
    const minion = state.board.requirePyramid(use.minionId)
    const base = { key, use, minion: use.minionId }
    const target = targetSpaceOf(minion)
    // A pyramid added is the player's own colour.
    const color = state.faction(STOCK.factionOf(use.minionId)).color
    switch (use.kind) {
        case UseKind.Grow: {
            const grown = grownPiece(state, use.pieceId)
            assertExists(grown, 'A pyramid that can grow')
            return {
                ...base,
                target: pieceTargetKey(use.pieceId),
                label: CHOOSE.growTo(sizeName(STOCK.sizeOf(grown)))
            }
        }
        case UseKind.Clone:
            return {
                ...base,
                target: spaceTargetKey(target),
                label: CHOOSE.addPyramid(sizeWord(use.size), color)
            }
        case UseKind.Move:
            return { ...base, target: spaceTargetKey(use), label: CHOOSE.moveHere }
        case UseKind.Build: {
            const label =
                use.cardId === undefined
                    ? usedPower(state.requireFrame().power, UseKind.Build) === Power.WheelOfFortune
                        ? `${CHOOSE.layTopCard} face down`
                        : CHOOSE.layTopCard
                    : CHOOSE.lay(cardInSentence(use.cardId))
            return { ...base, target: spaceTargetKey(target), label }
        }
        case UseKind.Attack: {
            const power = usedPower(state.requireFrame().power, use.kind)
            const outcome = attackOutcome(state, power, use.pieceId)
            const blow = outcome.destroyed
                ? CHOOSE.destroy()
                : CHOOSE.shrinkTo(sizeName(STOCK.sizeOf(outcome.to)))
            const label = use.demand
                ? `${blow} and demand ${use.demand} card${use.demand > 1 ? 's' : ''}`
                : blow
            return { ...base, target: pieceTargetKey(use.pieceId), label }
        }
        case UseKind.AttackCard:
            return {
                ...base,
                target: spaceTargetKey(target),
                label: CHOOSE.destroyTerritory(territoryName(state, target))
            }
        case UseKind.Convert: {
            const same = use.size === STOCK.sizeOf(use.pieceId)
            return {
                ...base,
                target: pieceTargetKey(use.pieceId),
                label: CHOOSE.replace(same ? undefined : sizeWord(use.size))
            }
        }
        case UseKind.DestroySpace:
            return {
                ...base,
                target: spaceTargetKey(minion),
                label: `${CHOOSE.destroyTerritory(territoryName(state, minion))} and every pyramid on it`
            }
        case UseKind.PlaceInWasteland:
            return {
                ...base,
                target: spaceTargetKey(use),
                label: CHOOSE.addPyramid(sizeWord(use.size), color)
            }
        case UseKind.ReorientAround: {
            const [change] = use.facings
            return {
                ...base,
                target: change ? pieceTargetKey(change.pieceId) : undefined,
                label: CHOOSE.turnIt
            }
        }
        case UseKind.Trade:
            return { ...base, label: CHOOSE.tradeHands(playerName(use.withPlayerId)) }
        // The Magician draws one card, and the High Priestess one at a time: the panel says how many.
        // With none to draw, or no room for one, her extra turn is left.
        case UseKind.Draw: {
            if (use.count === 0) return { ...base, label: 'Take another turn' }
            const star = state.requireFrame().power === Power.Star
            return { ...base, label: star ? `Draw ${use.count}` : 'Draw' }
        }
        case UseKind.Recall:
            return {
                ...base,
                label: CHOOSE.take(recallable(state).slice(0, use.count).map(cardName))
            }
        case UseKind.Transport:
            return {
                ...base,
                target: spaceTargetKey(minion),
                destination: spaceTargetKey(use),
                label: CHOOSE.send(territoryName(state, minion))
            }
    }
}
