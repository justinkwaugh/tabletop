<script lang="ts">
    import { tick } from 'svelte'
    import type { Attachment } from 'svelte/attachments'
    import ScrollPoint from '$lib/components/table/ScrollPoint.svelte'
    import StepStrip from '$lib/components/table/StepStrip.svelte'
    import { setTableLayers } from '$lib/components/table/tableLayersContext.js'
    import { MomentNames, type Moment, type ScrollKey } from '$lib/model/moments.svelte.js'
    import { PhoneLayout } from '$lib/model/phoneLayout.svelte.js'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import { isHistoryGroup } from '$lib/utils/actionAggregator.js'
    import { nextInRound } from '$lib/utils/focusRound.js'
    import EntryMark from './EntryMark.svelte'
    import MomentMap from './MomentMap.svelte'

    let {
        moment,
        tableScale
    }: {
        moment: Moment
        tableScale: number
    } = $props()

    const uid = $props.id()
    const gameSession = getGameSession()
    const { moments } = gameSession
    const phone = new PhoneLayout()
    // The layer its card would be read in lies under the dialog.
    setTableLayers(undefined)

    const LeastMap = 0.45
    const ToldShare = { desk: 1 - LeastMap, upright: 1 - LeastMap, sideways: 0.34 } as const
    const FootPad = 6
    const ScrollStep = 40

    let width = $state(0)
    let height = $state(0)
    let toldRoom = $derived(Math.floor(height * ToldShare[phone.hold ?? 'desk']) - 2 * FootPad)
    let name = $derived(MomentNames[moment.entry.kind])

    let said = $derived.by(() => {
        if (moment.told) {
            const { step } = moment.told
            return gameSession.stepName(step) || (gameSession.stepWords(step) ?? '')
        }
        return isHistoryGroup(moment.entry) ? '' : `Round ${moment.entry.round}`
    })
    let toldBox: HTMLElement | undefined = $state()

    function scroll(key: ScrollKey) {
        if (!toldBox) {
            return
        }
        const { clientHeight, scrollHeight } = toldBox
        const by = {
            ArrowUp: -ScrollStep,
            ArrowDown: ScrollStep,
            PageUp: -clientHeight,
            PageDown: clientHeight,
            Home: -scrollHeight,
            End: scrollHeight
        }
        toldBox.scrollTop += by[key]
    }

    const stands: Attachment<HTMLElement> = (dialog) => {
        const takeFocus = () =>
            dialog.querySelector<HTMLElement>('[data-moment-sheet]')?.focus({ preventScroll: true })
        const leave = moments.stands({
            holds: (target) => {
                if (!(target instanceof Element) || !dialog.contains(target)) {
                    return undefined
                }
                return target.closest('button') ? 'button' : 'dialog'
            },
            takeFocus,
            scroll
        })
        takeFocus()
        return () => {
            leave()
            void tick().then(() => moments.letGo())
        }
    }

    /** A double click's second belongs to the entry that opened this, wherever it falls. */
    let pressedHere = false
    function own({ detail }: MouseEvent): boolean {
        pressedHere ||= detail < 2
        return pressedHere
    }

    function keyed(event: KeyboardEvent & { currentTarget: HTMLElement }) {
        if (event.key === 'Tab') {
            event.preventDefault()
            nextInRound(event.currentTarget, event)?.focus()
        }
    }
</script>

{#snippet arrow(to: 'before' | 'after', label: string, line: string)}
    {@const ends = moments.beside[to] === undefined}
    <!-- Greyed, not disabled: the keyboard's focus stays on it for the way back. -->
    <button
        type="button"
        class="arrow"
        aria-label={label}
        aria-disabled={ends}
        data-moment-step={to}
        onclick={(event) => own(event) && moments.step(to)}
    >
        <span class="button">{@render drawn(line)}</span>
    </button>
{/snippet}

{#snippet drawn(line: string)}
    <svg width="24" height="24" viewBox="0 0 24 24" fill="none" aria-hidden="true">
        <path
            d={line}
            stroke="currentColor"
            stroke-width="2.2"
            stroke-linecap="round"
            stroke-linejoin="round"
        ></path>
    </svg>
{/snippet}

<div
    class="moment"
    class:phone={phone.phone}
    role="dialog"
    aria-modal="true"
    tabindex="-1"
    aria-label={name.charAt(0).toUpperCase() + name.slice(1)}
    aria-describedby="{uid}-said"
    data-moment={moment.entry.id}
    onkeydown={keyed}
    {@attach stands}
>
    <p id="{uid}-said" class="sr-only" aria-live="polite" aria-atomic="true">{said}</p>
    <button
        type="button"
        class="backdrop"
        aria-label="Close"
        tabindex="-1"
        data-backdrop
        onclick={(event) => own(event) && moments.close()}
    ></button>
    <div
        class="sheet"
        data-moment-sheet
        tabindex="-1"
        bind:clientWidth={width}
        bind:clientHeight={height}
    >
        <MomentMap {moment} {tableScale} />
        <div
            class="foot"
            style:max-height="{100 * (1 - LeastMap)}%"
            style:--foot-pad="{FootPad}px"
            data-moment-foot
        >
            {@render arrow('before', 'The entry before', 'M15 5 8 12l7 7')}
            <div class="told" aria-hidden="true" bind:this={toldBox} data-moment-told>
                {#if moment.told}
                    {@const { step, picture } = moment.told}
                    <StepStrip
                        {step}
                        {picture}
                        hold={phone.hold}
                        among={`${width}`}
                        room={toldRoom}
                        bare
                    />
                {:else if !isHistoryGroup(moment.entry)}
                    <EntryMark entry={moment.entry} />
                {/if}
                <ScrollPoint />
            </div>
            {@render arrow('after', 'The entry after', 'M9 5l7 7-7 7')}
        </div>
        <button
            type="button"
            class="button close"
            aria-label="Close"
            data-moment-close
            onclick={(event) => own(event) && moments.close()}
        >
            {@render drawn('M6 6l12 12M18 6 6 18')}
        </button>
    </div>
</div>

<style>
    .moment {
        --edge: max(
            8px,
            env(safe-area-inset-top, 0px),
            env(safe-area-inset-right, 0px),
            env(safe-area-inset-bottom, 0px),
            env(safe-area-inset-left, 0px)
        );

        position: fixed;
        inset: 0;
        z-index: 72;
        display: grid;
        place-items: center;
        touch-action: none;
    }

    .backdrop {
        position: absolute;
        inset: 0;
        cursor: default;
        background: var(--feudum-veil);
    }

    .sheet {
        position: relative;
        display: flex;
        width: min(100vw - 2 * var(--edge), 1244px);
        height: min(100dvh - 2 * var(--edge), 780px);
        flex-direction: column;
        overflow: hidden;
        border: 2px solid var(--feudum-gilt);
        border-radius: 12px;
        outline: none;
        background: var(--feudum-surface-raised);
        color: var(--feudum-text);
    }

    .phone .sheet {
        height: min(100dvh - 2 * var(--edge), 620px);
    }

    .foot {
        display: flex;
        flex-shrink: 0;
        align-items: stretch;
    }

    .told {
        position: relative;
        display: flex;
        min-width: 0;
        flex: 1;
        align-items: safe center;
        justify-content: center;
        overflow: hidden auto;
        overscroll-behavior: contain;
        touch-action: pan-y;
        padding-block: var(--foot-pad);
    }

    .button {
        display: grid;
        width: 44px;
        height: 44px;
        place-items: center;
        border: 2px solid var(--feudum-control-rim);
        border-radius: 12px;
        background: var(--feudum-control);
        color: var(--feudum-text);
    }

    .arrow {
        display: grid;
        flex-shrink: 0;
        place-items: center;
        padding: 6px;
        touch-action: manipulation;
    }

    .arrow[aria-disabled='true'] {
        cursor: default;
    }

    .arrow[aria-disabled='true'] .button {
        border-color: var(--feudum-frame);
        background: var(--feudum-surface);
        color: var(--feudum-text-muted);
    }

    @media (hover: hover) {
        .arrow:not([aria-disabled='true']):hover .button,
        .close:hover {
            background: var(--feudum-control-hover);
        }
    }

    .close {
        position: absolute;
        top: 8px;
        right: 8px;
    }
</style>
