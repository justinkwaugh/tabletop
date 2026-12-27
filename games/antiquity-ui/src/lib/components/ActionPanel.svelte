<script lang="ts">
    import { MachineState } from '@tabletop/antiquity'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import CityPanel from './CityPanel.svelte'
    import EndPanel from './EndPanel.svelte'
    import ExplorePanel from './ExplorePanel.svelte'
    import FirstCityPanel from './FirstCityPanel.svelte'
    import GravesPanel from './GravesPanel.svelte'
    import HarvestOrderPanel from './HarvestOrderPanel.svelte'
    import LandPanel from './LandPanel.svelte'
    import LookPanel from './LookPanel.svelte'
    import PollutionPanel from './PollutionPanel.svelte'
    import StoringPanel from './StoringPanel.svelte'
    import WaitingPanel from './WaitingPanel.svelte'
    import CityDock from './phone/CityDock.svelte'
    import LandDock from './phone/LandDock.svelte'

    const session = getGameSession()
    const { city, land, burden } = session

    const building = $derived(
        session.acting && session.machineState === MachineState.BuildingCities
    )
</script>

{#if land.ordered}
    <HarvestOrderPanel />
{:else if city.looked && !building}
    <LookPanel building={city.looked} />
{:else if session.gameState.result && !session.isViewingHistory}
    <EndPanel />
{:else if building}
    {#if session.compact}<CityDock />{:else}<CityPanel />{/if}
{:else if land.placingFirst}
    <FirstCityPanel />
{:else if land.working}
    {#if session.compact}<LandDock />{:else}<LandPanel />{/if}
{:else if burden.storing}
    <StoringPanel />
{:else if land.exploring}
    <ExplorePanel />
{:else if land.polluting}
    <PollutionPanel />
{:else if burden.burying}
    <GravesPanel />
{:else}
    <WaitingPanel />
{/if}
