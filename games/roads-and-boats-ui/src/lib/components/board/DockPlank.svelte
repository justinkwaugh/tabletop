<script lang="ts">
    import type { Standing } from '$lib/map/arrangement.js'
    import { dockPlank } from '$lib/map/ways.js'

    let { stand }: { stand: Standing } = $props()

    const plank = $derived(stand.dock === undefined ? undefined : dockPlank(stand.dock, stand.at))
</script>

{#if plank}
    <path class="edge" d={plank}></path>
    <path class="plank" d={plank}></path>
{/if}

<style>
    .edge {
        stroke: #1d1713;
        stroke-width: 20;
    }

    .plank {
        stroke: #a9713c;
        stroke-width: 13;
    }
</style>
