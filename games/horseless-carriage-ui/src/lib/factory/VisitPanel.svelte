<script lang="ts">
    import {
        BRAND_DETAILS,
        BuildStatus,
        DEPARTMENTS,
        MAINLINES,
        MachineState,
        TECHNOLOGIES,
        brochuresOf
    } from '@tabletop/horseless-carriage'
    import BeltGroup from '$lib/components/BeltGroup.svelte'
    import Step from '$lib/components/Step.svelte'
    import type { Place } from '$lib/model/session.svelte.js'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import DealerPlate from '$lib/pieces/DealerPlate.svelte'
    import StationIcon from '$lib/pieces/StationIcon.svelte'

    // A look at somebody else's factory, which leaves the player's own step as it is.
    const session = getGameSession()
    const { host } = $derived(session)
    const { name } = $derived(BRAND_DETAILS[host.brand])

    const prompt = $derived.by(() => {
        const owner = `This factory belongs to ${session.getPlayerName(host.playerId)}.`
        if (session.isViewingHistory || session.machineState !== MachineState.Building) {
            return owner
        }
        switch (host.building) {
            case BuildStatus.Built:
                return `${owner} They have finished building this year.`
            case BuildStatus.Submitted:
                return `${owner} Their plan is ready, but hidden until it is built.`
            default:
                return `${owner} They are still planning.`
        }
    })

    const brochures = $derived(brochuresOf(session.gameState, host))
    const stations = $derived(
        [...MAINLINES, ...DEPARTMENTS, ...TECHNOLOGIES].flatMap((type) =>
            host.factory.stations.filter((station) => station.type === type)
        )
    )

    const WAYS_BACK: Record<Place, string> = {
        factory: 'Return to my factory',
        market: 'Return to the market',
        research: 'Return to research',
        focus: 'Return to the garages',
        race: 'Return to the race'
    }
    const { home } = $derived(session)
</script>

<Step headline={['The', name, 'factory']} short="{name} factory" {prompt}>
    {#snippet buttons()}
        {#if session.me || home !== 'factory'}
            <button
                type="button"
                class="hc-button"
                onclick={() => (home === 'factory' ? session.showWorks() : session.goTo(home))}
                >{WAYS_BACK[home]}</button
            >
        {/if}
    {/snippet}
    {#snippet belt()}
        {#if brochures.length > 0}
            <BeltGroup title={brochures.length > 1 ? 'Their dealerships' : 'Their dealership'}>
                {#each brochures as brochure (brochure.dealerId)}
                    <DealerPlate {brochure} playerId={host.playerId} />
                {/each}
            </BeltGroup>
        {/if}
        {#if stations.length > 0}
            <BeltGroup title="In their factory">
                {#each stations as { id, type } (id)}
                    <StationIcon {type} brand={host.brand} cell={20} />
                {/each}
            </BeltGroup>
        {/if}
    {/snippet}
</Step>
