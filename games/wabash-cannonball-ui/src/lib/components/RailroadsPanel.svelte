<script lang="ts">
    import { RAILROAD_IDS } from '@tabletop/wabash-cannonball'
    import RailroadCard from './RailroadCard.svelte'
</script>

<div class="railroads" aria-label="Railroads">
    {#each RAILROAD_IDS as railroadId (railroadId)}
        <RailroadCard {railroadId} />
    {/each}
</div>

<style>
    .railroads {
        display: flex;
        flex-direction: column;
        gap: 8px;
    }

    @media (max-width: 639px) {
        .railroads {
            display: grid;
            grid-template-columns: 1fr 1fr;
        }
    }
</style>
