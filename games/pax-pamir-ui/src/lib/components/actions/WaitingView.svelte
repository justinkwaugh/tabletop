<script lang="ts">
    import { MachineState } from '@tabletop/pax-pamir'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import StoryLine from '../story/StoryLine.svelte'
    import Panel from './Panel.svelte'

    const session = getGameSession()
    const state = $derived(session.gameState)

    const DOING: Partial<Record<MachineState, string>> = {
        [MachineState.ChoosingLoyalty]: 'choosing a loyalty',
        [MachineState.PlacingUnits]: 'placing units',
        [MachineState.PayingDebt]: 'paying off a Leveraged card',
        [MachineState.Overthrown]: 'choosing the card to lose',
        [MachineState.TakingRupee]: 'choosing whose rupee to take',
        [MachineState.KeepingCards]: 'choosing what survives the purge',
        [MachineState.SheddingHand]: 'choosing cards to discard',
        [MachineState.TrimmingTableau]: 'trimming a tableau',
        [MachineState.Answering]: 'thinking over an offer',
        [MachineState.Avenging]: 'choosing whose Badal token to take',
        [MachineState.Withdrawing]: 'choosing units to remove',
        [MachineState.Reinforcing]: 'placing armies in Persia',
        [MachineState.GivingUp]: 'choosing a Patriot or a gift to lose',
        [MachineState.PayingOverhead]: 'paying for capabilities',
        [MachineState.Interrupting]: 'deciding whether to stop that'
    }
    const names = $derived(state.activePlayerIds.map((playerId) => session.nameOf(playerId)))
    const who = $derived(new Intl.ListFormat('en', { type: 'conjunction' }).format(names))
    const left = $derived(state.turn.actionsLeft)
</script>

<Panel>
    {#snippet prompt()}
        {#if state.machineState === MachineState.Acting}
            {who} has {left === 0 ? 'no actions' : left === 1 ? 'one action' : `${left} actions`} left
        {:else if names.length > 0}
            {who} {names.length === 1 ? 'is' : 'are'} {DOING[state.machineState] ?? 'taking a turn'}
        {/if}
    {/snippet}
    {#snippet detail()}
        {#if session.latestStoriedAction}<StoryLine action={session.latestStoriedAction} />{/if}
    {/snippet}
</Panel>
