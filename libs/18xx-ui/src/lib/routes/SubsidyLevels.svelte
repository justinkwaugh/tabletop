<script lang="ts">
    import type { OperatingResult } from '@tabletop/18xx'
    import type { RunLevel } from '../session/routesModule.svelte.js'
    import type { SubsidyLevelsPresentation } from '../session/titlePresentation.js'
    import { capitalized } from '../presentation/words.js'
    import { popoverBelowOrAbove, type PopoverNear } from '../presentation/popoverPlacement.js'

    let {
        levels,
        complete,
        chosen,
        best,
        presentation,
        subsidyName,
        money,
        onChoose
    }: {
        levels: readonly RunLevel[]
        complete: boolean
        chosen: number | undefined
        best: OperatingResult
        presentation: SubsidyLevelsPresentation
        subsidyName: string
        money: (amount: number) => string
        onChoose: (index: number) => void
    } = $props()
    const Width = 420
    const id = $props.id()
    let button: HTMLButtonElement | undefined = $state()
    let panel: HTMLDivElement | undefined = $state()
    let menu: HTMLDivElement | undefined = $state()
    let open = $state(false)
    let bounds = $state<PopoverNear>({ left: 0, maxHeight: 0 })
    const total = (result: OperatingResult) => result.revenue + (result.subsidy ?? 0)
    const bestTotal = $derived(total(best))
    const shown = $derived(chosen === undefined ? undefined : levels[chosen])
    function againstBest(result: OperatingResult): string {
        if (result.revenue === best.revenue && (result.subsidy ?? 0) === (best.subsidy ?? 0))
            return `Best (${money(bestTotal)})`
        const less = bestTotal - total(result)
        return less ? `${money(less)} less` : 'Same'
    }
    function prepare(event: ToggleEvent) {
        open = event.newState === 'open'
        if (open && button) bounds = popoverBelowOrAbove(button, Width)
    }
    const items = () => [...(menu?.querySelectorAll<HTMLElement>('[role="menuitemradio"]') ?? [])]
    // The menu opens on the level shown, as a menu of choices does.
    function focusChosen(event: ToggleEvent) {
        if (event.newState !== 'open') return
        items()[chosen ?? 0]?.focus()
    }
    function move(event: KeyboardEvent) {
        const all = items()
        const at = all.indexOf(document.activeElement as HTMLElement)
        const to =
            event.key === 'ArrowDown'
                ? (at + 1) % all.length
                : event.key === 'ArrowUp'
                  ? (at - 1 + all.length) % all.length
                  : event.key === 'Home'
                    ? 0
                    : event.key === 'End'
                      ? all.length - 1
                      : undefined
        if (to === undefined) return
        event.preventDefault()
        all[to]?.focus()
    }
    function choose(index: number) {
        onChoose(index)
        panel?.hidePopover()
        button?.focus()
    }
</script>

<!-- One line while closed; the levels open over the panel, so they take no room in it. -->
<button
    class="summary"
    bind:this={button}
    popovertarget={id}
    aria-expanded={open}
    aria-controls={id}
    aria-haspopup="menu"
>
    <span class="heading">{presentation.heading}</span>
    {#if shown}
        {@const subsidy = shown.result.subsidy ?? 0}
        <span>{presentation.count(subsidy)}</span>
        <span class="amounts">{money(shown.result.revenue)} + {money(subsidy)}</span>
        <span class="against" class:costs={total(shown.result) < bestTotal}
            >{againstBest(shown.result)}</span
        >
    {:else}
        <span class="amounts">Choose a level</span>
    {/if}
    <span class="caret" aria-hidden="true">▾</span>
</button>
<div
    {id}
    class="levels-panel"
    popover="auto"
    bind:this={panel}
    onbeforetoggle={prepare}
    ontoggle={focusChosen}
    style:left={`${bounds.left}px`}
    style:top={bounds.top === undefined ? 'auto' : `${bounds.top}px`}
    style:bottom={bounds.bottom === undefined ? 'auto' : `${bounds.bottom}px`}
    style:max-height={`${bounds.maxHeight}px`}
    style:width={`min(${Width}px, calc(100vw - 16px))`}
>
    <div class="row head" aria-hidden="true">
        <span></span><span>{presentation.heading}</span><span class="amount">Revenue</span><span
            class="amount">{capitalized(subsidyName)}</span
        ><span>Against the best</span>
    </div>
    <div
        class="levels"
        role="menu"
        aria-label={presentation.heading}
        bind:this={menu}
        tabindex="-1"
        onkeydown={move}
    >
        {#each levels as level, index (index)}
            {@const subsidy = level.result.subsidy ?? 0}
            <button
                class="row"
                role="menuitemradio"
                aria-checked={index === chosen}
                tabindex={index === (chosen ?? 0) ? 0 : -1}
                onclick={() => choose(index)}
                ><span class="check" aria-hidden="true">{index === chosen ? '✓' : ''}</span><span
                    >{presentation.count(subsidy)}</span
                ><span class="amount">{money(level.result.revenue)}</span><span class="amount"
                    >{money(subsidy)}</span
                ><span class="against" class:costs={total(level.result) < bestTotal}
                    >{againstBest(level.result)}{level.exhaustive ? '' : ' (best found)'}</span
                ></button
            >
        {/each}
    </div>
    {#if !complete}<small
            >The search could not finish; a run paying more {subsidyName} may exist.</small
        >{/if}
</div>

<style>
    .summary {
        flex-basis: auto;
        display: inline-flex;
        align-items: center;
        gap: 10px;
        padding: 6px 12px;
        border: 1px solid var(--rail-border, #b9ac99);
        border-radius: 5px;
        background: transparent;
        color: inherit;
        font: inherit;
        font-variant-numeric: tabular-nums;
        cursor: pointer;
    }
    .summary:hover,
    .summary[aria-expanded='true'] {
        border-color: var(--rail-focus, #443e35);
    }
    .summary:focus-visible {
        outline: 2px solid #bd865e;
        outline-offset: 2px;
    }
    .heading {
        font-weight: 600;
    }
    .caret {
        color: var(--rail-muted, #817565);
        font-size: 11px;
    }
    .levels-panel {
        position: fixed;
        inset: auto;
        margin: 0;
        padding: 6px 8px;
        overflow: auto;
        border: 1px solid var(--rail-border, #485666);
        border-radius: 8px;
        background: var(--rail-surface-raised, #222c37);
        color: var(--rail-text, #e3e9ef);
        box-shadow: 0 6px 18px var(--rail-shadow, #00000066);
        font-size: 14px;
    }
    .levels {
        display: flex;
        flex-direction: column;
        outline: none;
    }
    .row {
        display: grid;
        grid-template-columns: 16px 44px 1fr 1fr 1.4fr;
        align-items: center;
        gap: 6px;
        width: 100%;
        padding: 4px;
        border: 0;
        border-radius: 4px;
        background: transparent;
        color: inherit;
        font: inherit;
        font-variant-numeric: tabular-nums;
        line-height: 18px;
        text-align: left;
        cursor: pointer;
    }
    .levels .row:hover,
    .levels .row:focus-visible {
        background: var(--rail-hover, #463e351f);
        outline: none;
    }
    .levels .row:focus-visible {
        box-shadow: inset 0 0 0 1px var(--rail-focus, #b8cddd);
    }
    .row[aria-checked='true'] {
        background: var(--rail-selected, #463e351a);
        font-weight: 600;
    }
    .check {
        color: var(--rail-text, #e3e9ef);
        text-align: center;
    }
    .head {
        padding-top: 0;
        color: var(--rail-muted, #817565);
        font-size: 10px;
        font-weight: 600;
        line-height: 14px;
        cursor: default;
    }
    .head:hover {
        background: none;
    }
    .amount {
        text-align: right;
    }
    .against {
        color: var(--rail-muted, #817565);
        font-size: 12px;
    }
    .levels .against {
        padding-left: 8px;
        font-weight: 400;
    }
    .against.costs {
        color: var(--rail-warning, #9b4a2f);
    }
    small {
        display: block;
        margin-top: 4px;
        color: var(--rail-muted, #817565);
        text-align: center;
    }
</style>
