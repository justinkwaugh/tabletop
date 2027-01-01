<script lang="ts">
    import type { Attachment } from 'svelte/attachments'
    import type { Flight, FlightFace } from '$lib/animators/flightPlan.js'
    import ActionCardFace from '$lib/components/pieces/ActionCardFace.svelte'
    import ArcheryTarget from '$lib/components/pieces/ArcheryTarget.svelte'
    import CreamPlate from '$lib/components/pieces/CreamPlate.svelte'
    import GoodToken from '$lib/components/pieces/GoodToken.svelte'
    import MonsterToken from '$lib/components/pieces/MonsterToken.svelte'
    import PawnPiece from '$lib/components/pieces/PawnPiece.svelte'
    import RankMarker from '$lib/components/pieces/RankMarker.svelte'
    import ReeveDisc from '$lib/components/pieces/ReeveDisc.svelte'
    import SealFace from '$lib/components/pieces/SealFace.svelte'
    import SeatToken from '$lib/components/pieces/SeatToken.svelte'
    import ShillingToken from '$lib/components/pieces/ShillingToken.svelte'
    import TileFace from '$lib/components/pieces/TileFace.svelte'
    import VesselToken from '$lib/components/pieces/VesselToken.svelte'
    import WritFace from '$lib/components/pieces/WritFace.svelte'
    import { DeckWidth } from '$lib/animators/writDeck.js'
    import type { FlightAnimator } from '$lib/animators/flightAnimator.svelte.js'
    import type { LandscapeTag, PlateTag as Tag } from '$lib/animators/plateTallyAnimator.svelte.js'
    import { sealFaceShown } from '$lib/model/perspective.js'
    import type { SeatPaint } from '$lib/model/seatPaint.js'
    import { GuildSizes } from '$lib/utils/boardGeometry.js'
    import { CardBox } from '$lib/utils/cardShape.js'
    import PlateTag from './PlateTag.svelte'
    import SeatSum from './SeatSum.svelte'

    let {
        animator,
        paintOf,
        barrelTag,
        landscapeTag,
        phone = false,
        covered = false
    }: {
        animator: FlightAnimator
        paintOf: (playerId: string) => SeatPaint
        barrelTag?: Tag
        /** R-3.9.3 */
        landscapeTag?: LandscapeTag
        phone?: boolean
        covered?: boolean
    } = $props()

    const DesignSize = 48
    const RankBox = `${-GuildSizes.rank / 2} ${-GuildSizes.rank / 2} ${GuildSizes.rank} ${GuildSizes.rank}`
    const ReeveBox = `${-GuildSizes.reeve / 2} ${-GuildSizes.reeve / 2} ${GuildSizes.reeve} ${GuildSizes.reeve}`

    /** R-3.11 The popup stands in the page's top layer, so this layer joins it there, last. */
    let overThePopup = $derived(
        !covered && animator.flights.some(({ face }) => face.kind === 'good' && face.dealt)
    )
    const joinsTheTop: Attachment<HTMLElement> = (layer) => {
        layer.showPopover()
    }

    function sidesOf(flight: Flight): readonly FlightFace[] {
        return [flight.face, ...flight.legs.flatMap(({ turnTo }) => (turnTo ? [turnTo] : []))]
    }
</script>

{#snippet drawn(face: FlightFace, writ: number)}
    {#if face.kind === 'good'}
        <CreamPlate dealt={face.dealt ? DesignSize : undefined}>
            <GoodToken good={face.good} size={DesignSize} x={0} y={0} />
        </CreamPlate>
    {:else if face.kind === 'marker' && face.rank}
        <svg width={DesignSize} height={DesignSize} viewBox={RankBox} overflow="visible">
            <RankMarker
                paint={paintOf(face.playerId)}
                stars={face.rank.stars}
                down={face.rank.down}
                shadow={false}
            />
        </svg>
    {:else if face.kind === 'marker'}
        <SeatToken kind="marker" paint={paintOf(face.playerId)} size={DesignSize} />
    {:else if face.kind === 'disc' && face.reeve}
        <svg width={DesignSize} height={DesignSize} viewBox={ReeveBox} overflow="visible">
            <ReeveDisc paint={paintOf(face.playerId)} shadow={false} />
        </svg>
    {:else if face.kind === 'disc'}
        <SeatToken kind="disc" paint={paintOf(face.playerId)} size={DesignSize} />
    {:else if face.kind === 'pawn'}
        <PawnPiece paint={paintOf(face.playerId)} character={face.character} size={DesignSize} />
    {:else if face.kind === 'monster'}
        <MonsterToken monster={face.monster} paint={paintOf(face.playerId)} size={DesignSize} />
    {:else if face.kind === 'shilling'}
        <ShillingToken value={1} size={DesignSize} />
    {:else if face.kind === 'vessel'}
        <VesselToken vessel={face.vessel} size={DesignSize} />
    {:else if face.kind === 'target'}
        <ArcheryTarget size={DesignSize} />
    {:else if face.kind === 'tile'}
        <TileFace
            faceShown={face.faceShown}
            epoch={face.epoch}
            region={face.region}
            landscape={face.landscape}
            size={DesignSize}
        />
    {:else if face.kind === 'writ'}
        {#if face.faceShown}
            <WritFace faceShown={true} writId={face.writId} width={writ} />
        {:else}
            <WritFace faceShown={false} width={writ} />
        {/if}
    {:else if face.kind === 'seal'}
        <SealFace faceShown={sealFaceShown(false)} size={DesignSize} />
    {:else if face.kind === 'card'}
        <span class="card-copy">
            <ActionCardFace
                faceShown
                kind={face.card}
                paint={paintOf(face.playerId)}
                width={(DesignSize * CardBox.width) / CardBox.height}
            />
        </span>
    {:else if face.kind === 'sum'}
        <SeatSum paint={paintOf(face.playerId)} vp={face.vp} {phone} />
    {:else if face.kind === 'score'}
        {@const gained = `${face.change > 0 ? '+' : ''}${face.change}`}
        <span class="score-copy">
            <SeatToken
                kind="disc"
                paint={paintOf(face.playerId)}
                size={DesignSize}
                label="{paintOf(face.playerId).owner} score {gained} vp"
            />
            <span class="score-chip" class:lost={face.change < 0}>{gained}</span>
        </span>
    {:else}
        <SealFace faceShown={sealFaceShown(true)} beadValue={face.value} size={DesignSize} />
    {/if}
{/snippet}

<div
    class="flight-layer"
    popover={overThePopup ? 'manual' : undefined}
    data-flight-layer
    aria-hidden="true"
    {@attach animator.attach}
    {@attach overThePopup && joinsTheTop}
>
    {#each animator.flights as flight (flight.id)}
        <div
            class="flight-copy"
            data-flight={flight.id}
            data-flight-row={flight.row}
            {@attach animator.copy(flight.id)}
        >
            {#if flight.flash}
                <span
                    class="flash-ring"
                    class:gold={flight.flash.tone === 'gold'}
                    data-flight-flash={flight.flash.tone ?? 'rose'}
                    {@attach animator.flashRing(flight.id)}
                ></span>
            {/if}
            {#each sidesOf(flight) as face, side (side)}
                <div
                    class="flight-side"
                    data-flight-side={side === 0 ? 'first' : 'then'}
                    data-flight-index={side}
                    data-flight-face={face.kind}
                    hidden={side !== 0}
                >
                    {@render drawn(face, animator.drawnSize(flight.face))}
                </div>
            {/each}
        </div>
    {/each}
    {#if animator.deckStands}
        <div class="deck" data-writ-deck {@attach animator.atTheDeck}>
            {#each [0, 1, 2] as back (back)}
                <span class="deck-back" style:translate="{back * 2}px {-back * 2}px">
                    <WritFace faceShown={false} width={phone ? DeckWidth.phone : DeckWidth.desk} />
                </span>
            {/each}
        </div>
    {/if}
    {#if barrelTag && animator.barrelled}
        {#key barrelTag.id}
            <div
                class="barrel-tag"
                data-barrel-tag
                {@attach animator.overTheBarrel(animator.barrelled)}
            >
                <PlateTag tag={barrelTag} small={phone} />
            </div>
        {/key}
    {/if}
    {#if landscapeTag}
        {#key landscapeTag.tag.id}
            <div
                class="landscape-tag"
                data-landscape-tag={landscapeTag.spaceId}
                {@attach animator.atTheLandscape(landscapeTag.spaceId)}
            >
                <PlateTag tag={landscapeTag.tag} />
            </div>
        {/key}
    {/if}
</div>

<style>
    .deck,
    .barrel-tag,
    .landscape-tag {
        position: absolute;
        top: 0;
        left: 0;
        width: 0;
        height: 0;
    }

    .deck-back {
        position: absolute;
        transform: translate(-50%, -50%);
        line-height: 0;
    }

    .barrel-tag > :global([data-plate-tag]) {
        top: auto;
        bottom: 8px;
    }

    .landscape-tag > :global([data-plate-tag]) {
        top: auto;
        bottom: 0;
        transform: translate(-50%, 50%);
    }

    .card-copy {
        display: flex;
        justify-content: center;
        width: 100%;
        height: 100%;
    }

    .flight-layer {
        position: fixed;
        inset: 0;
        z-index: 70;
        overflow: hidden;
        pointer-events: none;
    }

    /* What a browser gives a popover of its own is taken off. */
    .flight-layer[popover] {
        width: auto;
        height: auto;
        margin: 0;
        padding: 0;
        border: 0;
        background: none;
        color: inherit;
    }

    .flight-copy {
        position: absolute;
        left: 0;
        top: 0;
        width: 0;
        height: 0;
        visibility: hidden;
        transform-origin: 0 0;
        will-change: transform;
    }

    /* R-3.6 */
    .flash-ring {
        position: absolute;
        left: 0;
        top: 0;
        width: 60px;
        height: 60px;
        transform: translate(-50%, -50%);
        border: 4px solid var(--feudum-danger);
        border-radius: 50%;
        opacity: 0;
    }

    .flash-ring.gold {
        border-color: var(--feudum-accent);
    }

    .flight-side {
        position: absolute;
        transform: translate(-50%, -50%);
        width: max-content;
        line-height: 0;
    }

    .flight-side[hidden] {
        display: none;
    }

    /* R-6 */
    .score-copy {
        position: relative;
        display: inline-block;
    }

    .score-chip {
        position: absolute;
        top: -10px;
        right: -18px;
        padding: 2px 5px;
        border: 1px solid var(--feudum-frame);
        border-radius: 999px;
        background: var(--feudum-halo);
        color: var(--feudum-text);
        font: 600 16px/1 var(--feudum-font-text);
    }

    .score-chip.lost {
        border-color: var(--feudum-danger);
        color: var(--feudum-danger);
    }
</style>
