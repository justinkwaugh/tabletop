<script lang="ts">
    import { cardName } from '@tabletop/pax-pamir'
    import type { TakingPlan } from '$lib/model/plans.js'
    import { PressKind } from '$lib/model/selection.js'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import Cube from '../pieces/Cube.svelte'
    import Rupees from '../pieces/Rupees.svelte'
    import Choice from './Choice.svelte'
    import ChoiceRow from './ChoiceRow.svelte'

    // Players and market cards that rupees come from, one with each press.
    let { plan, verb }: { plan: TakingPlan; verb: string } = $props()

    const session = getGameSession()
</script>

<ChoiceRow>
    {#each plan.sources as { source, rupees, taken } ('cardId' in source ? source.cardId : source.playerId)}
        <Choice
            disabled={!session.canAct || plan.left === 0 || rupees === 0}
            onpress={() => session.press({ kind: PressKind.Rupee, source })}
        >
            {#if 'cardId' in source}
                {cardName(source.cardId)}
            {:else}
                <Cube playerId={source.playerId} />
                {session.nameOf(source.playerId)}
            {/if}
            <Rupees count={rupees} size={16} />
            {#if taken > 0}<span class="taken">{taken} {verb}</span>{/if}
        </Choice>
    {/each}
</ChoiceRow>

<style>
    .taken {
        font-weight: 400;
        font-style: italic;
    }
</style>
