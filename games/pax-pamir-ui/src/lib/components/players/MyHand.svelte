<script lang="ts">
    import { chainSidewaysScroll } from '@tabletop/frontend-components'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import { roomText } from '$lib/utils/room.js'
    import Tableau from './Tableau.svelte'
    import WovenBand from './WovenBand.svelte'

    // The player's hand, on their own rug under the map.
    const session = getGameSession()
    const player = $derived(session.myState)
    // Tiles narrow a little before the rug has to scroll.
    const count = $derived(Math.max(4, player?.hand.length ?? 0))
</script>

{#if player}
    <section class="rug" aria-label="Your hand" data-testid="pp-my-hand">
        <WovenBand color={session.tonesOf(player.playerId).face} height={10} />
        <div class="hand" style:--count={count} {@attach chainSidewaysScroll}>
            <h3>
                Your hand
                <span class="of" class:full={player.hand.length > player.handSize()}
                    >{roomText(player.hand.length, player.handSize())}</span
                >
            </h3>
            <div class="row">
                <Tableau playerId={player.playerId} hand empty="Buy a card to fill your hand." />
            </div>
        </div>
    </section>
{/if}

<style>
    .rug {
        container-type: inline-size;
        flex-shrink: 0;
        background: var(--pp-wool);
    }
    .hand {
        --tile: clamp(124px, (100cqw - 24px) / var(--count) - 9px, 152px);
        padding: 7px 12px 12px;
        overflow-x: auto;
        scrollbar-width: thin;
        scrollbar-color: var(--pp-edge) transparent;
    }
    h3 {
        position: sticky;
        left: 0;
        display: flex;
        align-items: baseline;
        gap: 9px;
        width: max-content;
        margin: 0 0 7px;
        font-size: 15px;
        font-weight: 700;
        white-space: nowrap;
    }
    .of {
        font-weight: 400;
        color: var(--pp-dim);
    }
    .of.full {
        color: var(--pp-camel);
        font-weight: 700;
    }
    .row {
        display: flex;
        gap: 9px;
        min-height: 127px;
    }
</style>
