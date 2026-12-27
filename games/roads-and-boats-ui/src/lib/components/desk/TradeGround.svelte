<script lang="ts">
    import { tileOf } from '@tabletop/roads-and-boats'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import Barter, { type Side } from './Barter.svelte'
    import Ground from './Ground.svelte'
    import Sign from './Sign.svelte'

    const session = getGameSession()
    const { trade } = session

    const me = $derived(session.me?.playerId)
    const { toId, give, take } = $derived(trade.dealing)
    const sides: Side[] = $derived([
        {
            key: 'take',
            title: 'Theirs',
            home: toId,
            stock: trade.stockOf(toId),
            given: take,
            verb: 'Ask for',
            add: (good) => trade.add('take', good),
            back: (good) => trade.takeBack('take', good)
        },
        {
            key: 'give',
            title: 'Yours',
            home: me,
            stock: trade.stockOf(me),
            given: give,
            verb: 'Give',
            add: (good) => trade.add('give', good),
            back: (good) => trade.takeBack('give', good)
        }
    ])
    const tile = $derived(session.me?.home && tileOf(session.me.home))
</script>

<Ground {tile} label="Trade">
    {#if trade.open && toId}
        <Barter {sides} verb="Offer" can={trade.canOffer} onpress={() => trade.offer()} />
    {:else}
        <span class="none"><Sign>Goods at your home can be traded before the wonder</Sign></span>
    {/if}
</Ground>

<style>
    .none {
        display: grid;
        place-items: center;
        min-height: var(--rb-strip-least, 118px);
        padding: 0 9px;
    }
</style>
