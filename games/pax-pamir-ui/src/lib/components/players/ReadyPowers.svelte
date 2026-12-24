<script lang="ts">
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import CapabilitySlip from './CapabilitySlip.svelte'
    import Prisoners from './Prisoners.svelte'

    const session = getGameSession()
</script>

{#if session.myPlayerId && (session.readyPowers.length > 0 || session.readyRelease)}
    <div class="powers" role="group" aria-label="Capabilities you can use" data-testid="pp-powers">
        {#each session.readyPowers as held (held.cardId)}
            <CapabilitySlip {held} ready />
        {/each}
        {#if session.readyRelease}<Prisoners playerId={session.myPlayerId} ready />{/if}
    </div>
{/if}

<style>
    .powers {
        display: flex;
        flex-shrink: 0;
        flex-wrap: wrap;
        gap: 6px 5px;
        padding: 0 12px 10px;
        background: var(--pp-wool);
    }
</style>
