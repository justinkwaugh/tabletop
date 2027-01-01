<script lang="ts">
    import ActionCardFace from '$lib/components/pieces/ActionCardFace.svelte'
    import GoodToken from '$lib/components/pieces/GoodToken.svelte'
    import HaulOnCard from '$lib/components/map/HaulOnCard.svelte'
    import SeatToken from '$lib/components/pieces/SeatToken.svelte'
    import { cardFace } from '$lib/model/actionPanel.js'
    import {
        ShortChipIron,
        type KeepChipSize,
        type PlayedControls,
        type SlotCard
    } from '$lib/model/playedSlot.js'
    import type { SeatPaint } from '$lib/model/seatPaint.js'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import { CardVeil } from '$lib/utils/cardVeil.js'
    import { FootChipDrop } from '$lib/utils/handLayout.js'
    import Enlargeable from './Enlargeable.svelte'

    /** R-3.15, R-3.15.2 */
    let {
        cards,
        paint,
        width,
        gap,
        ring,
        controls,
        beside = false,
        covered = false,
        deals = false,
        keepChips,
        peek,
        lapped = false
    }: {
        cards: readonly SlotCard[]
        paint: SeatPaint
        width: number
        gap: number
        ring?: string
        controls?: PlayedControls
        beside?: boolean
        covered?: boolean
        deals?: boolean
        keepChips: KeepChipSize
        /** R-3.15 */
        peek?: number
        /** R-3.3 */
        lapped?: boolean
    } = $props()

    const gameSession = getGameSession()
    const { toPlace, afterGlide } = gameSession.cardGlide
    const inPlay = {}
</script>

<div class="slot" style:gap="{gap}px" role="group" aria-label="Played" data-played-slot>
    {#each cards as card, at (card.key)}
        {@const { key, kind, done, active, over } = card}
        {@const { number, label } = cardFace(kind)}
        {@const chips = active ? controls : undefined}
        {@const peeks = over || (lapped && at > 0) ? peek : undefined}
        <div
            class="place"
            class:beside
            class:covered
            class:front={lapped && active}
            class:after={at > 0 && peeks === undefined}
            style:width="{width}px"
            style:margin-left={peeks === undefined ? undefined : `${peeks - width - gap}px`}
            style:--peek={peeks === undefined ? undefined : `${peeks}px`}
            style:--foot-drop="{FootChipDrop}px"
            style:--keep-chip="{keepChips.size}px"
            style:--keep-apart="{keepChips.apart}px"
            data-played-place={kind}
            in:afterGlide|global
        >
            {#if chips?.dejaVu}
                {@const dejaVu = chips.dejaVu}
                <button
                    type="button"
                    class="chip deja-vu"
                    aria-label={dejaVu.label}
                    aria-pressed={dejaVu.short ? dejaVu.asks === true : undefined}
                    title={dejaVu.label}
                    data-played-deja-vu={dejaVu.asks ? 'asks' : dejaVu.short ? 'short' : ''}
                    onclick={() => void gameSession.payDejaVu()}
                >
                    <span class="ground" class:short={dejaVu.short}>
                        <GoodToken good="saltpeter" size={18} />
                    </span>
                </button>
                <button
                    type="button"
                    class="chip cross"
                    aria-label="Put {label} back"
                    title="Put {label} back"
                    data-played-decline
                    onclick={() => gameSession.declineDejaVu()}
                >
                    <svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true">
                        <path
                            d="M4 4 L12 12 M12 4 L4 12"
                            fill="none"
                            stroke="currentColor"
                            stroke-width="2.4"
                            stroke-linecap="round"
                        ></path>
                    </svg>
                </button>
            {:else if chips?.send}
                <button
                    type="button"
                    class="chip send"
                    class:ready={chips.send.ready}
                    aria-label={chips.send.named ?? chips.send.label}
                    title={chips.send.label}
                    data-played-send={chips.send.label}
                    onclick={() => void gameSession.sendTurnCard()}
                >
                    <svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true">
                        <path
                            d="M3.5 8.5 L6.8 11.6 L12.5 4.8"
                            fill="none"
                            stroke="currentColor"
                            stroke-width="2.4"
                            stroke-linecap="round"
                            stroke-linejoin="round"
                        ></path>
                    </svg>
                </button>
            {:else if chips?.shovels}
                {@const shovels = chips.shovels}
                <button
                    type="button"
                    class="chip keep more"
                    class:short={shovels.short}
                    aria-label={shovels.label}
                    aria-pressed={shovels.short ? shovels.asks === true : undefined}
                    title={shovels.label}
                    data-played-shovels={shovels.label}
                    onclick={() => void gameSession.pressShovels()}
                >
                    <GoodToken
                        good="iron"
                        size={shovels.short ? keepChips.size * ShortChipIron : keepChips.iron}
                    />
                </button>
                <button
                    type="button"
                    class="chip keep ends"
                    aria-label="Keep, without Shovels & Swords"
                    title="Keep, without Shovels & Swords"
                    data-played-decline
                    onclick={() => void gameSession.declineShovels()}
                >
                    <svg viewBox="0 0 16 16" width="20" height="20" aria-hidden="true">
                        <path
                            d="M4 4 L12 12 M12 4 L4 12"
                            fill="none"
                            stroke="currentColor"
                            stroke-width="2.4"
                            stroke-linecap="round"
                        ></path>
                    </svg>
                </button>
            {:else if chips?.steps}
                {@const { allowance, left } = chips.steps}
                <span
                    class="markers pips"
                    role="img"
                    aria-label="{left} of {allowance} steps left"
                    data-steps-left={left}
                >
                    {#each { length: allowance } as _, at (at)}
                        <svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true">
                            <path
                                d="M8 1 L14.1 4.5 V11.5 L8 15 L1.9 11.5 V4.5 Z"
                                fill={at < left
                                    ? 'var(--feudum-accent)'
                                    : 'var(--feudum-text-muted)'}
                                stroke="var(--feudum-halo)"
                                stroke-width="1.5"
                                data-pip={at < left ? 'left' : 'used'}
                            ></path>
                        </svg>
                    {/each}
                </span>
            {:else if chips?.goods}
                {@const { most, bought } = chips.goods}
                <span
                    class="markers pips"
                    role="img"
                    aria-label="{bought} of {most} bought"
                    data-trade-pips={bought}
                >
                    {#each { length: most } as _, at (at)}
                        <svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true">
                            <circle
                                cx="8"
                                cy="8"
                                r="6.2"
                                fill={at < bought
                                    ? 'var(--feudum-accent)'
                                    : 'var(--feudum-text-muted)'}
                                stroke="var(--feudum-halo)"
                                stroke-width="1.5"
                                data-pip={at < bought ? 'bought' : 'left'}
                            ></circle>
                        </svg>
                    {/each}
                </span>
            {:else if chips?.markers}
                <span
                    class="markers"
                    role="img"
                    aria-label="{chips.markers.left} to place"
                    data-markers-left={chips.markers.left}
                >
                    {#each { length: chips.markers.left } as _, at (at)}
                        <SeatToken kind="marker" {paint} size={20} label="Marker to place" />
                    {/each}
                </span>
            {:else if chips?.haul}
                <span class="markers" data-played-haul><HaulOnCard chip={chips.haul} /></span>
            {/if}
            <div class="glide" data-played-key={key} in:toPlace|global={card}>
                <Enlargeable
                    tag="div"
                    among={inPlay}
                    label="{label} card"
                    face={() => ({ kind: 'card', faceShown: true, card: kind, number, paint })}
                >
                    <span
                        class="card"
                        class:ended={done}
                        class:watched={ring !== undefined}
                        style:--ring={ring}
                        style:--card-veil={CardVeil}
                        data-played-card={kind}
                        data-card-ended={done ? '' : undefined}
                        data-writ-backs={deals && active ? '' : undefined}
                    >
                        <ActionCardFace faceShown {kind} {number} {paint} {width} />
                    </span>
                </Enlargeable>
            </div>
            {#if chips?.done}
                <button
                    type="button"
                    class="chip forfeit done"
                    class:ready={chips.doneReady}
                    data-ready={chips.doneReady ? '' : undefined}
                    aria-label={chips.done}
                    title={chips.done}
                    data-played-done
                    onclick={() => void gameSession.pressPlayedDone()}
                >
                    <svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true">
                        <path
                            d="M3.5 8.5 L6.8 11.6 L12.5 4.8"
                            fill="none"
                            stroke="currentColor"
                            stroke-width="2.4"
                            stroke-linecap="round"
                            stroke-linejoin="round"
                        ></path>
                    </svg>
                </button>
            {:else if chips?.forfeit}
                <button
                    type="button"
                    class="chip forfeit"
                    aria-label={chips.forfeit}
                    title={chips.forfeit}
                    data-played-forfeit
                    onclick={() => void gameSession.forfeitTurnCard()}
                >
                    <svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true">
                        <path
                            d="M4 2.5 V14 M4 2.5 H12.5 L10.5 5.5 L12.5 8.5 H4"
                            fill="none"
                            stroke="currentColor"
                            stroke-width="1.7"
                            stroke-linecap="round"
                            stroke-linejoin="round"
                        ></path>
                    </svg>
                </button>
            {/if}
        </div>
    {/each}
</div>

<style>
    .slot {
        display: flex;
        align-items: flex-end;
    }

    .place {
        position: relative;
    }

    .front {
        z-index: 1;
    }

    .glide {
        visibility: visible;
    }

    .card {
        display: block;
        border-radius: 6px;
        box-shadow:
            0 0 0 2px var(--feudum-accent),
            0 0 12px color-mix(in srgb, var(--feudum-accent) 55%, transparent);
    }

    .card.watched {
        box-shadow:
            0 0 0 3px var(--ring),
            0 0 12px var(--ring);
    }

    .card.ended {
        position: relative;
        box-shadow: none;
    }

    .card.ended::after {
        position: absolute;
        inset: 0;
        border-radius: inherit;
        background: var(--card-veil);
        content: '';
    }

    .card :global(svg) {
        display: block;
    }

    .chip {
        position: absolute;
        left: 50%;
        z-index: 1;
        display: flex;
        width: 30px;
        height: 30px;
        align-items: center;
        justify-content: center;
        border: 1.5px solid var(--feudum-text-muted);
        border-radius: 50%;
        background-color: var(--feudum-surface-raised);
        box-shadow: 0 0 0 3px var(--feudum-halo);
        color: var(--feudum-text);
        transform: translateX(-50%);
    }

    /* The press reaches 44 px from the chip's padding box, inside its 1.5 px border. */
    .chip::before {
        position: absolute;
        inset: -9px;
        content: '';
    }

    .forfeit {
        bottom: calc(-1 * var(--foot-drop));
    }

    .done {
        border-color: var(--feudum-accent);
        color: var(--feudum-accent);
    }

    .send {
        top: var(--head-chip, -15px);
        border-color: var(--feudum-accent);
        color: var(--feudum-accent);
    }

    .beside .chip {
        top: 50%;
        bottom: auto;
        left: auto;
        transform: translateY(-50%);
    }

    .beside .forfeit,
    .beside .keep.ends {
        right: -38px;
        margin-left: 0;
    }

    .deja-vu,
    .cross {
        top: var(--head-chip, -15px);
    }

    .send::before,
    .deja-vu::before,
    .cross::before {
        inset: var(--head-press, -9px);
    }

    .deja-vu {
        margin-left: -22px;
        border-color: var(--feudum-accent);
    }

    /* R-4.3-H3 The seat is short of the saltpeter: the chip's press asks a tile for it. */
    .deja-vu .short {
        box-shadow: 0 0 0 2px var(--feudum-decline);
    }

    .cross {
        margin-left: 22px;
        border-color: var(--feudum-danger);
        color: var(--feudum-danger);
    }

    .keep {
        top: calc(-0.35 * var(--keep-chip));
        width: var(--keep-chip);
        height: var(--keep-chip);
        border-width: var(--keep-rim);

        --keep-rim: 2.5px;
    }

    .keep.more {
        margin-left: calc(-1 * var(--keep-apart));
        border-color: var(--feudum-accent);
        background-color: var(--feudum-parchment-light);
    }

    /* R-4.4-H1 The seat is short of the iron: its press asks a tile for it. */
    .keep.more.short {
        --keep-rim: calc(0.09 * var(--keep-chip));

        border-color: var(--feudum-decline);
    }

    .keep.ends {
        margin-left: var(--keep-apart);
        border-color: var(--feudum-decline-rim);
        background-color: var(--feudum-decline);
        color: var(--feudum-decline-ink);
    }

    /* The press is 44 px at least, from the padding box inside its rim. */
    .keep::before {
        --beyond: min(0px, (var(--keep-chip) - 2 * var(--keep-rim) - 44px) / 2);

        inset: calc(var(--beyond) + var(--keep-drop, 0px)) var(--beyond)
            calc(var(--beyond) - var(--keep-drop, 0px));
    }

    .ground {
        display: flex;
        width: 24px;
        height: 24px;
        align-items: center;
        justify-content: center;
        border-radius: 50%;
        background-color: var(--feudum-parchment);
    }

    .beside .deja-vu {
        left: -38px;
        margin-left: 0;
    }

    .beside .cross {
        right: -38px;
        left: auto;
        margin-left: 0;
    }

    .beside .deja-vu {
        left: calc(-82px - var(--peek, 0px));
    }

    .beside .deja-vu + .cross {
        right: auto;
        left: calc(-38px - var(--peek, 0px));
    }

    .beside .send {
        left: -38px;
    }

    .beside .keep.more {
        left: calc(-38px - var(--peek, 0px));
        margin-left: 0;
    }

    .covered :is(.markers, .send, .deja-vu, .cross) {
        left: auto;
        right: calc(100% + var(--peek, 0px) + var(--off, 8px));
        transform: none;
    }

    .covered .markers {
        bottom: 3px;

        --off: 9px;
    }

    .covered :is(.send, .deja-vu, .cross) {
        top: auto;
        bottom: 0;
        margin-left: 0;
    }

    .covered :is(.send, .deja-vu, .cross)::before {
        inset: -9px;
    }

    .covered .deja-vu {
        --off: 52px;
    }

    .covered.after :is(.markers, .send, .deja-vu, .cross) {
        right: auto;
        left: calc(100% + 9px);
    }

    .covered.after .cross {
        left: calc(100% + 53px);
    }

    .send.ready,
    .done.ready {
        box-shadow:
            0 0 0 3px var(--feudum-halo),
            0 0 0 5px var(--feudum-accent),
            0 0 14px color-mix(in srgb, var(--feudum-accent) 60%, transparent);
    }

    .markers {
        position: absolute;
        bottom: calc(100% + var(--head-gap, 4px));
        left: 50%;
        display: flex;
        gap: 2px;
        transform: translateX(-50%);
        line-height: 0;
    }

    .pips {
        max-width: var(--pips-room, none);
    }

    .pips svg {
        min-width: 0;
        flex: 0 1 auto;
    }
</style>
