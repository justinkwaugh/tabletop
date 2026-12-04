<script lang="ts">
    import type { Snippet } from 'svelte'
    import type { Attachment } from 'svelte/attachments'
    import type { ConspiracyTake } from '@tabletop/oath'
    import { PlayerName } from '@tabletop/frontend-components'
    import AnswerButton from '$lib/components/AnswerButton.svelte'
    import CardImage from '$lib/components/CardImage.svelte'
    import ConspiracyNoTake from '$lib/components/ConspiracyNoTake.svelte'
    import Magnifier from '$lib/components/Magnifier.svelte'
    import TokenText from '$lib/components/TokenText.svelte'
    import { cardImage } from '$lib/images/cardImages.js'
    import { widthAtHeight } from '$lib/images/cardShape.js'
    import { bannerPreview } from '$lib/model/bannerPreview.js'
    import { ChoiceWidth } from '$lib/model/choiceWidth.svelte.js'
    import {
        conspiracyHeading,
        takeConsequence,
        type ConspiracyNoTakeLine,
        type TakePrizeOption
    } from '$lib/model/conspiracyTake.js'
    import { cardNameInPlay } from '$lib/model/names.js'
    import { revealWhenShown } from '$lib/model/panelScroll.js'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'

    // R-5.1.4.IV — the Conspiracy's take, one step wherever the card is played (a facedown adviser,
    // a Search keep, Inquisitor's find). The panel's heading strip: the small card, the cost before
    // anything is chosen, and whom from. With two or more players to take from, their chips sit
    // there, the ringed one's prizes shown; with one, the chip names them. Each relic and banner is
    // a named picture tile of one size, in one row while it fits; nothing is chosen at first. A
    // chosen banner's loss in rose (R-2.5.3, R-10.23). The answers are the panel's answer row,
    // pinned to its bottom while it scrolls: "Take it · burn 1 [secret]" once a tile is chosen and
    // "Take nothing", or "Play it" alone when no one can be taken from, whose reasons stand in
    // place of the tiles. An answer the engine refuses shows its red line in its place.
    let {
        targets,
        target,
        prizes,
        prizeIndex,
        noTake,
        takeReason,
        withoutTakeReason,
        answers = true,
        ontarget,
        onprize,
        ontake,
        onwithout,
        children
    }: {
        /** The players who can be taken from. */
        targets: string[]
        /** The ringed player, whose prizes are the tiles. */
        target: string | undefined
        prizes: TakePrizeOption[]
        /** The tile chosen; none at first. */
        prizeIndex: number | undefined
        /** Why no one can be taken from, when no one can. */
        noTake: ConspiracyNoTakeLine[]
        /** Why the engine refuses the play with the chosen tile. */
        takeReason: string | undefined
        /** Why the engine refuses the play with no take. */
        withoutTakeReason: string | undefined
        /** Whether the play's other picks are made, so its answers show. */
        answers?: boolean
        ontarget: (targetPlayerId: string) => void
        onprize: (prizeIndex: number) => void
        ontake: () => void
        onwithout: () => void
        /** Anything else the play asks before its answers. */
        children?: Snippet
    } = $props()

    const CONSPIRACY = 'vision.conspiracy'
    const TAKE_IT = 'Take it · burn 1 secret'
    // The small card in the heading, 24 px tall in its own shape.
    const CARD_HEIGHT = 24

    let gameSession = getGameSession()
    let busy = $derived(gameSession.busy)
    const width = new ChoiceWidth()

    let name = $derived(cardNameInPlay(gameSession.gameState, CONSPIRACY))
    let cardWidth = widthAtHeight(CARD_HEIGHT, { cardId: CONSPIRACY })
    let canTake = $derived(targets.length > 0)
    let prize: ConspiracyTake | undefined = $derived(
        prizeIndex === undefined ? undefined : prizes[prizeIndex]?.prize
    )
    let consequence = $derived(prize ? takeConsequence(gameSession.gameState, prize) : undefined)
    let reasons = $derived(
        [prize ? takeReason : undefined, withoutTakeReason].filter(
            (reason, i, all): reason is string => reason !== undefined && all.indexOf(reason) === i
        )
    )
    let offersTake = $derived(canTake && prize !== undefined && takeReason === undefined)
    let offersWithout = $derived(withoutTakeReason === undefined)

    /**
     * The names follow the words while they fit on the words' line; wrapped to a line of their
     * own, their auto margins center them in the strip. Read from their top against the words'
     * bottom, and set only on a change. Auto margins take no room when a line is filled, so
     * centering never moves the wrap.
     */
    const centerWhenWrapped: Attachment<HTMLElement> = (names) => {
        const words = names.previousElementSibling
        if (!(words instanceof HTMLElement)) return
        const place = () => {
            const wrapped = names.offsetTop >= words.offsetTop + words.offsetHeight
            if (names.hasAttribute('data-wrapped') !== wrapped)
                names.toggleAttribute('data-wrapped', wrapped)
        }
        const observer = new ResizeObserver(place)
        observer.observe(names)
        if (names.parentElement) observer.observe(names.parentElement)
        return () => observer.disconnect()
    }

    function imageOf(option: TakePrizeOption): string | undefined {
        return option.prize.kind === 'relic'
            ? cardImage(option.prize.cardId)
            : bannerPreview(gameSession.gameState, option.prize.banner).imageSrc
    }
</script>

<!-- One column with gaps, not margins: a pinned answer row reaches 6 px into the space above it. -->
<div class="flex flex-col gap-2" data-conspiracy-take>
    <!-- The heading and the first tiles, scrolled into view above the pinned answers when the step opens. -->
    <div {@attach revealWhenShown}>
        <div
            class="mb-2 flex flex-wrap items-center gap-x-2 gap-y-1 rounded-[3px] bg-oath-accent-soft px-2 py-[3px] text-[15px] leading-snug"
            data-conspiracy-heading
        >
            <span class="relative inline-flex shrink-0">
                <CardImage
                    cardId={CONSPIRACY}
                    width={cardWidth}
                    label={name}
                    inspect
                    class="ring-1 ring-oath-accent"
                />
                <Magnifier
                    preview={{ cardId: CONSPIRACY, label: name }}
                    label={name}
                    size="small"
                />
            </span>
            <span><TokenText text={conspiracyHeading(targets)} /></span>
            {#if targets.length > 1 || target}
                <!-- The names together: after the words while they fit there, else centered on
                     their own line, and any that do not fit beside each other centered below. -->
                <span
                    class="flex flex-wrap items-center justify-center gap-x-2 gap-y-1 data-[wrapped]:mx-auto"
                    {@attach centerWhenWrapped}
                >
                    {#if targets.length > 1}
                        <!-- On a phone each chip's tap area is 44 px tall, reaching into the strip's
                             edges and the space under it, so the strip keeps its height. -->
                        {#each targets as id (id)}
                            <button
                                type="button"
                                class="group inline-flex items-center max-sm:-my-[11px] max-sm:py-[11px]"
                                aria-pressed={target === id}
                                disabled={busy}
                                onclick={() => ontarget(id)}
                            >
                                <span
                                    class="inline-flex rounded p-0.5 {target === id
                                        ? 'ring-2 ring-oath-accent'
                                        : 'ring-1 ring-transparent group-hover:ring-oath-accent'}"
                                >
                                    <PlayerName playerId={id} />
                                </span>
                            </button>
                        {/each}
                    {:else if target}
                        <PlayerName playerId={target} />
                    {/if}
                </span>
            {/if}
        </div>

        {#if canTake}
            <div class="flex flex-wrap gap-1.5" data-prize-tiles>
                {#each prizes as option, index (option.label)}
                    {@const on = prizeIndex === index}
                    <span class="relative inline-flex">
                        <button
                            type="button"
                            class="flex w-[86px] flex-col items-center gap-0.5 rounded-md border p-[3px] disabled:opacity-40 {on
                                ? 'border-oath-accent bg-oath-accent-soft ring-1 ring-oath-accent'
                                : 'border-oath-control bg-oath-surface'}"
                            aria-pressed={on}
                            aria-label={option.label}
                            disabled={busy}
                            onclick={() => onprize(index)}
                        >
                            <span class="grid h-[50px] w-[76px] place-items-center">
                                <img
                                    src={imageOf(option)}
                                    alt=""
                                    class="object-cover {option.prize.kind === 'relic'
                                        ? 'size-[50px] rounded-[4px]'
                                        : 'h-[38px] w-[76px] rounded-[3px]'}"
                                />
                            </span>
                            <!-- The name may use the tile's side padding (82 px, 1 px inside the
                                 border); one still too wide wraps between words, its lines centred.
                                 The row's tiles stretch to one height, the pictures level at the top. -->
                            <span
                                class="-mx-[2px] text-center text-[11.5px] leading-tight text-balance"
                                >{option.label}</span
                            >
                        </button>
                        {#if option.prize.kind === 'relic'}
                            <Magnifier
                                preview={{ cardId: option.prize.cardId, label: option.label }}
                                label={option.label}
                                size="medium"
                            />
                        {/if}
                    </span>
                {/each}
            </div>
        {:else}
            <div data-no-take>
                <ConspiracyNoTake lines={noTake} />
            </div>
        {/if}
    </div>

    {@render children?.()}

    {#if consequence}
        <!-- Scrolled into view above the pinned answers when it appears. -->
        <p class="text-sm text-oath-danger" data-take-consequence {@attach revealWhenShown}>
            <TokenText text={consequence} />
        </p>
    {/if}
    {#each reasons as reason (reason)}
        <p class="text-[11px] text-oath-danger">
            <TokenText text={gameSession.humanizeReason(reason) ?? ''} />
        </p>
    {/each}
    {#if answers && (offersTake || offersWithout)}
        <div class="flex flex-wrap gap-2" data-answer-row>
            {#if offersTake}
                <AnswerButton
                    primary
                    compact
                    {width}
                    disabled={busy}
                    label={TAKE_IT}
                    onclick={ontake}
                >
                    <TokenText text={TAKE_IT} />
                </AnswerButton>
            {/if}
            {#if offersWithout}
                <AnswerButton primary={!canTake} compact {width} disabled={busy} onclick={onwithout}
                    >{canTake ? 'Take nothing' : 'Play it'}</AnswerButton
                >
            {/if}
        </div>
    {/if}
</div>
