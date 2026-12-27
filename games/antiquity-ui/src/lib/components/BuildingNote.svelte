<script lang="ts">
    import type { Building } from '@tabletop/antiquity'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import { buildingState } from '$lib/words/buildingState.js'
    import { BUILDING_WORDS } from '$lib/words/buildingWords.js'
    import { SAINT_WORDS } from '$lib/words/saintWords.js'
    import BuildingState from './BuildingState.svelte'
    import SaintName from './SaintName.svelte'

    let { building, acts = true }: { building: Building; acts?: boolean } = $props()

    const session = getGameSession()
    const { city } = session

    const needsMan = $derived(city.canMan && city.needsMan(building))
    const state = $derived(buildingState(session.host.cities, building))
</script>

{#if building.saint}
    {@const words = SAINT_WORDS[building.saint]}
    <p><SaintName saint={building.saint} /> {words.gift}</p>
    <p><b>To win</b> {words.aim}</p>
{:else}
    <p>{BUILDING_WORDS[building.type].use}</p>
{/if}
{#if acts && (state || needsMan)}
    <div class="row">
        <BuildingState {building} />
        {#if needsMan}
            <button
                type="button"
                class="aq-button go"
                disabled={session.busy}
                onclick={() => city.sendMan(building)}>Send a man</button
            >
        {/if}
    </div>
{/if}

<style>
    p {
        margin: 3px 0 0;
        font-size: 15.5px;
        line-height: 1.3;
    }

    .row {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 10px;
        min-height: 40px;
        margin-top: 5px;
    }

    @container game (width < 780px) {
        p {
            margin: 0;
            font-size: inherit;
            line-height: inherit;
        }
    }
</style>
