<script lang="ts">
    import { MachineState } from '@tabletop/food-chain-magnate'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import ActionLine from '../ActionLine.svelte'
    import CoffeeShopPanel from './CoffeeShopPanel.svelte'
    import DinnerPanel from './DinnerPanel.svelte'
    import FirstRestaurantPanel from './FirstRestaurantPanel.svelte'
    import FreezerPanel from './FreezerPanel.svelte'
    import GameEndPanel from './GameEndPanel.svelte'
    import OrderPanel from './OrderPanel.svelte'
    import PaydayPanel from './PaydayPanel.svelte'
    import PizzaRadioPanel from './PizzaRadioPanel.svelte'
    import ReservePanel from './ReservePanel.svelte'
    import StructurePanel from './StructurePanel.svelte'
    import WaitingView from './WaitingView.svelte'
    import WorkPanel from './WorkPanel.svelte'

    const session = getGameSession()
    const state = $derived(session.gameState.machineState)
</script>

{#if session.isViewingHistory}
    <p class="line">
        {#if session.historyStep}
            <ActionLine action={session.historyStep} />
        {:else}
            The diners are about to open.
        {/if}
    </p>
{:else if session.gameState.result || state === MachineState.EndOfGame || session.gameCall}
    <GameEndPanel />
{:else if session.dinnerNews}
    <DinnerPanel />
{:else if !session.isMyTurn}
    <WaitingView />
{:else if state === MachineState.FirstRestaurants}
    <FirstRestaurantPanel />
{:else if state === MachineState.ChoosingReserve}
    <ReservePanel />
{:else if state === MachineState.Restructuring}
    <StructurePanel />
{:else if state === MachineState.OrderOfBusiness}
    <OrderPanel />
{:else if state === MachineState.Working}
    <WorkPanel />
{:else if state === MachineState.Payday}
    <PaydayPanel />
{:else if state === MachineState.PizzaRadios}
    <PizzaRadioPanel />
{:else if state === MachineState.CleanUp && session.coffeeShop?.errand}
    <CoffeeShopPanel />
{:else if state === MachineState.CleanUp}
    <FreezerPanel />
{:else}
    <WaitingView />
{/if}

<style>
    .line {
        margin: 0;
        padding: 10px 14px;
        text-align: center;
        font-size: 15px;
    }
</style>
