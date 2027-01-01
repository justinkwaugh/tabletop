<script lang="ts">
    import type { Color } from '@tabletop/common'
    import type { HydratedFeudumGameState } from '@tabletop/feudum'
    import MapContents from '$lib/components/map/MapContents.svelte'
    import MapGround from '$lib/components/map/MapGround.svelte'
    import MapLocations from '$lib/components/map/MapLocations.svelte'
    import MapPieces from '$lib/components/map/MapPieces.svelte'
    import MapRoutes from '$lib/components/map/MapRoutes.svelte'
    import { setMapCopy } from '$lib/components/map/mapCopy.js'
    import GoodToken from '$lib/components/pieces/GoodToken.svelte'
    import MonsterToken from '$lib/components/pieces/MonsterToken.svelte'
    import PawnPiece from '$lib/components/pieces/PawnPiece.svelte'
    import VesselToken from '$lib/components/pieces/VesselToken.svelte'
    import BoardFrame from '$lib/components/tracks/BoardFrame.svelte'
    import EpochSky from '$lib/components/tracks/EpochSky.svelte'
    import TrackGround from '$lib/components/tracks/TrackGround.svelte'
    import TrackLayers from '$lib/components/tracks/TrackLayers.svelte'
    import { NoBoardOffer, type BoardOffer } from '$lib/model/boardOffer.js'
    import { PlainChrome } from '$lib/model/boardChrome.js'
    import type { SeatPaint } from '$lib/model/seatPaint.js'
    import { trayKey } from '$lib/model/spaceGlass.js'
    import { TrayGap, TrayPad, TrayShare, type GlassPlace } from '$lib/model/spacePlace.js'
    import type { SpaceFace } from '$lib/model/tableLayers.svelte.js'

    let {
        face,
        at,
        state,
        tracks,
        offer,
        paintOf,
        colourOf
    }: {
        face: SpaceFace
        at: GlassPlace
        state: HydratedFeudumGameState
        tracks: HydratedFeudumGameState
        offer: BoardOffer
        paintOf: (playerId: string) => SeatPaint
        colourOf: (playerId: string) => Color
    } = $props()

    let view = $derived(face.glass.view)
    let spaces = $derived(face.glass.spaces)
    let lent = $derived(new Set(face.glass.tray.map((piece) => trayKey(piece, face.spaceId))))
    let chrome = $derived({
        ...PlainChrome,
        offer: { ...NoBoardOffer, staged: offer.staged, vesselsMoved: offer.vesselsMoved }
    })

    setMapCopy({
        glass: {
            get offer() {
                return offer
            },
            get spaceId() {
                return face.spaceId
            },
            inTray: (piece) => lent.has(piece)
        }
    })
</script>

{#snippet counted(count: number)}
    {#if count > 1}<b>{count}</b>{/if}
{/snippet}

<div class="picture" aria-hidden="true" inert>
    <svg
        width={at.piece.width}
        height={at.piece.height}
        viewBox="{view.x} {view.y} {view.width} {view.height}"
    >
        <BoardFrame />
        <MapGround />
        <TrackGround {state} {paintOf} {colourOf} />
        <MapRoutes {chrome} />
        <MapLocations {state} {paintOf} {chrome} {spaces} />
        <EpochSky {state} {chrome} />
        <MapContents {state} {paintOf} {chrome} {spaces} />
        <MapPieces {state} {paintOf} {chrome} {spaces} />
        <TrackLayers state={tracks} {paintOf} {colourOf} {chrome} />
    </svg>
    <span class="rim"></span>
    {#if at.tray}
        {@const { box, size } = at.tray}
        <div
            class="tray"
            style:left="{box.x - at.piece.x}px"
            style:top="{box.y - at.piece.y}px"
            style:width="{box.width}px"
            style:height="{box.height}px"
            style:gap="{TrayGap}px"
            style:padding="0 {TrayPad.x - 1}px"
            data-tray
        >
            {#each face.glass.tray as piece (trayKey(piece, face.spaceId))}
                <span class="lent" data-tray-piece={trayKey(piece, face.spaceId)}>
                    {#if piece.kind === 'pawn'}
                        <PawnPiece
                            paint={paintOf(piece.playerId)}
                            character={piece.character}
                            drunk={piece.drunk}
                            {size}
                        />
                        {#if piece.vessel}
                            <VesselToken vessel={piece.vessel} size={size * TrayShare.rides} />
                        {/if}
                    {:else if piece.kind === 'monster'}
                        <MonsterToken
                            monster={piece.monster}
                            paint={piece.playerId ? paintOf(piece.playerId) : undefined}
                            size={size * TrayShare.monster}
                        />
                    {:else if piece.kind === 'vessel'}
                        <VesselToken vessel={piece.vessel} size={size * TrayShare.vessel} />
                        {@render counted(piece.count)}
                    {:else}
                        <span class="plate" style:padding="{size * 0.1}px">
                            <GoodToken good={piece.good} size={size * (TrayShare.good - 0.2)} />
                        </span>
                        {@render counted(piece.count)}
                    {/if}
                </span>
            {/each}
        </div>
    {/if}
</div>

<style>
    .picture {
        position: absolute;
        inset: 0;
        border-radius: 50%;
        box-shadow: 0 0 0 2px var(--feudum-halo);
    }

    svg {
        overflow: hidden;
        border: 5px solid var(--feudum-gilt);
        border-radius: 50%;
        background: var(--feudum-board-frame);
    }

    .rim {
        position: absolute;
        inset: 5px;
        border-radius: 50%;
        background: radial-gradient(
            closest-side,
            transparent 88%,
            color-mix(in srgb, var(--feudum-halo) 45%, transparent)
        );
    }

    .tray {
        position: absolute;
        display: flex;
        align-items: center;
        justify-content: center;
        border: 1px solid var(--feudum-gilt);
        border-radius: 999px;
        background: var(--feudum-surface-raised);
    }

    .lent {
        position: relative;
        display: flex;
        align-items: center;
    }

    .plate {
        display: flex;
        border-radius: 5px;
        background: var(--feudum-parchment);
    }

    b {
        position: absolute;
        top: -6px;
        right: -6px;
        min-width: 18px;
        border: 1px solid var(--feudum-accent);
        border-radius: 999px;
        background: var(--feudum-halo);
        color: var(--feudum-text);
        font-size: 12px;
        line-height: 16px;
        text-align: center;
    }
</style>
