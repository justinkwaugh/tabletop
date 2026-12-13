<script lang="ts">
    import { MachineState } from '@tabletop/great-zimbabwe'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import ActionLine from '../cards/ActionLine.svelte'

    const session = getGameSession()
    const gameState = $derived(session.gameState)

    const waitingFor = $derived.by(() => {
        const who = gameState.activePlayerIds.map((playerId) => session.nameOf(playerId)).join(', ')
        if (who === '') return undefined
        switch (gameState.machineState) {
            case MachineState.FirstMonuments:
                return `${who} is choosing where a first monument stands`
            case MachineState.ReligionAndCulture:
                return `${who} is taking a turn`
            default:
                return `Waiting for ${who}`
        }
    })
</script>

<div class="waiting">
    {#if waitingFor}<p class="for">{waitingFor}</p>{/if}
    {#if session.latestStoriedAction}
        <p class="last"><ActionLine action={session.latestStoriedAction} /></p>
    {/if}
</div>

<style>
    .waiting {
        display: flex;
        flex-direction: column;
        align-items: center;
        gap: 2px;
        padding: 9px 14px;
        text-align: center;
    }
    p {
        margin: 0;
    }
    .for {
        font-size: 15px;
        font-weight: 700;
    }
    .last {
        font-size: 13.5px;
        color: var(--gz-bone-dim);
    }
</style>
