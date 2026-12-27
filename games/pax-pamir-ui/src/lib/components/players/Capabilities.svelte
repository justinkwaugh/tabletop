<script lang="ts">
    import { Capability } from '@tabletop/pax-pamir'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import CapabilitySlip from './CapabilitySlip.svelte'
    import Prisoners from './Prisoners.svelte'

    let { playerId }: { playerId: string } = $props()

    const session = getGameSession()
    const held = $derived(session.capabilitiesOf(playerId))
    const prisoners = $derived(session.prisonersOf(playerId))
    // Prisoners outlast the Dungeon.
    const loose = $derived(
        prisoners.length > 0 && !held.some(({ cardId }) => cardId === Capability.Dungeon)
    )
</script>

{#if held.length > 0 || loose}
    <h4>Capabilities</h4>
    <div class="capabilities" role="group" aria-label="Capabilities of {session.nameOf(playerId)}">
        {#each held as each (each.cardId)}
            <CapabilitySlip
                held={each}
                mine={playerId === session.myPlayerId}
                prisoners={each.cardId === Capability.Dungeon ? prisoners : []}
            />
        {/each}
        {#if loose}<Prisoners {playerId} />{/if}
    </div>
{/if}

<style>
    h4 {
        margin: 3px 10px 5px;
        font-size: 13.5px;
        font-weight: 700;
    }
    .capabilities {
        display: flex;
        flex-wrap: wrap;
        gap: 4px;
        padding: 0 10px 6px;
    }
</style>
