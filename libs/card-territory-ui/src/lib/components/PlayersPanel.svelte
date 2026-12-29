<script lang="ts">
    import type { Snippet } from 'svelte'
    import type { Color } from '@tabletop/common'
    import { Facing, PyramidSize } from '@tabletop/card-territory'
    import { getTableSession } from '../model/tableContext.svelte.js'
    import type { TableFaction } from '../model/tableSession.svelte.js'
    import { asPyramidColor } from '../board/placement.js'
    import { poseOfFacing } from '../board/poses.js'
    import { lookBox, lookFor, type LookBox } from '../board/looks.js'
    import { LOOK_URLS } from '../board/lookUrls.js'
    import { TILTED_VIEW } from '../board/view.js'
    import type { PyramidColor } from '../board/pyramid.js'
    import { backLook, tarotBackground } from '../board/cardBacks.js'
    import { cardRules } from '../board/cardRules.js'
    import BackPicture from './BackPicture.svelte'
    import { fanCorner, fanOutline, type FanCard } from './fanOutline.js'
    import PlayerStrip from './PlayerStrip.svelte'

    // One card per colour in turn order: its score, against the target where there is one, its
    // hand, its stash and its standing. A title adds what else a colour shows beside its name
    // and along the card's foot, and, in a game without a score, what stands in the score's
    // place (`side`), if anything. Given `onopen`, they are a phone's small cards instead, each
    // calling it (PlayerStrip), with `mark` after the score.
    let {
        factions,
        handLimit,
        target,
        scoreOf,
        stashCount,
        labelOf,
        paletteOf,
        isTurn,
        isOut,
        isAlert,
        asides,
        foot,
        side,
        mark,
        onopen
    }: {
        factions: readonly TableFaction[]
        handLimit: number
        target?: number
        scoreOf?: (factionId: number) => number
        stashCount: (factionId: number, size: PyramidSize) => number
        labelOf: (factionId: number) => string
        paletteOf: (color: Color) => { fill: string; text: string } | undefined
        isTurn: (factionId: number) => boolean
        isOut?: (factionId: number) => boolean
        isAlert?: (factionId: number) => boolean
        asides?: Snippet<[number]>
        foot?: Snippet<[number]>
        side?: Snippet<[number]>
        mark?: Snippet<[number]>
        onopen?: () => void
    } = $props()

    const session = getTableSession()
    // The cards' backs: the tarot's, or white or black with the title's emblem by the minimal
    // faces.
    const backs = $derived(backLook(session.faces))
    const SIZES = [PyramidSize.Small, PyramidSize.Medium, PyramidSize.Large] as const

    // The stash's pyramids, standing, as the board draws them (its looks from the near side of
    // the table), on one baseline: each look's origin is its footprint's centre.
    // Screen pixels per pyramid unit.
    const STASH_SCALE = 0.46
    type StashPyramid = { size: PyramidSize; href: string; box: LookBox }
    function stashOf(color: PyramidColor) {
        const placed: StashPyramid[] = []
        let top = 0
        let bottom = 0
        for (const size of SIZES) {
            const look = lookFor(TILTED_VIEW, color, size, poseOfFacing(Facing.Up))
            const href = look && LOOK_URLS[look.name]
            if (!look || !href) continue
            const box = lookBox(look)
            placed.push({ size, href, box })
            top = Math.min(top, box.y)
            bottom = Math.max(bottom, box.y + box.height)
        }
        return { placed, top, height: bottom - top }
    }

    // The places of a full hand, fanned 12° apart: a card back in each place a card fills, from
    // the left, and an outline in each place left empty, so the fan and its count keep their
    // place as the hand empties.
    const FAN = $derived(
        Array.from({ length: handLimit }, (_, index) => (index - (handLimit - 1) / 2) * 12)
    )
    // A card back in the fan, standing on the fan's foot a pixel below its top, fanned from a
    // point 1.4 card heights below its top: a tarot card's 24 by 40.6, or as much shorter as the
    // title's cards are.
    const BACK: FanCard = {
        width: 24,
        height: (40.6 * cardRules.tallLong) / 240,
        top: 1,
        pivot: 1.4
    }
    // The count sits on the full fan's last card's top right corner, wherever the hand has got to.
    const COUNT = $derived.by(() => {
        const corner = fanCorner(BACK, FAN.at(-1) ?? 0)
        return { x: Math.round(corner.x - 15.8), y: Math.round(corner.y - 16.6) }
    })
    // The empty places' outline for each hand size: only the edges fanned cards would show,
    // each place lying over the one before.
    const EMPTY = $derived(
        Array.from({ length: handLimit + 1 }, (_, held) => fanOutline(BACK, FAN.slice(held)))
    )

    // How far above a stash slot's foot a pyramid's tip stands, in screen pixels: the look's box
    // reaches a little past the drawing (LOOK_PAD pyramid units).
    const LOOK_PAD = 2
    function tipHeight(box: LookBox, stashTop: number, stashHeight: number): number {
        return (stashTop + stashHeight - box.y - LOOK_PAD) * STASH_SCALE
    }
</script>

{#snippet track(score: number, target: number)}
    <div class="track" aria-hidden="true">
        <span class="fill" style:width="{(Math.min(score, target) / target) * 100}%"></span>
        {#each { length: target - 1 } as _, index (index)}
            <span
                class="tick"
                class:won={index + 1 < score}
                style:left="{((index + 1) / target) * 100}%"
            ></span>
        {/each}
    </div>
{/snippet}

{#if onopen}
    <PlayerStrip
        {factions}
        {target}
        {scoreOf}
        {stashCount}
        {labelOf}
        {paletteOf}
        {isTurn}
        {isOut}
        {isAlert}
        {mark}
        {onopen}
    />
{:else}
    <div class="players">
        {#each factions as faction (faction.id)}
            {@const palette = paletteOf(faction.color)}
            {@const stash = stashOf(asPyramidColor(faction.color))}
            {@const score = scoreOf?.(faction.id)}
            {@const bidOnShow = session.bidsOnShow.get(faction.id)}
            {@const empty = EMPTY[Math.min(faction.handCount, handLimit)]}
            <div
                class="card"
                class:turn={isTurn(faction.id) || session.awaitsBid(faction.id)}
                class:alert={isAlert?.(faction.id) ?? false}
                class:out={isOut?.(faction.id) ?? false}
                class:bare={score === undefined && !side}
                style:--faction={palette?.fill}
                style:--faction-ink={palette?.text}
            >
                {#if score !== undefined}
                    <div class="score-area">
                        <div class="score" title="Score">
                            <span class="value">{score}</span>{#if target !== undefined}<span
                                    class="of">/ {target}</span
                                >{/if}
                        </div>
                    </div>
                {:else if side}
                    <div class="score-area">{@render side(faction.id)}</div>
                {/if}
                <div class="title">
                    <div class="naming">
                        <span class="name">{labelOf(faction.id)}</span>
                        {#if session.bidding && (faction.hasBid || session.awaitsBid(faction.id))}
                            <span class="aside caps">{faction.hasBid ? 'Bid in' : 'To bid'}</span>
                        {/if}
                        {@render asides?.(faction.id)}
                    </div>
                    {#if bidOnShow}<span class="aside">{bidOnShow}</span>{/if}
                </div>
                <div class="holdings">
                    <span class="slot hand" title="Cards in hand">
                        <span
                            class="fan"
                            style:--back-width="{BACK.width}px"
                            style:--back-height="{BACK.height}px"
                            {@attach session.cardFlights.faction(faction.id)}
                        >
                            <svg
                                class="empty"
                                width={BACK.width}
                                height={BACK.top + BACK.height}
                                aria-hidden="true"
                            >
                                <path class="place" d={empty.fill}></path>
                                <path class="edge" d={empty.stroke}></path>
                            </svg>
                            {#each FAN.slice(0, faction.handCount) as turn, index (index)}
                                <span
                                    class="back"
                                    style:background={backs === 'tarot'
                                        ? tarotBackground()
                                        : undefined}
                                    style:--turn="{turn}deg"
                                    >{#if backs !== 'tarot'}<BackPicture look={backs} />{/if}</span
                                >
                            {/each}
                            <span class="chip" style:left="{COUNT.x}px" style:top="{COUNT.y}px"
                                >{faction.handCount}</span
                            >
                        </span>
                    </span>
                    {#each stash.placed as pyramid (pyramid.size)}
                        {@const count = stashCount(faction.id, pyramid.size)}
                        <span class="slot" class:gone={count === 0} title="Pyramids in the stash">
                            <span
                                class="pyramid"
                                style:translate="{(pyramid.box.x + pyramid.box.width / 2) *
                                    STASH_SCALE}px 0"
                            >
                                <svg
                                    width={pyramid.box.width * STASH_SCALE}
                                    height={stash.height * STASH_SCALE}
                                    viewBox="{pyramid.box.x} {stash.top} {pyramid.box
                                        .width} {stash.height}"
                                    aria-hidden="true"
                                >
                                    <image
                                        href={pyramid.href}
                                        x={pyramid.box.x}
                                        y={pyramid.box.y}
                                        width={pyramid.box.width}
                                        height={pyramid.box.height}
                                    ></image>
                                </svg>
                            </span>
                            <span
                                class="chip"
                                style:bottom="{tipHeight(pyramid.box, stash.top, stash.height) -
                                    9}px">{count}</span
                            >
                        </span>
                    {/each}
                </div>
                {#if (target !== undefined && score !== undefined) || foot}
                    <div class="foot">
                        {#if target !== undefined && score !== undefined}{@render track(
                                score,
                                target
                            )}{/if}
                        {@render foot?.(faction.id)}
                    </div>
                {/if}
            </div>
        {/each}
    </div>
{/if}

<style>
    .players {
        display: flex;
        flex-direction: column;
        gap: 8px;
    }

    /* A plaque washed from its colour at the left into the panel, a ribbon of the colour down
       its left edge and a thin gold rule inside its edge, as a tarot card's frame. */
    .card {
        position: relative;
        display: grid;
        grid-template-columns: 1fr max-content;
        grid-template-areas:
            'title score'
            'holdings score'
            'foot foot';
        align-items: center;
        gap: 4px 14px;
        padding: 9px 12px 10px 18px;
        border-radius: 10px;
        background:
            linear-gradient(
                100deg,
                color-mix(in srgb, var(--faction) 34%, transparent) 0,
                color-mix(in srgb, var(--faction) 10%, transparent) 45%,
                transparent 80%
            ),
            var(--ct-panel);
        box-shadow: var(--ct-panel-shadow);
        border: 1px solid var(--ct-panel-edge);
        color: var(--ct-ink);
    }

    .card::before {
        content: '';
        position: absolute;
        inset: 3px;
        border: 1px solid var(--ct-panel-rule);
        border-radius: 7px;
        pointer-events: none;
    }

    .card::after {
        content: '';
        position: absolute;
        left: 3px;
        top: 3px;
        bottom: 3px;
        width: 6px;
        border-radius: 7px 0 0 7px;
        background: var(--faction);
        box-shadow: inset -1px 0 0 rgb(214 181 104 / 0.5);
    }

    .card.turn {
        border-color: var(--ct-gold);
        box-shadow:
            0 0 0 1px var(--ct-gold),
            0 0 14px rgb(214 181 104 / 0.35),
            var(--ct-panel-shadow);
    }

    .card.turn::before {
        border-color: rgb(214 181 104 / 0.55);
    }

    .card.out {
        opacity: 0.55;
    }

    /* Without a score or anything in its place, the title and holdings take the card's width. */
    .card.bare {
        grid-template-columns: 1fr;
        grid-template-areas:
            'title'
            'holdings'
            'foot';
    }

    .score-area {
        grid-area: score;
        display: flex;
        flex-direction: column;
        align-items: flex-end;
        gap: 5px;
    }

    .score {
        display: flex;
        align-items: baseline;
        white-space: nowrap;
    }

    .score .value {
        font-size: 34px;
        font-weight: 700;
        line-height: 1;
        color: var(--ct-gold);
        text-shadow: 0 2px 6px rgb(0 0 0 / 0.45);
    }

    .score .of {
        margin-left: 4px;
        font-size: 14px;
        color: var(--ct-ink-quiet);
    }

    .title {
        grid-area: title;
        min-width: 0;
        /* The bid goes to a line of its own rather than cut the name short. */
        flex-wrap: wrap;
    }

    .title,
    .naming {
        display: flex;
        align-items: baseline;
        gap: 0 10px;
    }

    .naming {
        flex: 1 1 auto;
        min-width: 0;
        max-width: 100%;
    }

    .holdings {
        grid-area: holdings;
    }

    .name {
        flex: 1 1 auto;
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
        font-size: 16px;
        font-weight: 700;
    }

    .card :global(.aside) {
        font-size: 12px;
        color: var(--ct-ink-quiet);
        white-space: nowrap;
    }

    .card :global(.aside.caps) {
        font-size: 11px;
        letter-spacing: 0.1em;
        text-transform: uppercase;
    }

    /* The hand close to the card's left edge, in a slot just wide enough for the fan and its
       count, then the three sizes in equal slots over the rest, each centred on its slot: a
       pyramid by its footprint, not by its shadow cast off to the right. */
    .holdings {
        display: grid;
        grid-template-columns: 81px repeat(3, 1fr);
        align-items: end;
        justify-items: center;
        margin-right: 6px;
    }

    /* Each slot as tall as the row, its piece standing at the foot and centred, its count in
       the same place in every slot: up at the row's top, just right of the centre line. */
    .slot {
        position: relative;
        align-self: stretch;
        justify-self: stretch;
        display: flex;
        align-items: flex-end;
        justify-content: center;
        padding-top: 4px;
    }

    .pyramid {
        display: inline-flex;
    }

    /* The hand's slot holds the fan level with the large pyramid, centred on its height, with
       its leftmost card as far from the colour ribbon as the score's denominator is from the
       inner frame on the right. */
    .slot.hand {
        align-items: center;
        justify-content: flex-start;
        padding-left: 26px;
    }

    .slot.gone svg {
        opacity: 0.3;
    }

    /* A count on the corner of what it counts, as on the piles. */
    .chip {
        position: absolute;
        display: flex;
        align-items: center;
        justify-content: center;
        box-sizing: border-box;
        min-width: 18px;
        height: 18px;
        padding: 1px 4px 0;
        border-radius: 9px;
        background: var(--ct-panel);
        box-shadow:
            inset 0 0 0 1px var(--ct-panel-edge),
            0 1px 2px rgb(0 0 0 / 0.4);
        font-size: 11px;
        font-weight: 600;
        font-variant-numeric: tabular-nums;
        line-height: 1;
        color: var(--ct-ink);
    }

    /* By the pyramid's tip, whatever its size. */

    /* Card backs fanned from a point below them, the hand's way. The fanned cards drop at
       the sides, so the fan is lifted to centre what shows, not its middle card. */
    .fan {
        position: relative;
        isolation: isolate;
        width: var(--back-width);
        height: calc(var(--back-height) + 1px);
        translate: 0 -4px;
    }

    .fan .chip {
        z-index: 2;
    }

    /* Just right of a pyramid's tip, at the same distance whatever its size. */
    .slot .pyramid + .chip {
        left: calc(50% + 4px);
    }

    .back {
        position: absolute;
        z-index: 1;
        left: 0;
        bottom: 0;
        width: var(--back-width);
        height: var(--back-height);
        /* The card's own corners (CardBack: 6% of its width). */
        border-radius: calc(var(--back-width) * 0.06);
        background-size: cover;
        background-position: center;
        /* Falling straight down the screen however the card is turned, with a soft line all round
           to part a pale edge from the pale edge under it. */
        box-shadow:
            0 0 1px rgb(0 0 0 / 0.5),
            calc(sin(var(--turn)) * 1px) calc(cos(var(--turn)) * 1px) 2px rgb(0 0 0 / 0.5);
        rotate: var(--turn);
        transform-origin: 50% 140%;
    }

    /* The empty places: a faint outline under the cards, only its edges that fanned cards
       would show, and a faint shade over the places' joint shape. */
    .empty {
        position: absolute;
        z-index: 0;
        left: 0;
        top: 0;
        overflow: visible;
    }

    .empty .place {
        fill: rgb(0 0 0 / 0.12);
    }

    .empty .edge {
        fill: none;
        stroke: rgb(214 181 104 / 0.32);
        stroke-width: 1;
    }

    /* A pip for each point of the target, gold up to the score. */
    /* The score's bar, flush along the card's foot: a dark strip ruled in gold along its top,
       filled in gold up to the score, with a fine tick at each point of the target. */
    .track {
        position: relative;
        height: 7px;
        border-top: 1px solid rgb(214 181 104 / 0.4);
        background: rgb(0 0 0 / 0.38);
    }

    .fill {
        position: absolute;
        inset: 0 auto 0 0;
        background: linear-gradient(#f6dc96, #d6b568 55%, #a9843a);
        box-shadow: 0 0 8px rgb(240 200 110 / 0.6);
    }

    .tick {
        position: absolute;
        top: 0;
        bottom: 0;
        width: 1px;
        background: rgb(214 181 104 / 0.22);
    }

    .tick.won {
        background: rgb(90 60 20 / 0.45);
    }

    /* A colour called out, as by a challenge, is a big deal: the card burns at its edge. */
    .card.alert {
        border-color: var(--ct-challenge);
        box-shadow:
            0 0 0 1px var(--ct-challenge),
            0 0 18px rgb(255 96 48 / 0.45),
            var(--ct-panel-shadow);
    }

    .card.alert::after {
        background: linear-gradient(var(--faction) 55%, #d4471f);
    }

    .card.alert::before {
        border-color: rgb(255 140 72 / 0.55);
    }

    /* What runs the card's whole width along its foot, over its frame and colour ribbon. */
    .foot {
        grid-area: foot;
        position: relative;
        z-index: 1;
        margin: 6px -12px -10px -18px;
        overflow: hidden;
        border-radius: 0 0 9px 9px;
    }
</style>
