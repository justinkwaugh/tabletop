import { describe, expect, it } from 'vitest'
import { undoableStagedSelection, type StagedSelectionState } from '@tabletop/frontend-components'
import { BidColour, Contract } from '@tabletop/vira'
import {
    BidStageOrder,
    CardsStageOrder,
    chosenCardsOf,
    pickBid,
    pickedBidOf,
    pickedToPlay,
    pickToPlay,
    PlayStageOrder,
    toggleCard,
    type BidSelectionValues,
    type CardsSelectionValues,
    type PlaySelectionValues
} from './stagedSelection.js'

// Undo as the session does it: through the selection it registers.
function undoable<T extends Record<string, unknown>>(
    order: Parameters<typeof undoableStagedSelection<T>>[0],
    start: StagedSelectionState<T>
) {
    let selection = start
    const registered = undoableStagedSelection<T>(
        order,
        () => selection,
        (next) => (selection = next)
    )
    return {
        hasManual: () => registered.hasManual(),
        undo: () => {
            registered.undo()
            return selection
        }
    }
}

describe('choosing cards to discard', () => {
    it('adds each chosen card, and takes one back out when it is chosen again', () => {
        let selection = toggleCard({}, 'hearts-Q')
        selection = toggleCard(selection, 'clubs-10')
        selection = toggleCard(selection, 'spades-7')
        selection = toggleCard(selection, 'hearts-Q')
        expect(chosenCardsOf(selection)).toEqual(['clubs-10', 'spades-7'])
    })

    it('takes back the latest press on Undo, a card taken out included', () => {
        let selection = toggleCard({}, 'hearts-Q')
        selection = toggleCard(selection, 'clubs-10')
        selection = toggleCard(selection, 'hearts-Q')
        const choice = undoable<CardsSelectionValues>(CardsStageOrder, selection)
        expect(chosenCardsOf(choice.undo())).toEqual(['hearts-Q', 'clubs-10'])
        expect(chosenCardsOf(choice.undo())).toEqual(['hearts-Q'])
        expect(chosenCardsOf(choice.undo())).toEqual([])
        expect(choice.hasManual()).toBe(false)
    })

    it('holds the thirteen cards vira discards', () => {
        let selection = {}
        for (let index = 0; index < 13; index++) {
            selection = toggleCard(selection, `card-${index}`)
        }
        expect(chosenCardsOf(selection)).toHaveLength(13)
    })
})

describe('picking a bid', () => {
    const bid = { contract: Contract.EightSpel, colour: BidColour.Colour }

    it('holds the bid as a manual stage, which Undo drops', () => {
        const pick = undoable<BidSelectionValues>(BidStageOrder, pickBid(bid))
        expect(pick.hasManual()).toBe(true)
        expect(pickedBidOf(pick.undo())).toBeUndefined()
        expect(pick.hasManual()).toBe(false)
    })

    it('replaces the pick when another bid is picked', () => {
        const solo = { contract: Contract.Solo6, colour: BidColour.Plain }
        expect(pickedBidOf(pickBid(solo))).toEqual(solo)
    })
})

describe('picking a card to play', () => {
    it('holds the picked card as a manual stage, which Undo drops', () => {
        const pick = undoable<PlaySelectionValues>(PlayStageOrder, pickToPlay('hearts-K'))
        expect(pickedToPlay(pickToPlay('hearts-K'))).toBe('hearts-K')
        expect(pick.hasManual()).toBe(true)
        expect(pickedToPlay(pick.undo())).toBeUndefined()
    })
})
