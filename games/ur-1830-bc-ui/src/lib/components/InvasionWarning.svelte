<script lang="ts">
    import { InvasionRisk } from '@tabletop/ur-1830-bc'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'

    // The Southern Peoples invade when no water reaches the sea in a rainy season, ending the
    // game: said plainly above the action panel while the board as it stands allows it.
    const session = getGameSession()
    const risk = $derived(session.invasionRisk)
</script>

{#if risk !== InvasionRisk.None}
    <p class="warning" role="status">
        {#if risk === InvasionRisk.Certain}
            <b>Southern invasion.</b> No water will reach the sea in the coming rainy season, and the
            game will end.
        {:else}
            <b>Southern invasion possible.</b> Depending on the land the monarchs irrigate, no water may
            reach the sea in the coming rainy season, ending the game.
        {/if}
    </p>
{/if}

<style>
    /* The action panel's top band, across its full width. */
    .warning {
        margin: 0;
        padding: 6px 14px;
        border-bottom: 2px solid var(--ur-bitumen);
        border-radius: 6px 6px 0 0;
        background: #b8433a;
        color: #fbf3e4;
        font-family: 'Ur Inter', sans-serif;
        font-size: 14px;
        line-height: 1.35;
    }
</style>
