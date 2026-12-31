import { afterEach, describe, expect, it, vi } from 'vitest'
import {
    assert,
    assertExists,
    GameEngine,
    GameResult,
    Role,
    SimultaneousAuctionValidator,
    UserStatus,
    type User
} from '@tabletop/common'
import { SyntheticDefinition as Definition } from './tests/syntheticGame.js'
import { GameUpdateCollisionError } from './errors.js'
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

    it('keeps the later Actions the Player asks to keep', async () => {
        const host = await biddingTwice()
        const { replayUpdate } = await host.undo('b1', 'p1', true, { keptActionIds: ['b3'] })
        expect(host.ids()).toEqual([...host.opening, 'b2', 'b3'])
        expect(host.bids()).toEqual([7, 6, undefined])
        expect(replayUpdate).toMatchObject({
            state: { redo: { remaining: [{ recorded: { id: 'b1' } }] } }
        })
    })

    it.each([
        ['another Player’s', 'b2'],
        ['the target', 'b1']
    ])('refuses to keep %s', async (_, id) => {
        const host = await biddingTwice()
        const before = host.summary()
        const undo = host.undo('b1', 'p1', true, { keptActionIds: ['b3', id] })
        await expect(undo).rejects.toThrow('Only later actions')
        expect(host.summary()).toEqual(before)
    })

    it('has nothing to keep of what is not there after the target', async () => {
        const host = await biddingTwice()
        await host.undo('b1', 'p1', true, { keptActionIds: ['d1', 'b3', 'b9'] })
        expect(host.ids()).toEqual([...host.opening, 'b2', 'b3'])
    })

    it('cannot end the game with what it keeps', async () => {
        const host = await biddingTwice()
        const before = host.summary()
        const execute = GameEngine.prototype.executeCanonicalAction
        vi.spyOn(GameEngine.prototype, 'executeCanonicalAction').mockImplementation(function (
            this: GameEngine,
            target
        ) {
            const outcome = execute.call(this, target)
            if (target.action.id === 'b3') outcome.updatedState.result = GameResult.Win
            return outcome
        })
        const undo = host.undo('b1', 'p1', true, { keptActionIds: ['b3'] })
        await expect(undo).rejects.toThrow('would end the game')
        expect(host.summary()).toEqual(before)
    })

    it('is tried again when somebody else moves at the same time', async () => {
        const host = await openBidding()
        await host.apply(host.bid('b1', 'p1', 5, GROUP))
        vi.mocked(host.store.undoActionsFromGame).mockImplementationOnce(async () => {
            await host.apply(host.bid('b2', 'p2', 6, GROUP))
            throw new GameUpdateCollisionError({ id: host.game.id })
        })
        await host.undo('b1', 'p1')
        expect(host.ids()).toEqual([...host.opening, 'b2'])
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
        await host.apply(host.bid('b2', 'p2', 0, GROUP))
        const opened = host.actions().at(-1)
        assertExists(opened, 'A bid of nothing starts the bidding over')
        Object.assign(opened, { playerId: 'p2', simultaneousGroupId: GROUP })
        await host.undo('b1', admin)
        expect(host.actions().map(({ type }) => type)).toEqual([
            'draw',
            'openAuction',
            'bid',
            'openAuction'
        ])
    })

    it('takes everybody back across a reveal, by a vote or an administrator', async () => {
        const reveal = async () => {
            const host = await openBidding()
            await host.apply(host.bid('b1', 'p1', 5, GROUP))
            await host.apply(host.bid('b2', 'p2', 6, GROUP))
            await host.apply(host.draw('d2', 'p3'))
            return host
        }
        const byVote = await reveal()
        const preview = await byVote.service.previewUndoVote({
            definition: Definition,
            gameId: byVote.game.id,
            targetActionId: 'b1',
            user: syntheticUser('p2')
        })
        expect(preview.affectedPlayerIds).toEqual(['p1', 'p2', 'p3'])
        await byVote.undoByVote('b1', 'p2')
        expect(byVote.ids()).toEqual(byVote.opening)
        expect(byVote.bids()).toEqual([undefined, undefined, undefined])

        const byAdmin = await reveal()
        await byAdmin.undo('b1', admin)
        expect(byAdmin.ids()).toEqual(byAdmin.opening)
    })

    it('tells a vote only of those whose Actions go', async () => {
        const host = await biddingTwice()
        const preview = await host.service.previewUndoVote({
            definition: Definition,
            gameId: host.game.id,
            targetActionId: 'b1',
            user: syntheticUser('p3')
        })
        expect(preview.affectedPlayerIds).toEqual(['p1'])
    })

    it('holds an administrator who plays along to the rules, unless they act as one', async () => {
        const seated = { ...admin, id: 'p1' }
        const host = await openBidding()
        await host.apply(host.bid('b1', 'p1', 5, GROUP))
        await host.apply(host.bid('b2', 'p2', 6, GROUP))
        await host.apply(host.draw('d2', 'p3'))
        const before = host.summary()
        await expect(host.undo('b1', seated)).rejects.toThrow('reveals information')
        expect(host.summary()).toEqual(before)

        await host.undo('b1', seated, false, { asAdmin: true })
        expect(host.ids()).toEqual(host.opening)
    })

    it('lets an administrator who plays along undo somebody else', async () => {
        const host = await biddingTwice()
        await host.undo('b2', { ...admin, id: 'p1' })
        expect(host.ids()).toEqual([...host.opening, 'b1', 'b3'])
    })
})
