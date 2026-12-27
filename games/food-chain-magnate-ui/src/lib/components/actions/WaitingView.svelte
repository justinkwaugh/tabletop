<script lang="ts">
    import { MachineState, coffeeShopBuilder } from '@tabletop/food-chain-magnate'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import { list } from '$lib/utils/describe.js'
    import { latestRow } from '$lib/utils/history.js'
    import ChainTag from '../history/ChainTag.svelte'
    import HistoryRow from '../history/HistoryRow.svelte'
    import OrderTrack from './OrderTrack.svelte'

    const session = getGameSession()
    const gameState = $derived(session.gameState)

    const waitingFor = $derived.by(() => {
        const names = gameState.activePlayerIds.map((playerId) => session.nameOf(playerId))
        if (names.length === 0) return undefined
        const who = list(names)
        const is = names.length === 1 ? 'is' : 'are'
        switch (gameState.machineState) {
            case MachineState.FirstRestaurants:
                return `${who} ${is} choosing where their first restaurant opens`
            case MachineState.ChoosingReserve:
                return `${who} ${is} choosing a bank reserve card`
            case MachineState.Restructuring:
                return `${who} ${is} deciding who works today`
            case MachineState.OrderOfBusiness:
                return `${who} ${is} choosing a place in the order of business`
            case MachineState.Working:
                return `${who} ${is} at work`
            case MachineState.Payday:
                return `${who} ${is} paying salaries`
            case MachineState.PizzaRadios:
                return `${who} ${is} placing a pizza radio`
            case MachineState.CleanUp:
                return coffeeShopBuilder(gameState) !== undefined
                    ? `${who} ${is} opening a coffee shop`
                    : `${who} ${is} packing the freezer`
            default:
                return `Waiting for ${who}`
        }
    })
    const latest = $derived(latestRow(session.actions))
    const actingAlone = $derived(
        gameState.activePlayerIds.length === 1 ? gameState.activePlayerIds[0] : undefined
    )

    const settled = $derived.by(() => {
        const me = session.me
        if (!me || gameState.activePlayerIds.length === 0) return undefined
        switch (gameState.machineState) {
            case MachineState.ChoosingReserve:
                return me.reserve !== undefined ? 'Your reserve card is in.' : undefined
            case MachineState.Restructuring:
                return me.structure !== undefined
                    ? 'You have chosen who works today. The others see it once everyone has chosen.'
                    : undefined
            default:
                return undefined
        }
    })
</script>

<div class="waiting">
    {#if waitingFor}
        <p class="for">
            {#if actingAlone}<ChainTag playerId={actingAlone} named={false} />{/if}
            {waitingFor}
        </p>
    {/if}
    {#if settled}<p class="last">{settled}</p>{/if}
    {#if gameState.machineState === MachineState.OrderOfBusiness}
        <OrderTrack />
    {/if}
    {#if latest}
        <div class="latest"><HistoryRow row={latest} /></div>
    {/if}
</div>

<style>
    .waiting {
        display: flex;
        flex-direction: column;
        align-items: center;
        gap: 4px;
        padding: 9px 14px;
        text-align: center;
    }
    p {
        margin: 0;
    }
    .for {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        justify-content: center;
        gap: 4px 7px;
        font-size: 15px;
        font-weight: 700;
        overflow-wrap: anywhere;
    }
    .latest {
        max-width: min(100%, 520px);
        font-size: 13.5px;
        text-align: left;
    }
    .last {
        font-size: 13.5px;
        color: var(--fc-ink-soft);
    }
</style>
