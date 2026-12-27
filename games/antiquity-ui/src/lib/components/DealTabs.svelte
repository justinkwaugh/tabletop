<script lang="ts">
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import Man from './Man.svelte'

    const session = getGameSession()
    const { market } = session

    const others = $derived(market.partners.filter(({ problem }) => problem === undefined))
</script>

{#if others.length + Number(market.canTradeWithBank) > 1}
    <div class="tabs" role="group" aria-label="Trade with">
        {#if market.canTradeWithBank}
            <button type="button" aria-pressed={market.withBank} onclick={() => market.openBank()}
                >Market</button
            >
        {/if}
        {#each others as { player: { playerId } } (playerId)}
            <button
                type="button"
                class="player"
                aria-pressed={market.partner === playerId}
                aria-label={session.getPlayerName(playerId)}
                onclick={() => market.openOffer(playerId)}
                ><Man fill={session.colorOf(playerId)} size={17} /><span
                    >{session.getPlayerName(playerId)}</span
                ></button
            >
        {/each}
    </div>
{/if}

<style>
    .tabs {
        display: flex;
        gap: 18px;
        padding: 0 5px;
        color: var(--aq-list-quiet);
        border-bottom: 1px solid var(--aq-list-line);
    }

    button {
        display: flex;
        flex: none;
        align-items: center;
        gap: 6px;
        max-width: 60%;
        min-height: 38px;
        margin-bottom: -1px;
        border-bottom: 3px solid transparent;
        font-size: 16.5px;
        font-weight: 700;
    }

    button[aria-pressed='true'] {
        border-color: var(--aq-list-text);
        color: var(--aq-list-text);
    }

    span {
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
    }

    .player[aria-pressed='false'] {
        container: other / inline-size;
        flex: 1 1 0;
        min-width: 24px;
    }

    @container other (width < 74px) {
        span {
            display: none;
        }
    }

    @media (hover: hover) {
        button:hover {
            color: var(--aq-list-text);
        }
    }

    @container offers (height < 205px) {
        button {
            min-height: 30px;
        }
    }
</style>
