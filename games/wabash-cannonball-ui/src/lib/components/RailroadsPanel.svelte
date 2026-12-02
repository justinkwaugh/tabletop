<script lang="ts">
    import { RAILROAD_IDS } from '@tabletop/wabash-cannonball'
    import RailroadCard from './RailroadCard.svelte'
</script>

<section class="railroads" aria-label="Railroads">
    {#each RAILROAD_IDS as railroadId (railroadId)}
        <RailroadCard {railroadId} />
    {/each}
</section>

<style>
    /* One row under the map; when five do not fit at the cards' least width, a second row. */
    .railroads {
        display: grid;
        grid-template-columns: repeat(auto-fit, minmax(160px, 1fr));
        gap: 12px;
    }

    @media (max-width: 639px) {
        .railroads {
            grid-template-columns: 1fr 1fr;
        }
    }
</style>
