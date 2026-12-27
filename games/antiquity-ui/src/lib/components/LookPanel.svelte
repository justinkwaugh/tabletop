<script lang="ts">
    import type { Building } from '@tabletop/antiquity'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import { BUILDING_WORDS } from '$lib/words/buildingWords.js'
    import BuildingNote from './BuildingNote.svelte'
    import BuildingState from './BuildingState.svelte'
    import PanelFrame from './PanelFrame.svelte'

    let { building }: { building: Building } = $props()

    const session = getGameSession()
</script>

{#snippet foot()}
    <button type="button" class="aq-button wide" onclick={() => session.choose('tool', undefined)}
        >Close</button
    >
{/snippet}

{#snippet aside()}
    {#if session.compact}<BuildingState {building} />{/if}
{/snippet}

{#snippet brief()}<BuildingNote {building} acts={false} />{/snippet}

<PanelFrame title={BUILDING_WORDS[building.type].short} {aside} {brief} {foot}>
    <div class="note"><BuildingNote {building} /></div>
</PanelFrame>

<style>
    .note {
        padding: 0 4px;
    }
</style>
