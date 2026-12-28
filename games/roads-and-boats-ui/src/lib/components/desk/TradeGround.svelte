<script lang="ts">
    import { tileOf } from '@tabletop/roads-and-boats'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import type { Dealing } from '$lib/model/stagedSelection.js'
    import Barter, { type Side } from './Barter.svelte'
    import Ground from './Ground.svelte'
    import Sign from './Sign.svelte'

    const session = getGameSession()
    const { trade } = session

    const me = $derived(session.me?.playerId)
    const sidesOf = ({ toId, give, take }: Dealing): Side[] => [
        {
            key: 'give',
            title: 'You offer',
            home: me,
            stock: trade.stockOf(me),
            given: give,
            verb: 'Offer',
            add: (good) => trade.add('give', good),
            back: (good) => trade.takeBack('give', good)
        },
        {
            key: 'take',
            title: 'You ask for',
            home: toId,
            stock: trade.stockOf(toId),
            given: take,
            verb: 'Ask for',
            add: (good) => trade.add('take', good),
            back: (good) => trade.takeBack('take', good)
        }
    ]
    const sides: Side[] = $derived(trade.dealing ? sidesOf(trade.dealing) : [])
    const tile = $derived(session.me?.home && tileOf(session.me.home))
</script>

<Ground {tile} label="Trade">
    {#if sides.length > 0}
        <Barter {sides} verb="Offer" can={trade.canOffer} onpress={() => trade.offer()} />
    {:else}
        <span class="none"
            ><Sign>Goods at your home can be traded before bricks are laid</Sign></span
        >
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
