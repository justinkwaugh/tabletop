<script lang="ts">
    import type { Color } from '@tabletop/common'
    import {
        ERAS,
        KINGDOMS,
        KINGDOM_IDS,
        KingdomId,
        LANDS_TO_ACTIVATE,
        landOf,
        type UrGameState
    } from '@tabletop/ur-1830-bc'
    import { stateShape } from '$lib/utils/stateShape.js'
    import { StateColor, StateInk } from '$lib/utils/palette.js'
    import OwnershipMarker from '../board/OwnershipMarker.svelte'
    import { onDestroy } from 'svelte'

    // The six states, one card each: a header in the state's colour with its shape, name and
    // number; its treasury; its settled land, or once it has risen its digging crews; and its
    // monarch.
    let {
        gameState,
        colorOf,
        nameOf,
        operating,
        onSpotlight
    }: {
        gameState: UrGameState
        colorOf: (playerId: string) => Color | undefined
        nameOf: (playerId: string) => string
        // The state taking its turn, whose card is outlined like the player's seal.
        operating?: KingdomId
        onSpotlight?: (kingdomId: KingdomId | undefined) => void
    } = $props()

    const ROMAN = ['I', 'II', 'III', 'IV', 'M']
    const ORDINAL = ['1st', '2nd', '3rd', '4th', '5th', '6th']
    // A small flat-topped hex for each land a state needs to rise.
    const PIP = 'M-6,0 L-3,-5.2 L3,-5.2 L6,0 L3,5.2 L-3,5.2 Z'

    function settled(kingdomId: KingdomId) {
        return landOf(kingdomId).filter((hexId) => gameState.land[hexId] !== undefined).length
    }

    onDestroy(() => onSpotlight?.(undefined))

    const order = $derived(gameState.development?.order ?? [])
</script>

<div class="charts">
    {#each KINGDOM_IDS as kingdomId (kingdomId)}
        {@const kingdom = gameState.kingdoms.find((candidate) => candidate.id === kingdomId)}
        {@const shape = stateShape(kingdomId)}
        {@const place = order.indexOf(kingdomId)}
        {@const color = StateColor[kingdomId]}
        {@const ink = StateInk[kingdomId]}
        {#if kingdom}
            <div
                class="chart"
                role="group"
                aria-label={KINGDOMS[kingdomId].name}
                class:emerging={!kingdom.active}
                class:operating={kingdomId === operating}
                onpointerenter={() => onSpotlight?.(kingdomId)}
                onpointerleave={() => onSpotlight?.(undefined)}
            >
                <div class="band" style:background={color} style:color={ink}>
                    <svg viewBox={shape.viewBox} class="shape" aria-hidden="true">
                        <path
                            d={shape.outline}
                            fill={ink}
                            stroke={ink}
                            stroke-width="10"
                            stroke-linejoin="round"
                        ></path>
                    </svg>
                    <span class="name">{KINGDOMS[kingdomId].name}</span>
                    <span class="number">{KINGDOMS[kingdomId].number}</span>
                </div>
                <div class="card">
                    <div class="treasury">
                        <b>{kingdom.treasury}</b><small>spl</small>
                        {#if place >= 0}
                            <span class="place" title="Place in the order of development">
                                <small>Develops</small>
                                <b>{ORDINAL[place]}</b>
                            </span>
                        {/if}
                    </div>
                    <div class="row">
                        {#if kingdom.active}
                            <small class="caption">Crews</small>
                            <span class="crews">
                                {#each kingdom.crews as crew, index (index)}
                                    <span
                                        class="crew"
                                        title="Era {ROMAN[ERAS.indexOf(crew.era)]} digging crew"
                                    >
                                        <svg viewBox="-6 -9 12 18" aria-hidden="true">
                                            <path
                                                d="M0,-9 v10.5 M-2.6,-9 h5.2 M-3,1.5 h6 v2.2 q0,3.4 -3,4.6 q-3,-1.2 -3,-4.6 z"
                                                fill="currentColor"
                                                stroke="currentColor"
                                                stroke-width="1.3"
                                                stroke-linejoin="round"
                                            ></path>
                                        </svg>{ROMAN[ERAS.indexOf(crew.era)]}
                                    </span>
                                {:else}
                                    <span class="muted">none</span>
                                {/each}
                            </span>
                        {:else}
                            <small class="caption">Settled</small>
                            <svg
                                class="pips"
                                viewBox="-7 -6 {LANDS_TO_ACTIVATE * 14} 12"
                                role="img"
                                aria-label="{settled(
                                    kingdomId
                                )} of {LANDS_TO_ACTIVATE} lands settled"
                            >
                                {#each { length: LANDS_TO_ACTIVATE } as _, index (index)}
                                    <path
                                        d={PIP}
                                        transform="translate({index * 14} 0)"
                                        fill={index < settled(kingdomId)
                                            ? StateColor[kingdomId]
                                            : 'none'}
                                        stroke={index < settled(kingdomId) ? '#2b2420' : '#b8a68a'}
                                        stroke-width="1.2"
                                        stroke-linejoin="round"
                                    ></path>
                                {/each}
                            </svg>
                        {/if}
                    </div>
                    <div class="row monarch">
                        {#if kingdom.monarchId}
                            <svg viewBox="-12 -12 24 24" class="marker" aria-hidden="true">
                                <OwnershipMarker
                                    x={0}
                                    y={0}
                                    size={22}
                                    color={colorOf(kingdom.monarchId)}
                                />
                            </svg>
                            <span class="who">{nameOf(kingdom.monarchId)}</span>
                        {:else}
                            <span class="muted">no monarch</span>
                        {/if}
                    </div>
                </div>
            </div>
        {/if}
    {/each}
</div>

<style>
    .charts {
        display: grid;
        grid-template-columns: repeat(auto-fill, minmax(140px, 1fr));
        gap: 10px;
        font-family: 'Ur Inter', sans-serif;
        color: #2b2420;
    }
    .chart {
        overflow: hidden;
        border-radius: 4px;
        background: #f8eedb;
        box-shadow: 0 0 0 1px rgba(28, 18, 12, 0.55);
    }
    .chart.operating {
        outline: 4px solid var(--ur-gold);
        outline-offset: 2px;
    }
    .band {
        display: flex;
        align-items: center;
        gap: 6px;
        height: 34px;
        padding: 0 6px 0 7px;
        border-bottom: 1px solid rgba(28, 18, 12, 0.55);
    }
    .shape {
        flex: none;
        width: 22px;
        height: 22px;
    }
    .name {
        flex: 1;
        min-width: 0;
        font-family: 'Ur Cinzel', serif;
        font-size: 13px;
        font-weight: 800;
        letter-spacing: 0.04em;
        text-transform: uppercase;
        white-space: nowrap;
        overflow: hidden;
        text-overflow: ellipsis;
    }
    .number {
        flex: none;
        display: grid;
        place-items: center;
        box-sizing: border-box;
        width: 22px;
        height: 22px;
        border: 1.5px solid currentColor;
        border-radius: 2px;
        font-family: 'Ur Garamond', serif;
        font-size: 16px;
        font-weight: 700;
        line-height: 1;
    }
    .card {
        display: flex;
        flex-direction: column;
        gap: 5px;
        padding: 4px 8px 7px;
    }
    .treasury {
        display: flex;
        align-items: baseline;
        gap: 4px;
        border-bottom: 1px solid #e2d3b6;
        padding-bottom: 2px;
    }
    .treasury b {
        font-family: 'Ur Garamond', serif;
        font-size: 28px;
        font-weight: 600;
        line-height: 1;
        font-variant-numeric: lining-nums;
    }
    .treasury small,
    .caption {
        color: #8a7860;
        font-size: 10px;
        font-weight: 600;
        letter-spacing: 0.1em;
        text-transform: uppercase;
    }
    .row {
        display: flex;
        align-items: center;
        gap: 6px;
        min-height: 22px;
    }
    .pips {
        height: 12px;
        margin-left: auto;
    }
    .crews {
        display: flex;
        gap: 4px;
        margin-left: auto;
    }
    .crew {
        display: flex;
        align-items: center;
        gap: 1px;
        padding: 0 4px 0 2px;
        border-radius: 3px;
        background: #ecdcbd;
        font-family: 'Ur Garamond', serif;
        font-size: 13px;
        font-weight: 700;
    }
    .crew svg {
        width: 9px;
        height: 13px;
    }
    .marker {
        flex: none;
        width: 22px;
        height: 22px;
    }
    .who {
        min-width: 0;
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
        font-size: 13px;
        font-weight: 700;
    }
    .place {
        display: flex;
        flex-direction: column;
        align-items: flex-end;
        align-self: flex-end;
        margin-left: auto;
    }
    .place small {
        font-size: 9px;
    }
    .treasury .place b {
        font-size: 17px;
    }
    .muted {
        color: #9a8a72;
        font-size: 12px;
        font-style: italic;
    }
</style>
