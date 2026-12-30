import { answerAttackOffer } from '@tabletop/feudum'
import { feudumTarget, pieceTarget, type BoardChip } from './boardOffer.js'
import type { TurnContext } from './cardModes.js'
import type { BoardAnswer } from './fightBoard.js'

/** R-3.14.1 */
export const FlipDefendChip: BoardChip = {
    kind: 'role',
    label: 'Flip Defend',
    art: [{ kind: 'card', card: 'defend' }],
    tone: 'amber'
}

export const LetItStand = 'Let it stand'

/** R-3.14.2, R-3.14-H3 */
export function royalImmunityChip(short: boolean): BoardChip {
    return {
        kind: 'role',
        label: `Royal Immunity${short ? ' · 1 food, short' : ''}`,
        art: [
            { kind: 'card', card: 'defend' },
            { kind: 'good', good: 'food', ...(short ? { short } : {}) }
        ],
        tone: 'amber'
    }
}

export const LetItGo = 'Let it go'

/** R-3.14.1 */
export function attackAnswerOf(
    { state, playerId }: TurnContext,
    answer: (flipDefend: boolean) => void
): BoardAnswer | undefined {
    const offer = answerAttackOffer(state, playerId)
    const { combat } = state.flow
    if (!offer || !combat) {
        return undefined
    }
    const { target, spaceId } = combat
    return {
        kind: 'attack',
        target: target.kind === 'feudum' ? feudumTarget(spaceId) : pieceTarget(target),
        holds: offer.holdsDefend,
        chip: FlipDefendChip,
        ...(offer.holdsDefend ? { press: () => answer(true) } : {}),
        cross: { label: LetItStand, press: () => answer(false) }
    }
}
