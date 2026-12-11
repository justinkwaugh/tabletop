<script lang="ts">
    import type { Color } from '@tabletop/common'
    import {
        ERA_DEFINITIONS,
        KINGDOM_IDS,
        KINGDOMS,
        LANDS_TO_ACTIVATE,
        landOf,
        type UrGameState
    } from '@tabletop/ur-1830-bc'
    import { KingdomColor, KingdomInk, SealFill, SealInk } from '$lib/utils/palette.js'

    let {
        gameState,
        colorOf,
        nameOf
    }: {
        gameState: UrGameState
        colorOf: (playerId: string) => Color | undefined
        nameOf: (playerId: string) => string
    } = $props()

    function colonized(kingdomId: (typeof KINGDOM_IDS)[number]) {
        return landOf(kingdomId).filter((hexId) => gameState.land[hexId] !== undefined).length
    }

    const order = $derived(gameState.development?.order ?? [])
</script>

<!-- The six states' treasury charts. -->
<div class="states">
    {#each KINGDOM_IDS as kingdomId (kingdomId)}
        {@const kingdom = gameState.kingdoms.find((candidate) => candidate.id === kingdomId)}
        {@const monarchColor = kingdom?.monarchId ? colorOf(kingdom.monarchId) : undefined}
        {@const place = order.indexOf(kingdomId)}
        {#if kingdom}
            <div class="tablet" class:emerging={!kingdom.active}>
                <div
                    class="band"
                    style:background={KingdomColor[kingdomId]}
                    style:color={KingdomInk[kingdomId]}
                >
                    <span class="name">{KINGDOMS[kingdomId].name}</span>
                    <span class="number">{KINGDOMS[kingdomId].number}</span>
                </div>
                <div class="body">
                    <div class="treasury">{kingdom.treasury}<small>SPL</small></div>
                    {#if kingdom.monarchId && monarchColor}
                        <div
                            class="monarch"
                            style:background={SealFill[monarchColor]}
                            style:color={SealInk[monarchColor]}
                        >
                            ♛ {nameOf(kingdom.monarchId)}
                        </div>
                    {:else}
                        <div class="monarch muted">no monarch</div>
                    {/if}
                    <div class="row">
                        {#if kingdom.active}
                            <span
                                >{kingdom.crews.length
                                    ? kingdom.crews
                                          .map((crew) => ERA_DEFINITIONS[crew.era].crew.label)
                                          .join(' · ')
                                    : 'no crew'}</span
                            >
                            {#if place >= 0}<span class="hourglass" title="Development order"
                                    >⧗{place + 1}</span
                                >{/if}
                        {:else}
                            <span>emerging {colonized(kingdomId)}/{LANDS_TO_ACTIVATE}</span>
                        {/if}
                    </div>
                </div>
            </div>
        {/if}
    {/each}
</div>

<style>
    .states {
        display: grid;
        grid-template-columns: repeat(auto-fill, minmax(140px, 1fr));
        gap: 10px;
        font-family: 'Ur Inter', sans-serif;
    }
    .tablet {
        background: var(--ur-shell);
        border: 2px solid var(--ur-bitumen);
        border-radius: 10px;
        overflow: hidden;
        color: var(--ur-bitumen);
    }
    .tablet.emerging {
        opacity: 0.75;
    }
    .band {
        display: flex;
        justify-content: space-between;
        align-items: baseline;
        padding: 3px 10px;
        border-bottom: 2px solid var(--ur-bitumen);
    }
    .name {
        font-family: 'Ur Cinzel', serif;
        font-weight: 800;
        font-size: 18px;
    }
    .number {
        font-weight: 800;
    }
    .body {
        padding: 6px 10px 8px;
        display: grid;
        gap: 4px;
    }
    .treasury {
        font-weight: 800;
        font-size: 24px;
        line-height: 1;
    }
    .treasury small {
        font-size: 11px;
        margin-left: 3px;
        font-weight: 700;
        color: #6b5a48;
    }
    .monarch {
        border-radius: 4px;
        padding: 1px 6px;
        font-weight: 700;
        font-size: 13px;
        border: 1.5px solid var(--ur-bitumen);
    }
    .monarch.muted {
        border-style: dashed;
        color: #7a6a58;
    }
    .row {
        display: flex;
        justify-content: space-between;
        font-size: 13px;
        font-weight: 700;
    }
    .hourglass {
        color: var(--ur-carnelian);
    }
</style>
