<script lang="ts">
    import { EMPIRE_ADJECTIVES, REGION_NAMES, TaskKind } from '@tabletop/pax-pamir'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import CardName from '../story/CardName.svelte'
    import Panel from './Panel.svelte'

    // Units a Headline takes off the map, chosen there.
    const session = getGameSession()
    const plan = $derived(session.withdrawing)
    const task = $derived(session.gameState.tasks[0])
    const chosen = $derived(plan?.units.length ?? 0)
</script>

{#if plan && task?.kind === TaskKind.Withdraw}
    <Panel>
        {#snippet prompt()}
            <CardName cardId={plan.headline} live />:
            {#if task.empire}
                {task.count}
                {EMPIRE_ADJECTIVES[task.empire]}
                {task.count === 1 ? 'cylinder leaves' : 'cylinders leave'} the map.
            {:else if task.region}
                {task.count} units leave {REGION_NAMES[task.region]} and its roads.
            {/if}
        {/snippet}
        {#snippet detail()}
            {#if plan.left > 0}
                Press {plan.left}{chosen > 0 ? ' more' : ''} on the map.
            {:else}
                That is all of them. Undo takes back the last.
            {/if}
        {/snippet}
        {#snippet buttons()}
            <button
                type="button"
                class="pp-button"
                disabled={!session.canAct || plan.left > 0}
                onclick={() => session.sendWithdrawal()}
                >Remove {task.count}
                {task.count === 1 ? 'unit' : 'units'}</button
            >
        {/snippet}
    </Panel>
{/if}
