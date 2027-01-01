<script module lang="ts">
    import type { Snippet } from 'svelte'
    import { cardOf, tileById, type GuildId } from '@tabletop/feudum'
    import ActionCardFace from '$lib/components/pieces/ActionCardFace.svelte'
    import ArcheryTarget from '$lib/components/pieces/ArcheryTarget.svelte'
    import CrossedSwords from '$lib/components/pieces/CrossedSwords.svelte'
    import GoodToken from '$lib/components/pieces/GoodToken.svelte'
    import GuildIcon from '$lib/components/pieces/GuildIcon.svelte'
    import LocationDisc from '$lib/components/pieces/LocationDisc.svelte'
    import MonsterToken from '$lib/components/pieces/MonsterToken.svelte'
    import PawnPiece from '$lib/components/pieces/PawnPiece.svelte'
    import SealFace from '$lib/components/pieces/SealFace.svelte'
    import SeatToken from '$lib/components/pieces/SeatToken.svelte'
    import ShillingToken from '$lib/components/pieces/ShillingToken.svelte'
    import TileFace from '$lib/components/pieces/TileFace.svelte'
    import VesselToken from '$lib/components/pieces/VesselToken.svelte'
    import WritFace from '$lib/components/pieces/WritFace.svelte'
    import type { OutcomePart, Part, PartOf, Tally } from '$lib/model/rowParts.js'
    import { getGameSession, type ComponentSession } from '$lib/model/sessionContext.svelte.js'
    import { CrownPath, StarPath } from '$lib/utils/pieceShapes.js'
    import { BarrelPath, SackPath } from '$lib/utils/trackShape.js'
    import GuildMark from './GuildMark.svelte'
    import OutcomePicture from './OutcomePicture.svelte'
    import SeatDot from './SeatDot.svelte'
    import SpaceBit from './SpaceBit.svelte'

    const ForfeitWidth = 44
    const Signs = { gained: '+', spent: '−' } as const

    type Drawing<Of> = Snippet<[part: Of, size: number, session: ComponentSession, named: boolean]>

    type Drawings = { readonly [Kind in keyof PartOf]: Drawing<PartOf[Kind]> }

    let drawings: Drawings | undefined

    /**
     * A chain of {:else if} would make each of a long log's parts hold a block for every kind
     * before its own.
     */
    function drawingOf<Kind extends keyof PartOf>(kind: Kind): Drawing<PartOf[Kind]> {
        drawings ??= {
            card: cardPiece,
            hand: handPiece,
            forfeit: forfeitPiece,
            seat: seatPiece,
            pawn: pawnPiece,
            monster: monsterPiece,
            space: spacePiece,
            location: locationPiece,
            good: goodPiece,
            shillings: shillingsPiece,
            marker: markerPiece,
            disc: discPiece,
            track: trackPiece,
            vp: vpPiece,
            guild: guildPiece,
            rank: rankPiece,
            seal: sealPiece,
            bead: beadPiece,
            writ: writPiece,
            'under-deck': underDeckPiece,
            tile: tilePiece,
            'no-tile': noTilePiece,
            landscape: landscapePiece,
            vessel: vesselPiece,
            target: targetPiece,
            way: wayPiece,
            barrel: barrelPiece,
            haversack: haversackPiece,
            arrow: arrowPiece,
            none: nonePiece,
            score: outcomePiece,
            'row-marker': outcomePiece,
            bars: outcomePiece,
            'krud-barrel': outcomePiece,
            ask: outcomePiece,
            swords: outcomePiece,
            tally: outcomePiece,
            die: outcomePiece,
            sun: outcomePiece,
            crown: outcomePiece,
            laurel: outcomePiece,
            seats: outcomePiece
        }
        return drawings[kind]
    }

    function told({ count, change }: Tally): string {
        if (change) {
            return `${Signs[change]}${count}`
        }
        return count > 1 ? `${count}` : ''
    }
</script>

<script lang="ts">
    let {
        part,
        size,
        named = true
    }: {
        part: Part
        size: number
        named?: boolean
    } = $props()

    const gameSession = getGameSession()

    let count = $derived('tally' in part && part.tally ? told(part.tally) : '')
    let lost = $derived('lost' in part && part.lost === true)
    let drawing = $derived(lost || count ? marked : drawingOf(part.kind))
</script>

{#snippet arrow(width: number)}
    <svg {width} height={width * 0.84} viewBox="0 0 20 14" aria-hidden="true">
        <path class="line" d="M1 7 H16 M11 2 L17 7 L11 12"></path>
    </svg>
{/snippet}

{#snippet crest(guild: GuildId, size: number)}
    <span class="crest"><GuildIcon {guild} size={size * 0.75} ink="var(--feudum-ink)" /></span>
{/snippet}

{#snippet star(width: number)}
    <svg {width} height={width} viewBox="0 0 24 24" aria-hidden="true">
        <path d={StarPath} fill="var(--feudum-accent-light)"></path>
    </svg>
{/snippet}

{#snippet cross()}
    <svg class="cross" viewBox="0 0 16 16" aria-hidden="true">
        <path d="M3 3 L13 13 M13 3 L3 13" stroke="var(--feudum-text)" stroke-width="4.6"></path>
        <path d="M3 3 L13 13 M13 3 L3 13" stroke="var(--feudum-crossed)" stroke-width="2.6"></path>
    </svg>
{/snippet}

{#snippet playedCard(card: PartOf['card'], size: number, session: ComponentSession)}
    <span class="card-top" class:holds={card.over === 'deja-vu' || card.secondCard}
        ><ActionCardFace
            faceShown
            kind={card.card}
            paint={session.paintOf(card.playerId)}
            width={size}
        />
        {#if card.over === 'deja-vu' || card.secondCard}
            {#if card.over === 'deja-vu'}
                <span class="corner"><GoodToken good="saltpeter" size={size * 0.6} /></span>
            {/if}
            {#if card.secondCard}
                <span class="corner upper"><GoodToken good="sulfur" size={size * 0.6} /></span>
            {/if}
        {/if}
    </span>
{/snippet}

{#snippet cardPiece(part: PartOf['card'], size: number, session: ComponentSession)}
    {#if part.over}
        <span class="card-stack over">
            <span class="card-under"
                ><ActionCardFace
                    faceShown
                    kind="repeat"
                    paint={session.paintOf(part.playerId)}
                    width={size}
                /></span
            >
            {@render playedCard(part, size, session)}
        </span>
    {:else}
        {@render playedCard(part, size, session)}
    {/if}
{/snippet}

{#snippet handPiece(part: PartOf['hand'], size: number, session: ComponentSession)}
    <span class="card-top"
        ><ActionCardFace
            faceShown={false}
            paint={session.paintOf(part.playerId)}
            width={size * 0.8}
        /></span
    >
{/snippet}

{#snippet forfeitPiece(
    part: PartOf['forfeit'],
    size: number,
    session: ComponentSession,
    named: boolean
)}
    <span class="card-top holds"
        ><ActionCardFace
            faceShown
            kind={part.card}
            paint={session.paintOf(part.playerId)}
            width={named ? ForfeitWidth : size}
        />{@render cross()}</span
    >
    {#if named}<span class="card-name">{cardOf(part.card).printedName}</span>{/if}
{/snippet}

{#snippet seatPiece(part: PartOf['seat'], size: number)}
    <SeatDot playerId={part.playerId} size={size * 0.75} />
{/snippet}

{#snippet pawnPiece(part: PartOf['pawn'], size: number, session: ComponentSession)}
    <PawnPiece
        paint={session.paintOf(part.playerId)}
        character={part.character}
        drunk={part.drunk}
        size={size * 1.15}
    />
{/snippet}

{#snippet monsterPiece(part: PartOf['monster'], size: number, session: ComponentSession)}
    <MonsterToken
        monster={part.monster}
        paint={session.paintOf(part.playerId)}
        size={size * 1.35}
    />
{/snippet}

{#snippet spacePiece(part: PartOf['space'], size: number)}
    <SpaceBit spaceId={part.spaceId} {size} />
{/snippet}

{#snippet locationPiece(part: PartOf['location'], size: number)}
    <LocationDisc kind={part.location} guild={part.guild} size={size * 1.15} />
{/snippet}

{#snippet goodPiece(part: PartOf['good'], size: number)}
    <GoodToken good={part.good} size={size * 0.85} />
{/snippet}

{#snippet shillingsPiece(part: PartOf['shillings'], size: number)}
    <ShillingToken value={1} size={size * 0.9} />
{/snippet}

{#snippet markerPiece(part: PartOf['marker'], size: number, session: ComponentSession)}
    <SeatToken kind="marker" paint={session.paintOf(part.playerId)} size={size * 0.85} />
    {#if part.ruler}
        <svg width={size * 0.5} height={size * 0.5} viewBox="0 0 24 24" aria-hidden="true">
            <path d={CrownPath} fill="var(--feudum-accent-light)"></path>
        </svg>
    {/if}
{/snippet}

{#snippet discPiece(part: PartOf['disc'], size: number, session: ComponentSession)}
    <SeatToken
        kind={part.disc === 'reeve' ? 'reeve' : 'disc'}
        paint={session.paintOf(part.playerId)}
        size={size * 0.9}
    />
{/snippet}

{#snippet trackPiece(part: PartOf['track'], size: number)}
    {#if part.track === 'voyage'}
        <VesselToken vessel="ship" {size} />
    {:else}
        <svg
            width={size * 0.85}
            height={size * 0.85}
            viewBox="0 0 24 24"
            overflow="visible"
            aria-hidden="true"
        >
            <CrossedSwords size={24} />
        </svg>
    {/if}
    {#if part.space !== undefined}<b class="count">{part.space}</b>{/if}
{/snippet}

{#snippet vpPiece(part: PartOf['vp'], size: number)}
    {@const said = part.vp < 0 ? `−${-part.vp}` : `${part.vp}`}
    {@const digits = said.length}
    <svg
        width={size * (digits > 1 ? 1.32 : 1)}
        height={size * (digits > 1 ? 1.32 : 1)}
        viewBox="-12 -12 24 24"
        aria-hidden="true"
    >
        <path
            d={StarPath}
            transform="scale(1.15) translate(-12 -11.8)"
            fill="var(--feudum-accent-light)"
            stroke="var(--feudum-ink)"
        ></path>
        <text
            y={digits > 1 ? 3.8 : 4.6}
            text-anchor="middle"
            font-size={digits > 2 ? 7 : digits > 1 ? 8.6 : 10.5}
            font-weight="900"
            style:font-family="var(--feudum-font-number)"
            fill={part.vp < 0 ? 'var(--feudum-crossed)' : 'var(--feudum-ink)'}>{said}</text
        >
    </svg>
{/snippet}

{#snippet guildPiece(part: PartOf['guild'], size: number)}
    {@render crest(part.guild, size)}
    {#if part.fn}<GuildMark fn={part.fn} size={size * 0.8} />{/if}
    {#if part.number !== undefined}<b class="count">{part.number}</b>{/if}
{/snippet}

{#snippet rankPiece(part: PartOf['rank'], size: number, session: ComponentSession)}
    <SeatToken kind="marker" paint={session.paintOf(part.playerId)} size={size * 0.8} />
    <svg width={size * 0.5} height={size * 0.8} viewBox="0 0 14 24" aria-hidden="true">
        <path
            class="line heavy"
            d={part.fell ? 'M7 3 V20 M1.5 14 L7 21 L12.5 14' : 'M7 21 V4 M1.5 10 L7 3 L12.5 10'}
            style:stroke={part.fell ? 'var(--feudum-crossed)' : 'var(--feudum-risen)'}
        ></path>
    </svg>
    {@render crest(part.guild, size)}
    {#each { length: part.stars }, at (at)}{@render star(size * 0.36)}{/each}
    {#if part.reeveReturned}
        <SeatToken kind="reeve" paint={session.paintOf(part.playerId)} size={size * 0.7} />
    {/if}
{/snippet}

{#snippet sealPiece(part: PartOf['seal'], size: number)}
    <SealFace faceShown={false} size={size * 0.85} />
{/snippet}

{#snippet beadPiece(part: PartOf['bead'], size: number)}
    {#if part.value !== undefined}
        <SealFace faceShown beadValue={part.value} size={size * 0.85} />
    {:else}
        <svg width={size * 0.85} height={size * 0.85} viewBox="0 0 24 24" aria-hidden="true">
            <circle cx="12" cy="12" r="11" fill="var(--feudum-bead)" stroke="var(--feudum-ink)"
            ></circle>
        </svg>
    {/if}
{/snippet}

{#snippet writPiece(part: PartOf['writ'], size: number)}
    <span class="card-top"
        ><WritFace
            faceShown={part.writId !== undefined}
            writId={part.writId}
            width={size * 0.9}
        /></span
    >
{/snippet}

{#snippet underDeckPiece(part: PartOf['under-deck'], size: number)}
    <span class="card-top"><WritFace faceShown={false} width={size * 0.75} /></span>
    <svg
        class="under-mark"
        width={size * 0.6}
        height={size * 0.7}
        viewBox="0 0 12 14"
        aria-hidden="true"
    >
        <path class="line thin" d="M6 1.5 V10 M2.5 6.5 L6 10 L9.5 6.5 M2 12.5 H10"></path>
    </svg>
    {#each part.writIds as writId (writId)}
        <span class="card-top"><WritFace faceShown {writId} width={size * 0.75} /></span>
    {:else}
        {#if part.count > 1}<b class="count">{part.count}</b>{/if}
    {/each}
{/snippet}

{#snippet tilePiece(part: PartOf['tile'], size: number)}
    {@const tile = tileById(part.tileId)}
    <TileFace
        faceShown={part.landscape !== undefined}
        epoch={tile.epoch}
        region={tile.region}
        landscape={part.landscape}
        {size}
    />
    <span class="land-dot" style:background="var(--feudum-terrain-{tile.region})"></span>
{/snippet}

{#snippet noTilePiece(part: PartOf['no-tile'])}
    <span class="blank-tile" style:background="var(--feudum-terrain-{part.region})"></span>
{/snippet}

{#snippet landscapePiece(part: PartOf['landscape'], size: number)}
    <TileFace faceShown epoch={1} landscape={part.landscape} {size} />
{/snippet}

{#snippet vesselPiece(part: PartOf['vessel'], size: number)}
    <VesselToken vessel={part.vessel} size={size * 1.15} />
{/snippet}

{#snippet targetPiece(part: PartOf['target'], size: number)}
    <ArcheryTarget size={size * 0.85} />
{/snippet}

{#snippet wayPiece(part: PartOf['way'], size: number)}
    <span class="way">
        {#if part.way === 'ferry'}
            <svg width={size * 0.8} height={size * 0.55} viewBox="2 4 44 26" aria-hidden="true">
                <path
                    d="M4 18 L44 18 L36 28 L12 28 Z M22 6 L26 6 L26 18 L22 18 Z"
                    fill="var(--feudum-parchment)"
                ></path>
            </svg>
        {:else if part.way !== 'road'}
            <VesselToken vessel={part.way} size={size * 0.85} />
        {/if}
        {@render arrow(size * 0.6)}
    </span>
{/snippet}

{#snippet barrelPiece(part: PartOf['barrel'], size: number, session: ComponentSession)}
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true">
        <path
            d={BarrelPath}
            fill={session.paintOf(part.playerId).fill}
            stroke="var(--feudum-ink)"
            stroke-width="1.4"
        ></path>
    </svg>
    {#if part.held !== undefined}<b class="count">{part.held}</b>{/if}
{/snippet}

{#snippet haversackPiece(part: PartOf['haversack'], size: number)}
    <svg width={size * 0.95} height={size * 0.95} viewBox="0 0 24 24" aria-hidden="true">
        <path d={SackPath} fill="var(--feudum-wood-piece)" stroke="var(--feudum-ink)"></path>
    </svg>
{/snippet}

{#snippet arrowPiece(part: PartOf['arrow'], size: number)}
    {@render arrow(size * 0.5)}
{/snippet}

{#snippet nonePiece(part: PartOf['none'], size: number)}
    <svg width={size * 0.7} height={size * 0.7} viewBox="0 0 16 16" aria-hidden="true">
        <path class="line faint" d="M14 8 A6 6 0 1 1 2 8 A6 6 0 1 1 14 8 M3.8 12.2 L12.2 3.8"
        ></path>
    </svg>
{/snippet}

{#snippet outcomePiece(part: OutcomePart, size: number)}
    <OutcomePicture {part} {size} />
{/snippet}

{#snippet marked(part: Part, size: number, session: ComponentSession, named: boolean)}
    {#if lost}
        <span class="crossed">
            <span class="part piece"
                >{@render drawingOf(part.kind)(part, size, session, named)}</span
            >
            {@render cross()}
        </span>
    {:else}
        {@render drawingOf(part.kind)(part, size, session, named)}
    {/if}
    {#if count}<b class="count">{count}</b>{/if}
{/snippet}

<span
    class="part {part.kind}"
    class:ends-pair={part.kind === 'good' && part.endsPair}
    class:leads={'total' in part || part.kind === 'laurel'}
    style:--s="{size}px"
    data-part={part.kind}
>
    {@render drawing(part, size, gameSession, named)}
</span>

<style>
    .part {
        display: inline-flex;
        flex-shrink: 0;
        align-items: center;
        gap: 2px;
        color: var(--feudum-text);
        line-height: 0;
    }

    .ends-pair {
        margin-right: 10px;
    }

    .leads {
        margin-right: 6px;
    }

    .count {
        font: 800 calc(var(--s) * 0.54) / 1 var(--feudum-font-number);
    }

    .card-stack {
        position: relative;
        display: inline-block;
    }

    /* Only what holds a placed piece is positioned: each one that is costs the browser a layer. */
    .crossed,
    .card-top.holds,
    .card-stack.over .card-top {
        position: relative;
    }

    .card-top,
    .card-under {
        display: block;
        border-radius: 2px;
        box-shadow: 0 1px 3px color-mix(in srgb, var(--feudum-halo) 60%, transparent);
    }

    .card-stack.over {
        margin: 5px 0 0 6px;
    }

    .card-under {
        position: absolute;
        top: -5px;
        left: -6px;
    }

    .corner {
        position: absolute;
        right: 1px;
        bottom: 1px;
    }

    .corner.upper {
        top: 1px;
        bottom: auto;
    }

    .crossed > .piece {
        opacity: 0.55;
    }

    .cross {
        position: absolute;
        top: 50%;
        left: 50%;
        width: calc(var(--s) * 0.72);
        height: calc(var(--s) * 0.72);
        fill: none;
        stroke-linecap: round;
        transform: translate(-50%, -50%);
    }

    .forfeit .cross {
        top: auto;
        bottom: -5px;
        left: 33px;
        width: 20px;
        height: 20px;
        transform: none;
    }

    .card-name {
        margin-left: 12px;
        font-size: 15px;
        font-weight: 600;
        line-height: 1.2;
    }

    .crest {
        display: grid;
        width: calc(var(--s) * 0.98);
        height: calc(var(--s) * 0.98);
        border: 1.5px solid var(--feudum-gilt);
        border-radius: 5px;
        background: var(--feudum-parchment);
        place-items: center;
    }

    .under-mark {
        margin-left: 4px;
    }

    .land-dot {
        width: calc(var(--s) * 0.36);
        height: calc(var(--s) * 0.36);
        margin-left: calc(var(--s) * -0.35);
        align-self: flex-end;
        border: 1px solid var(--feudum-text);
        border-radius: 50%;
    }

    .blank-tile {
        width: var(--s);
        height: var(--s);
        border: 1px solid var(--feudum-parchment);
        border-radius: 3px;
    }

    .way {
        display: inline-flex;
        flex-direction: column;
        align-items: center;
    }

    .line {
        fill: none;
        stroke: currentColor;
        stroke-width: 2.6;
        stroke-linecap: round;
        stroke-linejoin: round;
    }

    .line.heavy {
        stroke-width: 3;
    }

    .line.thin,
    .line.faint {
        stroke-width: 1.8;
    }

    .line.faint {
        opacity: 0.65;
    }
</style>
