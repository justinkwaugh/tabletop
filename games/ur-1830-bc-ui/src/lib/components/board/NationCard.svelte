<script lang="ts">
    import type { Color } from '@tabletop/common'
    import {
        KINGDOMS,
        KingdomId,
        NATIONS,
        NationStatus,
        type NationId,
        type HydratedUrGameState
    } from '@tabletop/ur-1830-bc'
    import { stateShape } from '$lib/utils/stateShape.js'
    import { StateColor, StateInk } from '$lib/utils/palette.js'
    import { NATION_POWER } from '$lib/utils/nationPowers.js'
    import OwnershipMarker from './OwnershipMarker.svelte'

    // One independent nation's card: its name as on the map over a dotted rule like its border,
    // its treaty price and tribute, its special power and its holder.
    let {
        gameState,
        nationId,
        colorOf,
        nameOf,
        treaty = false,
        onSpotlight
    }: {
        gameState: HydratedUrGameState
        nationId: NationId
        colorOf: (playerId: string) => Color | undefined
        nameOf: (playerId: string) => string
        treaty?: boolean
        onSpotlight?: (nationId: NationId | undefined) => void
    } = $props()

    const nation = $derived(gameState.nation(nationId))
    const definition = $derived(NATIONS[nationId])
    const dissolved = $derived(nation.status === NationStatus.Dissolved)
</script>

<div
    class="card"
    class:dissolved
    class:treaty
    role="group"
    aria-label={definition.name}
    onpointerenter={(event) => event.pointerType === 'mouse' && onSpotlight?.(nationId)}
    onpointerleave={() => onSpotlight?.(undefined)}
>
    <div class="name">{definition.name}</div>
    <div class="figures">
        <div>
            <small>Price</small>
            <b>{definition.price}</b>
        </div>
        <div class="tribute">
            <small>Tribute</small>
            <b>+{definition.yield}</b>
        </div>
    </div>
    <p class="power">{NATION_POWER[nationId]}</p>
    <div class="holder">
        {#if dissolved}
            <span class="muted">dissolved</span>
        {:else if nation.ownerKingdomId}
            {@const shape = stateShape(nation.ownerKingdomId)}
            <span class="state" style:background={StateColor[nation.ownerKingdomId]}>
                <svg viewBox={shape.viewBox} aria-hidden="true">
                    <path
                        d={shape.outline}
                        fill={StateInk[nation.ownerKingdomId]}
                        stroke={StateInk[nation.ownerKingdomId]}
                        stroke-width="10"
                        stroke-linejoin="round"
                    ></path>
                </svg>
            </span>
            <span class="who">{KINGDOMS[nation.ownerKingdomId].name}</span>
        {:else if nation.ownerPlayerId}
            <svg viewBox="-12 -12 24 24" class="marker" aria-hidden="true">
                <OwnershipMarker x={0} y={0} size={22} color={colorOf(nation.ownerPlayerId)} />
            </svg>
            <span class="who">{nameOf(nation.ownerPlayerId)}</span>
        {:else}
            <span class="muted">unclaimed</span>
        {/if}
    </div>
</div>

<style>
    .card {
        box-sizing: border-box;
        height: 100%;
        font-family: 'Ur Inter', sans-serif;
        color: #2b2420;
        display: flex;
        flex-direction: column;
        gap: 4px;
        padding: 5px 8px 7px;
        border-radius: 4px;
        background: #f8eedb;
        box-shadow: 0 0 0 1px rgba(28, 18, 12, 0.55);
    }
    .card.dissolved {
        opacity: 0.45;
    }
    .card.treaty {
        outline: 3px solid var(--ur-button, #dfa64d);
        outline-offset: 2px;
    }
    .name {
        padding-bottom: 3px;
        border-bottom: 2px dotted #5a3a30;
        color: #8a3f38;
        font-family: 'Ur Ruqaa', serif;
        font-size: 19px;
        line-height: 1.15;
        white-space: nowrap;
        overflow: hidden;
        text-overflow: ellipsis;
    }
    .figures {
        display: grid;
        grid-template-columns: 1fr 1fr;
    }
    .figures div {
        display: flex;
        flex-direction: column;
        gap: 1px;
    }
    .figures .tribute {
        align-items: flex-end;
    }
    .figures b {
        font-family: 'Ur Garamond', serif;
        font-size: 24px;
        font-weight: 600;
        line-height: 1;
    }
    .figures small {
        color: #8a7860;
        font-size: 10px;
        font-weight: 600;
        letter-spacing: 0.1em;
        text-transform: uppercase;
    }
    .tribute b {
        color: #3e7a3a;
    }
    .power {
        flex: 1;
        margin: 0;
        color: #5a4a3a;
        font-size: 11.5px;
        line-height: 1.3;
    }
    .holder {
        display: flex;
        align-items: center;
        gap: 6px;
        min-height: 22px;
    }
    .marker {
        flex: none;
        width: 22px;
        height: 22px;
    }
    .state {
        flex: none;
        display: grid;
        place-items: center;
        box-sizing: border-box;
        width: 22px;
        height: 22px;
        border-radius: 2px;
        box-shadow: 0 0 0 1px rgba(28, 18, 12, 0.55);
    }
    .state svg {
        width: 16px;
        height: 15px;
    }
    .who {
        min-width: 0;
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
        font-size: 13px;
        font-weight: 700;
    }
    .muted {
        color: #9a8a72;
        font-size: 12px;
        font-style: italic;
    }
</style>
