<script lang="ts">
    import { PressKind } from '$lib/model/selection.js'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import BadalToken from '../pieces/BadalToken.svelte'
    import Choice from './Choice.svelte'
    import ChoiceRow from './ChoiceRow.svelte'

    // Badal tokens give the action in hand a star each, up to three in all. Undo takes one back.
    const session = getGameSession()
    const { spent, usable } = $derived(session.badal)
</script>

{#if spent > 0 || usable > 0}
    <ChoiceRow>
        {#if spent > 0}
            <span class="spent">
                <BadalToken count={spent} size={16} />
                spent for {spent === 1 ? 'one more star' : `${spent} more stars`}
            </span>
        {/if}
        {#if usable > 0}
            <Choice
                disabled={!session.canAct}
                onpress={() => session.press({ kind: PressKind.Badal })}
            >
                <BadalToken size={18} />
                {spent > 0 ? 'Spend another' : 'Spend a Badal token for one more star'}
            </Choice>
        {/if}
    </ChoiceRow>
{/if}

<style>
    .spent {
        margin-right: 4px;
        font-size: 14.5px;
    }
</style>
