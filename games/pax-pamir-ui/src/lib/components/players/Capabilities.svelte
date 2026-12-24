<script lang="ts">
    import { Capability } from '@tabletop/pax-pamir'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import Cube from '../pieces/Cube.svelte'
    import CapabilitySlip from './CapabilitySlip.svelte'

    // The capabilities a player keeps beside their tableau, stacked in columns as tall as a card.
    let { playerId, mine = false }: { playerId: string; mine?: boolean } = $props()

    const session = getGameSession()
    const held = $derived(session.capabilitiesOf(playerId))
    const prisoners = $derived(session.gameState.getPlayerState(playerId).prisoners ?? [])
    // Prisoners outlast the Dungeon, and can still be let go.
    const orphaned = $derived(
        prisoners.length > 0 && !held.some(({ cardId }) => cardId === Capability.Dungeon)
    )
    const release = { capability: Capability.Dungeon, release: true } as const
    const releasable = $derived(
        mine &&
            session.canAct &&
            !session.choosingCards &&
            session.powerProblem(release) === undefined
    )
</script>

{#if held.length > 0 || orphaned}
    <div class="capabilities" class:mine role="group" aria-label="Capabilities">
        {#each held as each (each.cardId)}
            <CapabilitySlip
                held={each}
                {mine}
                prisoners={each.cardId === Capability.Dungeon ? prisoners : []}
            />
        {/each}
        {#if orphaned}
            <div class="prisoners">
                <span class="name">Prisoners</span>
                {#each prisoners as ownerId, index (index)}
                    <Cube
                        playerId={ownerId}
                        size={15}
                        label="Prisoner of {session.nameOf(playerId)}, a spy of {session.nameOf(
                            ownerId
                        )}"
                    />
                {/each}
                {#if releasable}
                    <button
                        type="button"
                        class="release"
                        onclick={() => session.startPower(release)}>Release</button
                    >
                {/if}
            </div>
        {/if}
    </div>
{/if}

<style>
    .capabilities {
        display: grid;
        flex-shrink: 0;
        grid-auto-columns: minmax(132px, max-content);
        grid-auto-flow: column;
        grid-template-rows: repeat(3, 1fr);
        align-self: stretch;
        gap: 3px 5px;
    }
    .capabilities.mine {
        grid-template-rows: repeat(4, 1fr);
    }
    .prisoners {
        display: flex;
        align-items: center;
        gap: 4px;
        padding: 0 5px 0 7px;
        border-radius: 3px;
        background: var(--pp-wool-high);
        color: var(--pp-dim);
        font-size: 12.5px;
        line-height: 1;
        white-space: nowrap;
    }
    .name {
        flex: 1;
    }
    .release {
        position: relative;
        margin-right: -2px;
        padding: 4px 8px;
        border-radius: 3px;
        background: var(--pp-camel);
        color: var(--pp-camel-ink);
        font-weight: 700;
        cursor: pointer;
    }
    .release::after {
        content: '';
        position: absolute;
        inset: -5px;
    }
</style>
