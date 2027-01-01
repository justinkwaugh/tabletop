<script lang="ts">
    import { CalledGameEnding } from '@tabletop/frontend-components'
    import type { RowPointer } from '$lib/components/table/PanelRow.svelte'
    import type { ActionBlock, ActionPanelView, LineRole } from '$lib/model/actionPanel.js'
    import { PhoneLayout } from '$lib/model/phoneLayout.svelte.js'
    import PrimaryButton from './PrimaryButton.svelte'
    import RowChoice from './RowChoice.svelte'
    import WritBacks from './WritBacks.svelte'

    let { view, pointer }: { view: ActionPanelView; pointer: RowPointer } = $props()

    const layout = new PhoneLayout()

    type DrawnRole = Exclude<LineRole, 'spoken'>

    const LineClasses: Record<DrawnRole, string> = {
        flow: 'w-full text-sm text-feudum-text',
        note: 'w-full text-xs text-feudum-text-muted',
        refusal: 'w-full text-xs text-feudum-text-muted'
    }

    function dataOf(role: DrawnRole) {
        return {
            flow: { 'data-flow-line': '' },
            note: { 'data-note-line': '' },
            refusal: { 'data-refusal-line': '' }
        }[role]
    }

    let main = $derived(view.blocks.filter(({ stands }) => !stands))
    let tray = $derived(view.blocks.filter(({ stands }) => stands === 'tray'))
    let lineAlone = $derived(
        !layout.phone &&
            main.every(({ kind }) => kind === 'hand-line') &&
            tray.length === 1 &&
            tray[0].kind === 'line'
    )

    function sendsFrom(
        list: readonly ActionBlock[],
        index: number
    ): Extract<ActionBlock, { kind: 'primary' }>[] {
        const sends: Extract<ActionBlock, { kind: 'primary' }>[] = []
        for (const block of list.slice(index)) {
            if (block.kind !== 'primary') {
                break
            }
            sends.push(block)
        }
        return sends
    }
</script>

{#snippet blockView(block: ActionBlock, index: number, list: readonly ActionBlock[])}
    <!-- Its room is kept, so no board refits. -->
    {#if block.spent}
        <div class="invisible contents">
            {@render blockContent(block, index, list)}
        </div>
    {:else}
        {@render blockContent(block, index, list)}
    {/if}
{/snippet}

{#snippet blockContent(block: ActionBlock, index: number, list: readonly ActionBlock[])}
    {#if block.kind === 'line'}
        {#if block.role !== 'spoken'}
            <p class={LineClasses[block.role]} {...dataOf(block.role)}>
                {#if block.lead}{`${block.lead} · `}{/if}<span>{block.text}</span>
            </p>
        {/if}
    {:else if block.kind === 'hand-line'}
        {@render handLine(block.card ?? 'The card')}
    {:else if block.kind === 'backs'}
        <WritBacks count={block.count} />
    {:else if block.kind === 'called-game'}
        <CalledGameEnding class="w-full text-feudum-text" />
    {:else if block.kind === 'rows'}
        <div
            class="flex flex-wrap items-center {block.line ? 'w-full' : ''} {block.rows.every(
                ({ art }) => art?.kind === 'die'
            )
                ? 'gap-4 max-sm:gap-1'
                : 'gap-1'}"
            data-rows={block.name}
        >
            {#if block.heading}
                <span class="text-xs uppercase tracking-wide text-feudum-text-muted"
                    >{block.heading}</span
                >
            {/if}
            {#each block.rows as row (row.choice.label)}
                <RowChoice {row} {pointer} />
            {/each}
        </div>
    {:else if block.kind === 'primary' && list[index - 1]?.kind !== 'primary'}
        <div
            class="pinned sends flex flex-wrap gap-2 max-sm:min-w-0 max-sm:flex-[1_1_8rem] max-sm:gap-1"
        >
            {#each sendsFrom(list, index) as send, at (at)}
                <PrimaryButton block={send} />
            {/each}
        </div>
    {/if}
{/snippet}

{#snippet stageLine(block: Extract<ActionBlock, { kind: 'line' }>, card: string)}
    {#if layout.phone}
        <p class="stage-line w-full text-feudum-text" data-tray-line>
            <span class="font-semibold text-feudum-accent">{card}:</span>
            <span data-flow-line>{block.text}</span>
        </p>
    {:else}
        <p class={LineClasses.flow} data-flow-line data-tray-line>{block.text}</p>
    {/if}
{/snippet}

{#snippet handLine(label: string)}
    {#if tray.length > 0}
        <div
            class="flex w-full flex-wrap items-start gap-1.5 max-sm:mb-2 max-sm:gap-1"
            data-hand-line
        >
            {@render handLineContent(label)}
        </div>
    {/if}
{/snippet}

{#snippet handLineContent(label: string)}
    {#if tray.length > 0}
        <div
            class="tray flex flex-wrap items-center gap-2 max-sm:gap-1"
            class:line-alone={lineAlone}
            role="group"
            aria-label="{label}: what the card does"
            data-card-tray={label}
        >
            {#each tray as inner, index (index)}
                {#if inner.kind === 'line' && inner.role === 'flow'}
                    {@render stageLine(inner, label)}
                {:else}
                    {@render blockView(inner, index, tray)}
                {/if}
            {/each}
        </div>
    {/if}
{/snippet}

<div
    class="flex flex-wrap items-center gap-2 px-3 py-2 text-sm text-feudum-text max-sm:gap-1 max-sm:px-1 max-sm:py-1"
    data-action-panel
>
    {#each main as block, index (index)}
        {@render blockView(block, index, main)}
    {/each}
</div>

<style>
    .tray {
        position: relative;
        flex: 0 1 auto;
        max-width: 36rem;
    }

    .line-alone {
        margin-block: -12px -8px;
        line-height: 20px;
    }

    @media (width < 40rem), (max-height: 520px) and (orientation: landscape) {
        .pinned {
            position: sticky;
            bottom: 0;
            background-color: var(--feudum-surface-raised);
        }

        .sends > :global([data-primary]) {
            flex: 1 1 auto;
            width: auto;
        }

        .tray {
            order: 1;
            flex-basis: 100%;
            max-width: none;
            margin-top: 0.5rem;
        }

        .tray :global([data-preview]) {
            display: none;
        }

        .stage-line {
            font-size: 0.6875rem;
            line-height: 1rem;
        }
    }
</style>
