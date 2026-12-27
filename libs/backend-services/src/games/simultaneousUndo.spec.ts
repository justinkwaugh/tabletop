import { afterEach, describe, expect, it, vi } from 'vitest'
import {
    assert,
    assertExists,
    Role,
    SimultaneousAuctionValidator,
    UserStatus,
    type User
} from '@tabletop/common'
import { SyntheticDefinition as Definition } from './tests/syntheticGame.js'
import { createSyntheticHost, syntheticUser } from './tests/syntheticHost.js'

afterEach(() => vi.restoreAllMocks())

const GROUP = 'bids-1'
const admin: User = {
    id: 'admin',
    status: UserStatus.Active,
    roles: [Role.User, Role.Admin],
    externalIds: []
}

async function openBidding() {
    const host = createSyntheticHost({ activeSeats: 3 })
    await host.apply({ ...host.draw('d1', 'p1'), simultaneousGroupId: GROUP })
    const opening = host.actions().map(({ id }) => id)
    const ids = () => host.actions().map(({ id }) => id)
    const bids = () => {
        const auction: unknown = Reflect.get(host.state(), 'currentAuction')
        assert(SimultaneousAuctionValidator.Check(auction), 'The bidding is open')
        return auction.participants.map(({ bid }) => bid)
    }
    const undoByVote = async (targetActionId: string, by: string) => {
        const request = { definition: Definition, gameId: host.game.id }
        await host.service.openUndoVote({ ...request, targetActionId, user: syntheticUser(by) })
        const voteId = host.game.vote?.id
        assertExists(voteId, 'The vote is open')
        for (const { id } of host.game.players.filter((player) => player.id !== by)) {
            await host.service.approveVote({ ...request, voteId, user: syntheticUser(id) })
        }
    }
    return { ...host, opening, ids, bids, undoByVote }
}

async function biddingTwice() {
    const host = await openBidding()
    await host.apply(host.bid('b1', 'p1', 5, GROUP))
    await host.apply(host.bid('b2', 'p2', 6, GROUP))
    await host.apply(host.bid('b3', 'p1', 7, GROUP))
    return host
}

describe('Undo within a Simultaneous Action Group', () => {
    it('reapplies the Actions of other Players, not the Player’s own later ones', async () => {
        const host = await biddingTwice()
        const { replayUpdate } = await host.undo('b1', 'p1', true)
        expect(host.ids()).toEqual([...host.opening, 'b2'])
        expect(host.bids()).toEqual([undefined, 6, undefined])
        expect(replayUpdate).toMatchObject({
            state: { redo: { remaining: [{ recorded: { id: 'b1' } }, { recorded: { id: 'b3' } }] } }
        })
    })

    it('keeps the Player’s own Actions before the target', async () => {
        const host = await biddingTwice()
        await host.undo('b3', 'p1')
        expect(host.ids()).toEqual([...host.opening, 'b1', 'b2'])
        expect(host.bids()).toEqual([5, 6, undefined])
    })

    it('goes by the Player of the target Action, whoever undoes it', async () => {
        const byAdmin = await biddingTwice()
        await byAdmin.undo('b1', admin)
        expect(byAdmin.ids()).toEqual([...byAdmin.opening, 'b2'])

        const byVote = await biddingTwice()
        await byVote.undoByVote('b1', 'p3')
        expect(byVote.ids()).toEqual([...byVote.opening, 'b2'])
    })

    it('leaves the System Actions of the group to the cascade', async () => {
        const host = await openBidding()
        await host.apply(host.bid('b1', 'p1', 5, GROUP))
        await host.apply({ ...host.draw('d2', 'p2'), simultaneousGroupId: GROUP })
        const opened = host.actions().at(-1)
        assertExists(opened, 'A draw opens the bidding')
        Object.assign(opened, { playerId: 'p2', simultaneousGroupId: GROUP })
        await host.undo('b1', admin)
        expect(host.actions().map(({ type }) => type)).toEqual([
            'draw',
            'openAuction',
            'draw',
            'openAuction'
        ])
    })

    it('closes a passed Undo Vote when a reapplied Action is no longer legal', async () => {
        const host = await biddingTwice()
        const before = host.summary()
        await expect(host.undoByVote('d1', 'p2')).rejects.toThrow('Bidder must participate')
        expect(host.game.vote).toBeUndefined()
        expect(host.summary()).toEqual(before)
    })
})
