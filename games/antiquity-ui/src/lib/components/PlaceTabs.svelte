<script lang="ts">
    import type { Snippet } from 'svelte'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'

    let { tools }: { tools?: Snippet } = $props()

    const session = getGameSession()

    const guest = $derived(session.host.playerId !== session.me?.playerId)
    const inCities = $derived(session.place === 'cities')
</script>

<nav class="tabs">
    {#if session.me}
        {@const { playerId, hasCities } = session.me}
        <button
            type="button"
            class:open={inCities && !guest}
            aria-pressed={inCities && !guest}
            disabled={!hasCities}
            onclick={() => session.visit(playerId)}>Your cities</button
        >
    {/if}
    <button
        type="button"
        class:open={!inCities}
        aria-pressed={!inCities}
        onclick={() => session.goTo('countryside')}>Countryside</button
    >
    {#if guest}
        <button
            type="button"
            class="guest"
            class:open={inCities}
            aria-pressed={inCities}
            onclick={() => session.goTo('cities')}
            >{session.getPlayerName(session.host.playerId)}’s cities</button
        >
    {/if}
    {#if tools}<div class="tools">{@render tools()}</div>{/if}
</nav>

<style>
    .tabs {
        display: flex;
        flex: none;
        gap: 22px;
        height: 34px;
        color: var(--aq-on-table-quiet);
    }

    .tools {
        display: flex;
        align-items: flex-start;
        gap: 8px;
        margin-left: auto;
    }

    .tabs > button {
        padding: 3px 1px 4px;
        border-bottom: 3px solid transparent;
        font-size: 17.5px;
        font-weight: 700;
        line-height: 1.3;
        white-space: nowrap;
    }

    .guest {
        overflow: hidden;
        text-overflow: ellipsis;
    }

    .tabs > .open {
        border-color: var(--aq-on-table);
        color: var(--aq-on-table);
    }

    .tabs > button:disabled {
        color: var(--aq-on-table-off);
    }

    @media (hover: hover) {
        .tabs > button:not(:disabled):hover {
            color: var(--aq-on-table);
        }
    }
</style>
