<script lang="ts">
    import { assertExists } from '@tabletop/common'
    import type { EighteenXXSessionView } from '../session/eighteenXXSession.svelte.js'
    import AuctionBiddingCard from './AuctionBiddingCard.svelte'
    import { auctionLotDetails } from './auctionLotDetails.js'
    import { auctionSummaryPlayers } from './auctionSummary.js'

    let {
        session,
        lotInfo
    }: { session: EighteenXXSessionView; lotInfo: (id: string) => { description: string } } =
        $props()
    const money = $derived(session.presentation.money)
    const model = $derived.by(() => {
        assertExists(session.offers.model, 'Bidding requires an offer auction')
        return session.offers.model
    })
    const bidding = $derived.by(() => {
        assertExists(model.auction.bidding, 'Bidding requires an offered lot')
        return model.auction.bidding
    })
    const lot = $derived.by(() => {
        const lot = auctionLotDetails(session, [bidding.lotId])[0]
        assertExists(lot, 'Bidding requires a known lot')
        return lot
    })
    const highBidderId = $derived.by(() => {
        if (bidding.auction.highBid === undefined) return model.auction.auctioneerId
        const bidder = bidding.auction.participants.find(
            (participant) => participant.bid === bidding.auction.highBid
        )
        assertExists(bidder, 'High bid requires a bidder')
        return bidder.playerId
    })
    const amount = $derived.by(() => {
        assertExists(session.offers.bidAmount, 'Bidding requires an offered lot')
        return session.offers.bidAmount
    })
    function canBid(amount: number) {
        return !!session.myPlayer && session.offers.canBid(session.myPlayer.id, amount)
    }
</script>

<AuctionBiddingCard
    {session}
    lot={{
        ...lot,
        income: lot.company?.revenue,
        description: lotInfo(lot.id).description
    }}
    summary={bidding.auction.highBid === undefined
        ? [
              { label: 'Offered by', players: auctionSummaryPlayers(session, [highBidderId]) },
              { label: 'Initial value', value: money(lot.price) }
          ]
        : [
              {
                  label: 'Current bidder',
                  players: auctionSummaryPlayers(session, [highBidderId])
              },
              { label: 'High bid', value: money(bidding.auction.highBid) }
          ]}
    {amount}
    increment={model.rules.increment}
    ownTurn={session.offers.ownTurn}
    {canBid}
    canPass={session.offers.canAct}
    onChange={(value) => session.offers.changeBid(value)}
    onBid={() => session.offers.bid()}
    onPass={() => session.offers.passBidding()}
/>
