<script lang="ts">
    import type { Building } from '@tabletop/antiquity'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import { buildingState } from '$lib/words/buildingState.js'

    let { building }: { building: Building } = $props()

    const session = getGameSession()
    const state = $derived(buildingState(session.host.cities, building))
</script>

{#if state}<span class:hurt={state.outOfUse}>{state.words}</span>{/if}

<style>
    span {
        font-weight: 700;
    }

    @container game (width < 780px) {
        span {
            font-size: 14.5px;
            line-height: 1.15;
            text-align: right;
        }
    }

    .hurt {
        color: var(--aq-rubric);
    }
</style>
