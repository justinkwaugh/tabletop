<script lang="ts">
    import { RAILROAD_IDS } from '@tabletop/wabash-cannonball'
    import RailroadCard from './RailroadCard.svelte'

    // In a pane of their own (the end column, or a phone's pane at the end) the cards stack under
    // a heading; otherwise they sit in a row under the map.
    let { pane = false }: { pane?: boolean } = $props()
</script>

<section class="railroads" class:pane aria-label="Railroads">
    {#if pane}
        <h2 class="title">Railroads</h2>
    {/if}
    <div class="cards">
        {#each RAILROAD_IDS as railroadId (railroadId)}
            <RailroadCard {railroadId} holders={pane} />
        {/each}
    </div>
</section>

<style>
    /* One row under the map; when five do not fit at the cards' least width, a second row. */
    .cards {
        display: grid;
        grid-template-columns: repeat(auto-fit, minmax(160px, 1fr));
        gap: 12px;
    }

    /* A pane of its own scrolls when the cards are taller than the screen, with room round each
       card for its certificate frame, which is drawn outside it. */
    .pane {
        display: flex;
        flex-direction: column;
        min-height: 0;
        overflow-y: auto;
    }

    .pane .cards {
        grid-template-columns: 1fr;
        padding: 6px;
    }

    /* The heading reads like the turn line over the game column, and lines up with it. */
    .title {
        display: flex;
        flex: none;
        align-items: center;
        height: 40px;
        padding: 0 6px;
        color: var(--wc-on-table);
        font-family: var(--wc-font-display);
        font-size: 17px;
        font-weight: 700;
        letter-spacing: 0.12em;
        text-transform: uppercase;
    }

    @media (max-width: 639px) {
        .title {
            height: 36px;
            font-size: 14px;
        }
    }
</style>
