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
        [MachineState.TakingRupee]: 'taking a rupee for two discards',
        [MachineState.KeepingCards]: 'choosing what survives the purge',
        [MachineState.SheddingHand]: 'looking over a hand',
        [MachineState.TrimmingTableau]: 'trimming a tableau',
        [MachineState.Answering]: 'thinking over an offer'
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
