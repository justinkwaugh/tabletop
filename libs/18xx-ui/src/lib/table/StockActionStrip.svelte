<script lang="ts">
    import type { EighteenXXSessionView } from '../session/eighteenXXSession.svelte.js'
    import {
        stockActionLabels,
        type StockAction,
        type StockMenuOption
    } from '../stock/stockActionSelection.js'
    import SlidingToggle from './SlidingToggle.svelte'
    import { stockStripLayout } from './stockStripLayout.js'
    let {
        session,
        additionalActions = [],
        readOnly = false
    }: {
        session: EighteenXXSessionView
        additionalActions?: readonly StockMenuOption[]
        readOnly?: boolean
    } = $props()
    const disabled = $derived(
        readOnly ||
            session.busy ||
            session.updatingVisibleState ||
            session.isViewingHistory ||
            !session.myPlayer ||
            !session.gameState.activePlayerIds.includes(session.myPlayer.id)
    )
    const roundMenus = $derived<StockAction[]>([
        'buy',
        'sell',
        ...(session.stock.canStartCompanies ? ['start' as const] : []),
        ...(session.stock.canAuctionCompanies ? ['auction' as const] : []),
        ...(session.privates.hasExchanges ? ['exchange' as const] : []),
        ...(session.stock.sellsPrivates ? ['privates' as const] : [])
    ])
    type StripPill = Omit<StockMenuOption, 'onSelect'> & Partial<Pick<StockMenuOption, 'onSelect'>>
    const selections = $derived<StripPill[]>(
        readOnly
            ? roundMenus.map((menu) => ({ label: stockActionLabels[menu] }))
            : [
                  ...session.stock.availableMenus.map(({ menu, buyer }) => ({
                      label: stockActionLabels[menu],
                      selected: session.stock.openMenu === menu,
                      onSelect: () => session.stock.chooseMenu(menu, buyer)
                  })),
                  ...additionalActions
              ]
    )
    let stripWidth = $state(0)
    let turnActionWidth = $state(0)
    let labelsWidth = $state(0)
    let preferredPadding = $state(22)
    const layout = $derived(
        stockStripLayout({
            stripWidth,
            labelsWidth,
            turnActionWidth,
            count: selections.length,
            preferredPadding
        })
    )

    function measureLabels(element: HTMLElement) {
        const labels = [...element.querySelectorAll('button span')]
        const measure = () => {
            labelsWidth = labels.reduce(
                (total, label) => total + label.getBoundingClientRect().width,
                0
            )
            preferredPadding = parseFloat(
                getComputedStyle(element).getPropertyValue('--preferred-padding')
            )
        }
        const observer = new ResizeObserver(measure)
        observer.observe(element)
        for (const label of labels) observer.observe(label)
        measure()
        return () => observer.disconnect()
    }
    const selectedIndex = $derived(selections.findIndex((selection) => selection.selected))
</script>

{#if session.gameState.machineState === 'StockRound' && !session.gameState.result}
    <nav
        aria-label="Stock actions"
        bind:clientWidth={stripWidth}
        class:beside={layout.arrangement === 'beside'}
        class:stacked={layout.arrangement === 'stacked'}
    >
        {#if selections.length}<div
                class="selections"
                style:--pill-padding={`${layout.padding}px`}
                {@attach (node) => {
                    selections
                    return measureLabels(node)
                }}
            >
                <SlidingToggle count={selections.length} {selectedIndex}>
                    {#each selections as selection (selection.label)}<button
                            {disabled}
                            aria-pressed={selection.selected ?? false}
                            onclick={selection.onSelect}><span>{selection.label}</span></button
                        >{/each}
                </SlidingToggle>
            </div>{/if}
        <div class="turn-action" bind:offsetWidth={turnActionWidth}>
            {#if !readOnly && session.validActionTypes.includes('FinishStockTurn')}
                <button class="commit" {disabled} onclick={() => session.stock.finishTurn()}
                    >{session.gameState.stockRound.turn.acted ? 'End turn' : 'Pass'}</button
                >
            {/if}
        </div>
    </nav>
{/if}

<style>
    nav {
        position: sticky;
        top: 0;
        z-index: 10;
        display: grid;
        grid-template-columns: minmax(0, 1fr) max-content minmax(0, 1fr);
        align-items: center;
        min-width: 0;
        flex: none;
        padding-block: 6px;
        background: var(--rail-table-background, #18212b);
        border-bottom: 1px solid var(--rail-border, #cbbcad);
    }
    .selections {
        --preferred-padding: 22;
        grid-column: 2;
        /* Overflowing to the right only, so the first choice is never cut off. */
        justify-self: safe center;
        width: max-content;
        min-width: 0;
    }
    button {
        position: relative;
        border: 0;
        padding: 4px clamp(10px, 2vw, 22px);
        border-radius: 999px;
        background: transparent;
        color: var(--rail-muted, #7f8e9e);
        font: inherit;
        font-size: 12px;
        line-height: 16px;
        text-transform: uppercase;
        letter-spacing: 0.06em;
        white-space: nowrap;
        cursor: pointer;
        transition: color 180ms ease;
    }
    .selections button {
        padding-inline: var(--pill-padding);
    }
    .selections button:hover:not(:disabled) {
        color: var(--rail-text, #e3e9ef);
    }
    .selections button[aria-pressed='true'] {
        color: #ffffff;
        font-weight: 600;
    }
    .turn-action {
        grid-column: 3;
        justify-self: end;
        display: flex;
    }
    nav.beside {
        grid-template-columns: minmax(0, 1fr) max-content;
    }
    .beside .selections {
        grid-column: 1;
    }
    .beside .turn-action {
        grid-column: 2;
    }
    nav.stacked {
        grid-template-columns: minmax(0, 1fr);
        row-gap: 6px;
    }
    .stacked .selections,
    .stacked .turn-action {
        grid-column: 1;
    }
    button.commit {
        margin: 0 8px;
        border-radius: 6px;
        background: var(--rail-solid, #40576b);
        color: var(--rail-solid-text, #ffffff);
        font-weight: 600;
    }
    button.commit:hover:not(:disabled) {
        background: var(--rail-surface-selected, #3a4c5e);
    }
    @media (max-width: 600px) {
        .selections {
            --preferred-padding: 8;
        }
        button {
            padding-inline: 8px;
            font-size: 11px;
        }
        button.commit {
            margin-inline: 3px;
        }
    }
    @media (prefers-reduced-motion: reduce) {
        button {
            transition: none;
        }
    }
    button:disabled {
        opacity: 0.45;
        cursor: default;
    }
    button:focus-visible {
        outline: 2px solid var(--rail-focus, #b8cddd);
        outline-offset: 1px;
    }
</style>
