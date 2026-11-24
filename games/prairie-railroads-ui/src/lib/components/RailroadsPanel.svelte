<script lang="ts">
    import { RAILROADS } from '@tabletop/prairie-railroads'
    import RailroadCard from './RailroadCard.svelte'
</script>

<section class="railroads" aria-label="Railroads">
    {#each RAILROADS as railroad (railroad.id)}
        <RailroadCard railroadId={railroad.id} />
    {/each}
</section>

<style>
    .railroads {
        display: grid;
        grid-template-columns: 1fr 1fr;
        gap: 8px;
        align-items: start;
    }
</style>
