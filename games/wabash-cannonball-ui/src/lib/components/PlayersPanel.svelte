<script lang="ts">
    import { railroadPaneOnRight } from '$lib/utils/tableLayout.svelte.js'
    import RailroadsPanel from './RailroadsPanel.svelte'
</script>

<div class="players">
    {#if !railroadPaneOnRight.current}
        <RailroadsPanel />
    {/if}
</div>

<style>
    .players {
        display: flex;
        flex-direction: column;
        gap: 8px;
    }
</style>
