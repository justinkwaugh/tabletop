<script lang="ts">
    import { MachineState } from '@tabletop/great-zimbabwe'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import ActionLine from '../cards/ActionLine.svelte'
    import CulturePanel from './CulturePanel.svelte'
    import GameEndPanel from './GameEndPanel.svelte'
    import GenerosityPanel from './GenerosityPanel.svelte'
    import RaisePlanPanel from './RaisePlanPanel.svelte'
    import WaitingView from './WaitingView.svelte'

    const session = getGameSession()
    const state = $derived(session.gameState.machineState)
</script>

{#if session.isViewingHistory}
    <p class="line">
        {#if session.historyStep}
            <ActionLine action={session.historyStep} />
        {:else}
            The game begins.
        {/if}
    </p>
{:else if session.gameState.result || state === MachineState.EndOfGame || session.gameCall}
    <GameEndPanel />
{:else if state === MachineState.Generosity}
    <GenerosityPanel />
    <RaisePlanPanel />
{:else if !session.isMyTurn}
    <WaitingView />
    <RaisePlanPanel />
{:else if state === MachineState.FirstMonuments}
    <p class="line">Press a marked starting area to build your first monument.</p>
{:else if state === MachineState.ReligionAndCulture}
    <CulturePanel />
{/if}

<style>
    .line {
        margin: 0;
        padding: 10px 14px;
        text-align: center;
        font-size: 15px;
    }
</style>
