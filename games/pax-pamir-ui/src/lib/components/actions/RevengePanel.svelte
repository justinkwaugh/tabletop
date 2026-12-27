<script lang="ts">
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import BadalToken from '../pieces/BadalToken.svelte'
    import Cube from '../pieces/Cube.svelte'
    import Choice from './Choice.svelte'
    import ChoiceRow from './ChoiceRow.svelte'
    import Panel from './Panel.svelte'

    const session = getGameSession()
</script>

{#if session.avenging}
    <Panel>
        {#snippet prompt()}Choose the player to take a Badal token from.{/snippet}
        {#snippet detail()}
            You lost a cube or a card this turn, and the bank has no tokens left.
        {/snippet}
        <ChoiceRow>
            {#each session.avenging as { playerId, badal } (playerId)}
                <Choice disabled={!session.canAct} onpress={() => session.takeBadal(playerId)}>
                    <Cube {playerId} />
                    {session.nameOf(playerId)}
                    <BadalToken count={badal ?? 0} size={16} />
                </Choice>
            {/each}
        </ChoiceRow>
        {#snippet buttons()}
            <button
                type="button"
                class="pp-button quiet"
                disabled={!session.canAct}
                onclick={() => session.takeBadal()}>Take none</button
            >
        {/snippet}
    </Panel>
{/if}
