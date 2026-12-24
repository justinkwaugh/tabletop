<script lang="ts">
    import { EMPIRE_ADJECTIVES, REGION_NAMES } from '@tabletop/pax-pamir'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import Choice from './Choice.svelte'
    import ChoiceRow from './ChoiceRow.svelte'
    import Panel from './Panel.svelte'

    const session = getGameSession()
    const task = $derived(session.reinforcing)
    const empire = $derived(session.myState?.loyalty)
    const reserve = $derived(empire ? Math.max(0, session.gameState.cylindersLeft(empire)) : 0)
</script>

{#if task && empire}
    <Panel>
        {#snippet prompt()}
            As ruler of {REGION_NAMES[task.region]}, you may put up to {task.count}
            {EMPIRE_ADJECTIVES[empire]} armies there. How many?
        {/snippet}
        {#snippet detail()}
            {#if reserve >= task.count}
                They come from the reserve, which has {reserve}.
            {:else if reserve > 0}
                The reserve has {reserve}. Any further one moves there from elsewhere on the map.
            {:else}
                The reserve is empty, so each moves there from elsewhere on the map.
            {/if}
        {/snippet}
        <ChoiceRow>
            {#each { length: task.count + 1 }, count (count)}
                <Choice disabled={!session.canAct} onpress={() => session.reinforce(count)}
                    >{count === 0 ? 'None' : count}</Choice
                >
            {/each}
        </ChoiceRow>
    </Panel>
{/if}
