import { afterEach, describe, expect, it, vi } from 'vitest'
import { ActionRelation, relationTo, seenPosition, type GameAction } from '@tabletop/common'
import { DisallowedUndoError, RacedActionError } from './errors.js'
import { createSyntheticHost } from './tests/syntheticHost.js'

afterEach(() => vi.restoreAllMocks())

const GROUP = 'bids-1'
type Host = ReturnType<typeof createSyntheticHost>

enum Outcome {
    Taken = 'taken',
    Refused = 'refused'
}
enum RedoLeft {
    Redo = 'redo',
    Replay = 'replay',
    Nothing = 'nothing'
}

type Example = {
    relation: ActionRelation
    name: string
    /** The last Action it leads to is the one in the relation. */
    play: (host: Host) => GameAction
    late: Outcome
    undo: Outcome
    /** After an Undo it did not block. */
    remains?: boolean
    redo: RedoLeft
}

const examples: Example[] = [
    {
        relation: ActionRelation.Stands,
        name: 'another’s declaration',
        play: (host) => host.note('other', 'p3', 'hello'),
        late: Outcome.Taken,
        undo: Outcome.Taken,
        remains: true,
        redo: RedoLeft.Redo
    },
    {
        relation: ActionRelation.Beside,
        name: 'another’s move of the group',
        play: (host) => host.bid('other', 'p2', 6, GROUP),
        late: Outcome.Taken,
        undo: Outcome.Taken,
        remains: true,
        redo: RedoLeft.Redo
    },
    {
        relation: ActionRelation.Result,
        name: 'what another’s move of the group led to',
        play: (host) => host.bid('other', 'p2', 0, GROUP),
        late: Outcome.Taken,
        undo: Outcome.Taken,
        remains: true,
        redo: RedoLeft.Redo
    },
    {
        relation: ActionRelation.OwnBeside,
        name: 'the Player’s next move of the group',
        play: (host) => host.bid('other', 'p1', 7, GROUP),
        late: Outcome.Taken,
        undo: Outcome.Taken,
        remains: false,
        redo: RedoLeft.Replay
    },
    {
        relation: ActionRelation.Own,
        name: 'the Player’s move outside the group',
        play: (host) => host.tally('other', 'p1'),
        late: Outcome.Refused,
        undo: Outcome.Taken,
        remains: false,
        redo: RedoLeft.Replay
    },
    {
        relation: ActionRelation.After,
        name: 'another’s move that has nothing to do with it',
        play: (host) => host.bid('other', 'p2', 6),
        late: Outcome.Taken,
        undo: Outcome.Refused,
        redo: RedoLeft.Nothing
    },
    {
        relation: ActionRelation.After,
        name: 'another’s move that changes what it means',
        play: (host) => host.step('other', 'p2'),
        late: Outcome.Refused,
        undo: Outcome.Refused,
        redo: RedoLeft.Nothing
    },
    {
        relation: ActionRelation.Instructed,
        name: 'the turn the Player’s own instruction plays at once',
        play: (host) => host.note('other', 'p1', 'auto step'),
        late: Outcome.Refused,
        undo: Outcome.Taken,
        remains: false,
        redo: RedoLeft.Nothing
    }
]

/** p1's move is `mine`, and all three may bid at once. */
async function openBidding() {
    const host = createSyntheticHost({ activeSeats: 3 })
    await host.apply(host.draw('d1', 'p1'))
    return { host, mine: () => host.bid('mine', 'p1', 5, GROUP) }
}

const outcome = (attempt: Promise<unknown>, refusal: new (...args: never[]) => Error) =>
    attempt.then(
        () => Outcome.Taken,
        (error: unknown) => {
            if (error instanceof refusal) return Outcome.Refused
            throw error
        }
    )

const has = (host: Host, id: string) => host.actions().some((action) => action.id === id)

describe('Action Relations on the host', () => {
    it('are all here, but for those that need a turn or a plan', () => {
        const shown = new Set(examples.map(({ relation }) => relation))
        expect(Object.values(ActionRelation).filter((relation) => !shown.has(relation))).toEqual([
            ActionRelation.Planned,
            ActionRelation.OthersInstructed
        ])
    })

    it.each(examples)('$relation: $name', async ({ relation, play, late, undo, remains, redo }) => {
        const arriving = await openBidding()
        const chosenOn = arriving.host.state()
        const mine = arriving.mine()
        const seen = seenPosition(chosenOn, structuredClone(arriving.host.actions()), mine)
        await arriving.host.apply(play(arriving.host))
        const recorded = arriving.host.actions()
        expect(relationTo(mine, recorded, recorded.length - 1)).toBe(relation)
        const sent = arriving.host.apply(mine, undefined, seen)
        expect(await outcome(sent, RacedActionError)).toBe(late)
        expect(has(arriving.host, 'mine')).toBe(late === Outcome.Taken)

        const undoing = await openBidding()
        await undoing.host.apply(undoing.mine())
        await undoing.host.apply(play(undoing.host))
        const types = undoing.host.actions().map(({ type }) => type)
        const undone = undoing.host.undo('mine', 'p1')
        expect(await outcome(undone, DisallowedUndoError)).toBe(undo)
        if (undo === Outcome.Taken) {
            expect(has(undoing.host, 'other')).toBe(remains)
            if (remains) {
                expect(undoing.host.actions().map(({ type }) => type)).toEqual(
                    types.toSpliced(types.indexOf('bid'), 1)
                )
            }
        }

        const redoing = await openBidding()
        await redoing.host.apply(redoing.mine())
        await redoing.host.apply(redoing.host.bid('mine-too', 'p1', 8, GROUP))
        await redoing.host.undo('mine', 'p1', true)
        expect(redoing.host.replay.metadata().holders.p1.redo).toBeDefined()
        await redoing.host.apply(play(redoing.host))
        const { redo: keptRedo, replay } = redoing.host.replay.metadata().holders.p1 ?? {}
        expect([keptRedo && RedoLeft.Redo, replay && RedoLeft.Replay].find(Boolean)).toBe(
            redo === RedoLeft.Nothing ? undefined : redo
        )
    })

    it('refuses a second move of the group once the rules have gone on since the first', async () => {
        const { host, mine } = await openBidding()
        const chosenOn = host.state()
        const late = mine()
        const seen = seenPosition(chosenOn, structuredClone(host.actions()), late)
        await host.apply(host.bid('first', 'p1', 7, GROUP))
        await host.apply(host.bid('last', 'p2', 0, GROUP))
        const reopened = host.summary()
        await expect(host.apply(late, undefined, seen)).rejects.toBeInstanceOf(RacedActionError)
        expect(host.summary()).toEqual(reopened)
    })

    it('refuses a turn from a client that is ahead of the host', async () => {
        const { host } = await openBidding()
        await host.apply(host.note('n1', 'p3', 'hello'))
        const turn = host.step('turn', 'p1')
        const seen = seenPosition(host.state(), structuredClone(host.actions()), turn)
        await host.undo('n1', 'p3')
        await expect(host.apply(turn, undefined, seen)).rejects.toBeInstanceOf(RacedActionError)
        expect(has(host, 'turn')).toBe(false)
    })

    it.each([
        { by: 'a move of the group', group: GROUP, redo: true },
        { by: 'any other move', group: undefined, redo: false }
    ])('keeps a Redo through another’s Undo of $by: $redo', async ({ group, redo }) => {
        const { host, mine } = await openBidding()
        await host.apply(host.bid('other', 'p2', 6, group))
        await host.apply(mine())
        await host.undo('mine', 'p1', true)
        await host.undo('other', 'p2')
        const kept = host.replay.metadata().holders.p1?.redo
        expect(kept).toEqual(
            redo ? { anchorActionIndex: host.state().actionCount, groupId: GROUP } : undefined
        )
    })
})
