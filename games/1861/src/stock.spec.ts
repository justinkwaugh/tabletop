import { describe, expect, it } from 'vitest'
import { assertExists } from '@tabletop/common'
import { evaluateSharePurchase, getCompany, placeStockMarker, sharesOwned } from '@tabletop/18xx'
import { auctionMinor, edit, opened } from '../test/kit.js'
import { StockRules1861 } from './stock.js'
import { MajorStartSpaceIds1861 } from './stockMarket.js'

describe('1861 stock round', () => {
    // A minor's director owns all of it; the 60% limit is on public companies alone (§7.3).
    it('lets a minor’s director with a sellable share buy shares', () => {
        const game = opened(3)
        const holder = game.player
        auctionMinor(game, 'N', 240)
        while (game.player !== holder) game.act('FinishStockTurn')
        edit(game, (state) => {
            Object.assign(getCompany(state, 'NW'), {
                started: true,
                floated: true,
                funded: true,
                operated: true,
                parPrice: 100
            })
            const spaceId = MajorStartSpaceIds1861[0]
            assertExists(spaceId)
            placeStockMarker(state.stockMarket, 'NW', spaceId)
            const cash = state.cash.find(
                (entry) => entry.owner.kind === 'player' && entry.owner.playerId === holder
            )
            assertExists(cash)
            cash.amount = 500
            for (const certificate of state.certificates)
                if (certificate.id === 'NW:president' || certificate.id === 'NW:share:1') {
                    certificate.owner = { kind: 'player', playerId: holder }
                    delete certificate.poolId
                }
        })
        const buyer = { kind: 'player', playerId: holder } as const
        const purchase = evaluateSharePurchase(
            game.hydrated,
            { playerId: holder, buyer, certificateId: 'NW:share:2' },
            StockRules1861
        )
        expect(purchase.reason).toBeUndefined()
        game.act('BuyShares', {
            buyer,
            certificateId: 'NW:share:2',
            expectedPrice: purchase.details?.price
        })
        expect(sharesOwned(game.state, 'NW', buyer)).toBe(4)
    })
})
