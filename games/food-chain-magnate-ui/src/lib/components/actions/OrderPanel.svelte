<script lang="ts">
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import OrderTrack from './OrderTrack.svelte'

    const session = getGameSession()
    const next = $derived(session.choosingAfterMe)
</script>

<div class="fc-panel">
    <div class="fc-row ask">
        <p class="fc-prompt">Choose your place in today’s order of business.</p>
        <OrderTrack pressable />
    </div>
    {#if next.length > 0}
        <div class="fc-row after">
            <span class="fc-label">Choosing after you</span>
            <ol class="queue">
                {#each next as playerId (playerId)}
                    {@const chain = session.chain(playerId)}
                    <li>
                        <img src={chain.art.logo} alt="" draggable="false" />
                        <span>{session.nameOf(playerId)}</span>
                    </li>
                {/each}
            </ol>
        </div>
    {/if}
</div>

<style>
    .after {
        gap: 4px 10px;
    }
    .queue {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        gap: 4px 0;
        margin: 0;
        padding: 0;
        list-style: none;
        font-size: 13.5px;
        font-weight: 600;
    }
    li {
        display: inline-flex;
        align-items: center;
        gap: 5px;
        min-width: 0;
    }
    li + li::before {
        width: 6px;
        height: 6px;
        margin: 0 9px 0 7px;
        border-top: 1.8px solid var(--fc-ink-soft);
        border-right: 1.8px solid var(--fc-ink-soft);
        content: '';
        transform: rotate(45deg);
    }
    img {
        width: 24px;
        height: 24px;
        flex-shrink: 0;
        border: 1.5px solid var(--fc-ink);
        border-radius: 50%;
        object-fit: cover;
        background: var(--fc-paper);
    }
    li span {
        overflow: hidden;
        max-width: 150px;
        text-overflow: ellipsis;
        white-space: nowrap;
    }
</style>
