<script lang="ts">
    import { PressKind } from '$lib/model/selection.js'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import { placeRow } from '$lib/utils/describe.js'
    import SpyCubes from '../pieces/SpyCubes.svelte'
    import StoryParts from '../story/StoryParts.svelte'
    import BadalChoice from './BadalChoice.svelte'
    import Choice from './Choice.svelte'
    import ChoiceRow from './ChoiceRow.svelte'
    import Panel from './Panel.svelte'
    import ToolTitle from './ToolTitle.svelte'

    const session = getGameSession()
    const plan = $derived(session.exposure)
    const here = $derived(
        (plan?.exposed ?? []).filter(({ spy }) => spy.cardId === session.openCardId)
    )
</script>

{#if plan}
    <Panel>
        {#snippet prompt()}<ToolTitle />{/snippet}
        {#snippet detail()}
            {#if plan.exposed.length > 0}
                Choose a marked card to remove an enemy spy from it. You can remove {plan.left}{plan
                    .removed.length > 0
                    ? ' more'
                    : ''}.
            {:else if plan.removed.length > 0}
                There is no other spy to remove.
            {:else}
                No enemy spy shares a card with yours.
            {/if}
        {/snippet}
        {#if here.length > 0}
            <ChoiceRow label="Remove the spy of">
                {#each here as { spy, count } (`${spy.playerId}-${spy.post}`)}
                    <Choice onpress={() => session.press({ kind: PressKind.ExposeSpy, spy })}>
                        <SpyCubes playerIds={Array.from({ length: count }, () => spy.playerId)} />
                        {session.nameOf(spy.playerId)}
                        <span class="where"><StoryParts row={placeRow(spy).slice(1)} /></span>
                    </Choice>
                {/each}
            </ChoiceRow>
        {/if}
        {#if plan.removed.length > 0 || plan.exposed.length > 0}<BadalChoice />{/if}
        {#snippet buttons()}
            <button
                type="button"
                class="pp-button"
                class:quiet={plan.removed.length === 0}
                disabled={!session.canAct}
                onclick={() => session.sendExposure()}
            >
                {plan.removed.length === 0
                    ? 'Remove no spies'
                    : `Remove ${plan.removed.length} ${plan.removed.length === 1 ? 'spy' : 'spies'}`}
            </button>
        {/snippet}
    </Panel>
{/if}

<style>
    .where {
        font-weight: 400;
    }
</style>
