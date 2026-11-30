<script lang="ts">
    import type { OperatingResult } from '@tabletop/18xx'
    import type { RunLevel } from '../session/routesModule.svelte.js'
    import type { SubsidyLevelsPresentation } from '../session/titlePresentation.js'
    import { capitalized } from '../presentation/words.js'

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
    const total = (result: OperatingResult) => result.revenue + (result.subsidy ?? 0)
    const bestTotal = $derived(total(best))
    function againstBest(result: OperatingResult): string {
        if (result.revenue === best.revenue && (result.subsidy ?? 0) === (best.subsidy ?? 0))
            return `Best (${money(bestTotal)})`
        const less = bestTotal - total(result)
        return less ? `${money(less)} less` : 'Same'
    }
</script>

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
                name="subsidy-level"
                checked={index === chosen}
                onchange={() => onChoose(index)}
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

<style>
    .levels {
        flex-basis: 100%;
        max-width: 420px;
        margin: 0;
        padding: 6px 8px;
        border: 1px solid var(--rail-border, #b9ac99);
        border-radius: 6px;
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
        grid-template-columns: 20px 44px 1fr 1fr 1.6fr;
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
        padding-left: 8px;
        color: var(--rail-muted, #817565);
        font-size: 12px;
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
