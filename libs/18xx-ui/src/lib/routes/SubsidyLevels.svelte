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
    function choose(index: number) {
        onChoose(index)
        panel?.hidePopover()
    }
</script>

<!-- One line while closed; the levels open over the panel, so they take no room in it. -->
<button
    class="summary"
    bind:this={button}
    popovertarget={id}
    aria-expanded={open}
    aria-controls={id}
    aria-haspopup="true"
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
    style:left={`${bounds.left}px`}
    style:top={bounds.top === undefined ? 'auto' : `${bounds.top}px`}
    style:bottom={bounds.bottom === undefined ? 'auto' : `${bounds.bottom}px`}
    style:max-height={`${bounds.maxHeight}px`}
    style:width={`min(${Width}px, calc(100vw - 16px))`}
>
    <fieldset class="levels">
        <!-- Names the group for assistive technology; the column heading shows it. -->
        <legend class="named">{presentation.heading}</legend>
        <div class="row head" aria-hidden="true">
            <span></span><span>{presentation.heading}</span><span class="amount">Revenue</span><span
                class="amount">{capitalized(subsidyName)}</span
            ><span>Against the best</span>
        </div>
        {#each levels as level, index (index)}
            {@const subsidy = level.result.subsidy ?? 0}
            <label class="row" class:chosen={index === chosen}>
                <input
                    type="radio"
                    name="subsidy-level-{id}"
                    checked={index === chosen}
                    onchange={() => choose(index)}
                /><span>{presentation.count(subsidy)}</span><span class="amount"
                    >{money(level.result.revenue)}</span
                ><span class="amount">{money(subsidy)}</span><span
                    class="against"
                    class:costs={total(level.result) < bestTotal}
                    >{againstBest(level.result)}{level.exhaustive ? '' : ' (best found)'}</span
                >
            </label>
        {/each}
        {#if !complete}<small
                >The search ran out of time; a run paying more {subsidyName} may exist.</small
            >{/if}
    </fieldset>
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
        margin: 0;
        padding: 0;
        border: 0;
        font-variant-numeric: tabular-nums;
    }
    .named {
        position: absolute;
        width: 1px;
        height: 1px;
        overflow: hidden;
        clip-path: inset(50%);
        white-space: nowrap;
    }
    .row {
        display: grid;
        grid-template-columns: 20px 44px 1fr 1fr 1.4fr;
        align-items: center;
        gap: 6px;
        padding: 3px 4px;
        border-radius: 4px;
        line-height: 18px;
        cursor: pointer;
    }
    .row:hover {
        background: var(--rail-hover, #463e350c);
    }
    .row.chosen {
        background: var(--rail-selected, #463e351a);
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
    }
    .against.costs {
        color: var(--rail-warning, #9b4a2f);
    }
    input {
        margin: 0;
        accent-color: var(--rail-solid, #443e35);
    }
    input:focus-visible {
        outline: 2px solid #bd865e;
        outline-offset: 2px;
    }
    small {
        display: block;
        margin-top: 4px;
        color: var(--rail-muted, #817565);
        text-align: center;
    }
</style>
