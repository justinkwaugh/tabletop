import { afterEach, describe, expect, it, vi } from 'vitest'
import { Role, seenPosition, UserStatus, type GameAction, type User } from '@tabletop/common'
import { RacedActionError } from './errors.js'
import { createSyntheticHost } from './tests/syntheticHost.js'

afterEach(() => vi.restoreAllMocks())

const GROUP = 'bids-1'
const admin: User = {
    id: 'admin',
    status: UserStatus.Active,
    roles: [Role.User, Role.Admin],
    externalIds: []
}
type Host = ReturnType<typeof createSyntheticHost>

/** What a client that hears nothing from now on would send with an Action. */
function clientOf(host: Host) {
    const state = host.state()
    const actions = structuredClone(host.actions())
    return (action: GameAction) =>
        host.apply(
            { ...action, index: state.actionCount },
            undefined,
            seenPosition(state, actions, action)
        )
}

describe('An Action chosen before its client heard of an Undo', () => {
    it('is refused on a position of the same length that its Player never saw', async () => {
        const host = createSyntheticHost({ activeSeats: 2 })
        const [first, second] = host.state().activePlayerIds
        await host.apply(host.tally('t1', first))
        const send = clientOf(host)
        await host.undo('t1', first)
        await host.apply(host.tally('t2', first, undefined, { board: true }))
        const before = host.summary()

        await expect(send(host.step('s1', second))).rejects.toThrow(RacedActionError)
        expect(host.summary()).toEqual(before)

        await clientOf(host)(host.step('s1', second))
        expect(host.actions().map(({ id }) => id)).toEqual(expect.arrayContaining(['t2', 's1']))
    })

    it('is refused as a sequenced Action too', async () => {
        const host = createSyntheticHost({ activeSeats: 2 })
        const [first, second] = host.state().activePlayerIds
        await host.apply(host.tally('t1', first))
        const send = clientOf(host)
        await host.undo('t1', first)
        await host.apply(host.tally('t2', first))

        await expect(send(host.tally('t3', second))).rejects.toThrow(RacedActionError)
    })

    it('stands as a declaration', async () => {
        const host = createSyntheticHost({ activeSeats: 2 })
        const [first] = host.state().activePlayerIds
        await host.apply(host.tally('t1', first))
        const send = clientOf(host)
        await host.undo('t1', first)
        await host.apply(host.tally('t2', first))

        await send(host.note('n1', 'p3', 'later'))
        expect(host.actions().at(-1)?.id).toBe('n1')
    })
})

describe('An Action of a Simultaneous Action Group', () => {
    async function openBidding() {
        const host = createSyntheticHost({ activeSeats: 3 })
        await host.apply(host.draw('d1', 'p1'))
        return host
    }
    const ids = (host: Host) => host.actions().map(({ id }) => id)

    it('stands whatever the others undo and do within the group', async () => {
        const host = await openBidding()
        await host.apply(host.bid('b1', 'p1', 5, GROUP))
        const send = clientOf(host)
        await host.undo('b1', 'p1')
        await host.apply(host.bid('b1-again', 'p1', 7, GROUP))

        const { checksum } = await send(host.bid('b2', 'p2', 6, GROUP))

        expect(ids(host).slice(-2)).toEqual(['b1-again', 'b2'])
        expect(checksum).toBe(host.state().actionChecksum)
    })

    it('reads no history while its client is up to date', async () => {
        const host = await openBidding()
        const send = clientOf(host)
        const ranges = vi.mocked(host.store.findActionRangeForGame)
        ranges.mockClear()
        await send(host.bid('b1', 'p1', 5, GROUP))
        expect(ranges).not.toHaveBeenCalled()
    })

    it('is refused once what opened the group was undone', async () => {
        const host = await openBidding()
        await host.apply(host.bid('b1', 'p1', 5, GROUP))
        const send = clientOf(host)
        await host.undo('d1', admin)
        await host.apply(host.draw('d2', 'p1'))

        await expect(send(host.bid('b2', 'p2', 6, GROUP))).rejects.toThrow(RacedActionError)
    })
})

describe('An Action chosen before its client heard of a replaced declaration', () => {
    it.each([
        ['a turn', undefined],
        ['an Action of a group', GROUP]
    ])('is still taken as %s', async (_, group) => {
        const host = createSyntheticHost({ activeSeats: 3 })
        await host.apply(host.note('n1', 'p3', 'first'))
        await host.apply(host.draw('d1', 'p1'))
        const send = clientOf(host)
        await host.apply(host.note('n2', 'p3', 'second', undefined, 'n1'))

        await send(host.bid('b1', 'p2', 5, group))

        expect(host.actions().at(-1)?.id).toBe('b1')
    })
})
