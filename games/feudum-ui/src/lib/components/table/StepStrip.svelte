<script lang="ts">
    import type { RectangleDimensions } from '@tabletop/common'
    import { isBeginDawn } from '@tabletop/feudum'
    import { tick, untrack } from 'svelte'
    import type { Attachment } from 'svelte/attachments'
    import PartPicture from '$lib/components/history/PartPicture.svelte'
    import RowParts from '$lib/components/history/RowParts.svelte'
    import LogPlayerName from '$lib/components/LogPlayerName.svelte'
    import TokenText from '$lib/components/pieces/TokenText.svelte'
    import { cardFace } from '$lib/model/actionPanel.js'
    import type { PhoneHold } from '$lib/model/phoneLayout.svelte.js'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import { fitStep, rowWays, type StepFit, type StripReading } from '$lib/model/stepFit.js'
    import type { StepPicture, StepShown } from '$lib/model/stepShown.js'
    import Enlargeable from './Enlargeable.svelte'

    let {
        step,
        picture,
        hold,
        among,
        room,
        beside,
        bare = false
    }: {
        step: StepShown
        picture: StepPicture
        hold?: PhoneHold
        among: string
        room: number
        beside?: { readonly rise: number; readonly corner: number }
        bare?: boolean
    } = $props()

    const gameSession = getGameSession()

    const Pieces = {
        desk: 32,
        phone: 26,
        dawnSideways: 22,
        forfeited: 44,
        least: { desk: 13, upright: 13, sideways: 11 }
    } as const
    const LeastUnbroken = 20
    const ColumnGap = 22

    /** Whoever the list tells, so a shared screen's seat stays the one held. */
    let viewerId = $derived(gameSession.historyLog.viewerId)
    let words = $derived(gameSession.stepWords(step))
    let name = $derived(gameSession.stepName(step))
    let widest = $derived.by((): number => {
        if (hold === 'sideways' && step.told.actions.some(isBeginDawn)) {
            return Pieces.dawnSideways
        }
        return hold ? Pieces.phone : Pieces.desk
    })
    interface Stand extends StepFit {
        readonly beside?: number
        readonly breaks?: boolean
        readonly reading?: boolean
    }
    let fitted = $state.raw<Stand & { readonly id: string }>()
    let stands = $derived.by((): Stand => {
        const [down] = rowWays(picture.rows.length, hold)
        return fitted?.id === step.told.id ? fitted : { size: widest, down }
    })
    let size = $derived(Math.min(stands.size, widest))
    let risen = $derived(stands.beside)
    let cardSize = $derived(
        picture.card?.kind === 'forfeit' ? (Pieces.forfeited * size) / widest : size
    )

    let cut = $state(false)
    let openedAt = $state<string>()
    let open = $derived(bare || (openedAt === step.told.id && !stands.reading))

    const fit: Attachment<HTMLElement> = (strip) => {
        const [{ id }, largest, height, free] = [step.told, widest, room, beside]
        const [ways, least] = [rowWays(picture.rows.length, hold), Pieces.least[hold ?? 'desk']]
        const [down] = ways
        void among
        let gone = false
        const stand = async (as: Stand) => {
            fitted = { id, ...as }
            await tick()
            return !gone
        }
        const draw = async () => {
            if (!(await stand({ size: largest, down, reading: true }))) {
                return
            }
            const width = strip.parentElement ? contentWidth(strip.parentElement) : 0
            const edges = strip.getBoundingClientRect().width - contentWidth(strip)
            const gaps = rowGaps(strip)
            const inPlace = { width: width - edges, height }
            const large = readStrip(strip, largest)
            const whole = fitStep({ large, small: large, room: inPlace, ways, gaps })
            if (whole) {
                await stand(whole)
                return
            }
            if (!(await stand({ size: least, down, reading: true }))) {
                return
            }
            const small = readStrip(strip, least)
            let best: Stand | undefined = fitStep({ large, small, room: inPlace, ways, gaps })
            if (free) {
                const across = width - free.corner
                if (!(await stand({ size: least, down, beside: across, reading: true }))) {
                    return
                }
                const risen = fitStep({
                    large: { ...large, rest: readStrip(strip, least).rest },
                    small,
                    room: { width: across - edges, height: height + free.rise },
                    ways,
                    gaps
                })
                if (risen && risen.size > (best?.size ?? 0)) {
                    best = { ...risen, beside: across }
                }
            }
            const onOneLine = fitStep({
                large,
                small,
                room: { ...inPlace, height: Infinity },
                ways,
                gaps
            })
            const tooWide = (onOneLine?.size ?? 0) < LeastUnbroken
            if (tooWide && (hold !== 'sideways' || !best)) {
                for (let size = LeastUnbroken; size > (best?.size ?? least - 1); size -= 1) {
                    for (const broken of ways) {
                        const as = { size, down: broken, breaks: true }
                        if (!(await stand({ ...as, reading: true }))) {
                            return
                        }
                        if (
                            strip.offsetHeight <= height &&
                            strip.scrollWidth <= strip.clientWidth
                        ) {
                            await stand(as)
                            return
                        }
                    }
                }
            }
            await stand(best ?? { size: least, down, breaks: true })
        }
        untrack(() => void draw())
        return () => {
            gone = true
        }
    }

    const px = (length: string) => Number.parseFloat(length) || 0

    function contentWidth(node: HTMLElement): number {
        const { paddingLeft, paddingRight } = getComputedStyle(node)
        return node.clientWidth - px(paddingLeft) - px(paddingRight)
    }

    function rowGaps(strip: HTMLElement): RectangleDimensions {
        const rows = strip.querySelector('[data-step-rows]')
        return { width: ColumnGap, height: rows ? px(getComputedStyle(rows).rowGap) : 0 }
    }

    function extentOf(children: Iterable<Element>): RectangleDimensions {
        const boxes = [...children].map((child) => child.getBoundingClientRect())
        return boxes.length > 0
            ? {
                  width:
                      Math.max(...boxes.map(({ right }) => right)) -
                      Math.min(...boxes.map(({ left }) => left)),
                  height: Math.max(...boxes.map(({ height }) => height))
              }
            : { width: 0, height: 0 }
    }

    function readStrip(strip: HTMLElement, size: number): StripReading {
        const pieces = strip.querySelector('[data-step-pieces]')
        const all = [...(pieces?.children ?? [])]
        const rows = all.find((child) => child.hasAttribute('data-step-rows'))
        const lead = extentOf(all.filter((child) => child !== rows))
        const gap = pieces && rows && lead.width > 0 ? px(getComputedStyle(pieces).columnGap) : 0
        return {
            size,
            rows: [...(rows?.children ?? [])].map((line) => extentOf(line.children)),
            lead: { ...lead, width: lead.width + gap },
            rest:
                strip.getBoundingClientRect().height - (pieces?.getBoundingClientRect().height ?? 0)
        }
    }

    const seeCut: Attachment<HTMLElement> = (line) => {
        void words
        const read = () => {
            if (!line.hasAttribute('data-whole')) {
                cut =
                    line.scrollWidth > line.clientWidth + 1 ||
                    line.scrollHeight > line.clientHeight + 1
            }
        }
        const observer = new ResizeObserver(read)
        observer.observe(line)
        untrack(read)
        return () => observer.disconnect()
    }
</script>

<div
    class="step"
    class:phone={hold !== undefined}
    class:upright={hold === 'upright'}
    class:sideways={hold === 'sideways'}
    class:open
    class:bare
    class:whole={!stands.breaks}
    class:risen={risen !== undefined}
    style:max-width={risen === undefined ? undefined : `${risen}px`}
    data-history-description
    data-step-kind={step.playerId ? 'seat' : 'table'}
    {@attach fit}
>
    {#if !bare && (cut || open)}
        <button
            type="button"
            class="opens"
            aria-label="The whole sentence"
            aria-expanded={open}
            data-step-opens
            onclick={() => (openedAt = open ? undefined : step.told.id)}
        ></button>
    {/if}
    <div class="pieces" data-step-pieces>
        {#if step.playerId}
            <span class="name" data-step-seat={step.playerId}>
                <LogPlayerName playerId={step.playerId} {viewerId} />
            </span>
        {/if}
        {#if picture.card}
            {@const { card, playerId } = picture.card}
            {@const paint = gameSession.paintOf(playerId)}
            <div
                class="card"
                class:forfeited={picture.card.kind === 'forfeit'}
                data-step-card={card}
            >
                <Enlargeable
                    tag="div"
                    label={cardFace(card).label}
                    face={() => ({ kind: 'card', faceShown: true, card, paint })}
                >
                    <PartPicture part={picture.card} size={cardSize} named={false} />
                </Enlargeable>
            </div>
        {/if}
        {#if picture.rows.length > 0}
            <div
                class="rows"
                class:columns={stands.down < picture.rows.length}
                style:--down={stands.down}
                style:--column-gap="{ColumnGap}px"
                data-step-rows
                role="img"
                aria-label={name || words}
            >
                {#each picture.rows as { id, seat, parts } (id)}
                    <div class="line">
                        {#if seat}<PartPicture
                                part={{ kind: 'seat', playerId: seat }}
                                {size}
                            />{/if}
                        <RowParts row={parts} {size} />
                    </div>
                {/each}
            </div>
        {/if}
    </div>
    <div
        class="words"
        aria-hidden={picture.rows.length > 0 && !open ? 'true' : undefined}
        data-action-line={name || words}
        data-step-words
        data-whole={open ? '' : undefined}
        {@attach seeCut}
    >
        <TokenText text={words} />
    </div>
</div>

<style>
    .step {
        position: relative;
        display: flex;
        max-width: 100%;
        min-width: 0;
        flex-direction: column;
        align-items: center;
        gap: 5px;
        padding: 6px 14px;
        border: 1px solid var(--feudum-gilt);
        border-radius: 12px;
        background-color: var(--feudum-surface-raised);
        box-shadow: 0 6px 18px rgb(0 0 0 / 55%);
    }

    .phone {
        padding: 5px 8px;
    }

    .bare {
        padding: 0;
        border: 0;
        background: none;
        box-shadow: none;
    }

    .sideways {
        gap: 2px;
        padding-block: 3px;
    }

    .sideways .rows {
        gap: 2px;
    }

    .sideways .words {
        line-height: 1.2;
    }

    .risen {
        margin-left: auto;
    }

    .opens {
        position: absolute;
        inset: 0;
        z-index: 1;
        border-radius: inherit;
        cursor: pointer;
    }

    .pieces {
        display: flex;
        max-width: 100%;
        min-width: 0;
        align-items: center;
        gap: 12px;
    }

    .phone .pieces {
        gap: 8px;
    }

    .name {
        display: inline-flex;
        max-width: 200px;
        flex-shrink: 0;
        overflow: hidden;
        font-size: 14px;
    }

    .phone .name {
        max-width: 110px;
    }

    .name > :global(*) {
        min-width: 0;
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
    }

    .card {
        position: relative;
        z-index: 2;
        flex-shrink: 0;
    }

    .card > :global([role='button'])::after {
        position: absolute;
        top: 50%;
        left: 50%;
        width: max(100%, 44px);
        height: max(100%, 44px);
        content: '';
        transform: translate(-50%, -50%);
    }

    .rows {
        display: flex;
        min-width: 0;
        flex-direction: column;
        gap: 4px;
    }

    .rows.columns {
        display: grid;
        grid-auto-flow: column;
        grid-template-rows: repeat(var(--down), auto);
        column-gap: var(--column-gap);
    }

    .whole .rows :global([data-row]) {
        flex-wrap: nowrap;
    }

    .line {
        display: flex;
        min-width: 0;
        align-items: center;
        gap: 6px;
    }

    /* Paler by its colour alone: no opacity, which would draw the line as one layer. */
    .words {
        max-width: 100%;
        overflow: hidden;
        color: color-mix(in srgb, var(--feudum-text) 85%, var(--feudum-surface-raised));
        font-size: 14px;
        line-height: 1.35;
        text-align: center;
        text-overflow: ellipsis;
        white-space: nowrap;
    }

    .phone .words {
        font-size: 12.5px;
    }

    .upright .words {
        display: -webkit-box;
        -webkit-box-orient: vertical;
        -webkit-line-clamp: 3;
        line-clamp: 3;
        overflow-wrap: anywhere;
        white-space: normal;
    }

    .open .words {
        display: block;
        overflow: visible;
        overflow-wrap: anywhere;
        white-space: normal;
    }

    .words :global(.token-text__token) {
        vertical-align: middle;
    }
</style>
