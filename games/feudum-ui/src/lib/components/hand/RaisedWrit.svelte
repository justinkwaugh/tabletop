<script lang="ts">
    import Enlargeable from '$lib/components/table/Enlargeable.svelte'
    import CostTab from '$lib/components/panel/CostTab.svelte'
    import UnderDeck from '$lib/components/pieces/UnderDeck.svelte'
    import WritFace from '$lib/components/pieces/WritFace.svelte'
    import {
        DiscardRoom,
        DiscardTab,
        MatTarget,
        partRect,
        RaisedSizes,
        sidePress,
        tabTops,
        writHeight,
        type RaisedSize
    } from '$lib/model/matLayout.js'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import { OwnHandSet } from '$lib/model/tableLayers.svelte.js'
    import type { MatHalf, RaisedWrit } from '$lib/model/writMat.js'

    /** R-4.3.3 */
    let {
        raised,
        size,
        phone,
        alone,
        tabInRow = false
    }: {
        raised: RaisedWrit
        size: RaisedSize
        phone: boolean
        alone?: 'sides' | 'column'
        tabInRow?: boolean
    } = $props()

    const gameSession = getGameSession()

    let card: HTMLElement | undefined = $state.raw(undefined)

    let height = $derived(writHeight(size.raised))
    let inColumn = $derived(alone === 'column')
    let width = $derived(size.raised + (inColumn ? 0 : size.column * 2))
    let cardLeft = $derived(inColumn ? 0 : size.column)
    let beside = $derived(inColumn ? size.column : alone ? DiscardRoom : 0)
    let sides = $derived(
        (['left', 'right'] as const).map((side) => ({
            side,
            halves: raised.halves.filter((half) => half.side === side)
        }))
    )
    let paint = $derived(gameSession.paintOf(gameSession.myPlayerId ?? ''))

    function press(action: (() => void) | undefined) {
        if (action) {
            void gameSession.pressDraftChoice({ press: action })
        }
    }
</script>

{#snippet tab(half: MatHalf)}
    <CostTab
        costs={half.costs}
        gives={half.gives}
        {paint}
        side
        stacked={phone || size === RaisedSizes.slim}
        lit={half.press !== undefined}
    />
{/snippet}

{#snippet tabAlone(half: MatHalf, side: MatHalf['side'], top?: number)}
    {#if half.press}
        <button
            type="button"
            class="tab-alone {side}"
            class:in-column={top === undefined}
            style:top={top === undefined ? undefined : `${top}px`}
            style:width="{size.column}px"
            style:min-height="{MatTarget}px"
            style:height={top === undefined ? undefined : `${MatTarget}px`}
            aria-label={half.label}
            aria-pressed={half.picked}
            data-mat-half={half.key}
            onclick={() => press(half.press)}
        >
            {@render tab(half)}
        </button>
    {:else}
        <div
            class="tab-alone {side} dark"
            class:in-column={top === undefined}
            style:top={top === undefined ? undefined : `${top}px`}
            style:width="{size.column}px"
            style:min-height="{MatTarget}px"
            style:height={top === undefined ? undefined : `${MatTarget}px`}
            data-mat-half-short={half.key}
        >
            {@render tab(half)}
        </div>
    {/if}
{/snippet}

{#snippet lens()}
    <div class="lens" class:beneath={alone === 'sides'} class:beside={!alone && !tabInRow}>
        <Enlargeable
            tag="div"
            label={raised.label}
            among={OwnHandSet}
            key={raised.writId}
            place={() => card}
            face={() => ({ kind: 'writ', faceShown: true, writId: raised.writId })}
        >
            <svg viewBox="0 0 16 16" width="22" height="22" aria-hidden="true">
                <circle cx="7" cy="7" r="4.5" fill="none" stroke="currentColor" stroke-width="1.6"
                ></circle>
                <line x1="10.4" y1="10.4" x2="14" y2="14" stroke="currentColor" stroke-width="1.6"
                ></line>
            </svg>
        </Enlargeable>
    </div>
{/snippet}

{#snippet discard()}
    <div class="under">
        {#if raised.under && !tabInRow}
            <button
                type="button"
                class="discard"
                class:round={alone !== undefined}
                aria-label="Put {raised.label} under the deck"
                data-under-deck={raised.writId}
                onclick={() => press(raised.under)}
            >
                <UnderDeck width={alone ? 16 : 22} />
            </button>
        {/if}
        {@render lens()}
    </div>
{/snippet}

<div
    class="raised"
    class:alone={alone !== undefined}
    style:width="{width + beside}px"
    style:height="{height + (alone ? 0 : DiscardRoom)}px"
    style:--discard-width="{DiscardTab.width}px"
    style:--discard-height="{DiscardTab.height}px"
    role="group"
    aria-label={raised.label}
    data-raised-writ={raised.writId}
>
    <div class="card-row" style:width="{width}px" style:height="{height}px">
        <div
            class="card"
            style:left="{cardLeft}px"
            style:width="{size.raised}px"
            style:height="{height}px"
            data-raised-card
            bind:this={card}
        >
            <WritFace faceShown writId={raised.writId} width={size.raised} />
            <button
                type="button"
                class="again"
                aria-label="Put {raised.label} back"
                data-raised-face
                onclick={() => press(raised.lower)}
            ></button>
            {#each raised.halves as half (half.key)}
                {@const part = partRect(half.box, size)}
                <span
                    class="half"
                    class:picked={half.picked || half.awaited}
                    style:left="{part.left - size.column}px"
                    style:top="{part.top}px"
                    style:width="{part.width}px"
                    style:height="{part.height}px"
                    aria-hidden="true"
                    data-half-drawn={half.key}
                ></span>
            {/each}
        </div>
        {#each inColumn ? [] : sides as { side, halves } (side)}
            {#if halves.length === 1}
                {@const half = halves[0]}
                {@const area = sidePress(half, size)}
                {#if half.press}
                    <button
                        type="button"
                        class="side-press {side}"
                        style:left="{area.left}px"
                        style:top="{area.top}px"
                        style:width="{area.width}px"
                        style:height="{area.height}px"
                        style:--column="{size.column}px"
                        aria-label={half.label}
                        aria-pressed={half.picked}
                        data-mat-half={half.key}
                        onclick={() => press(half.press)}
                    >
                        <span class="tab-at">{@render tab(half)}</span>
                    </button>
                {:else}
                    <div
                        class="side-press {side} dark"
                        style:left="{area.left}px"
                        style:top="{area.top}px"
                        style:width="{area.width}px"
                        style:height="{area.height}px"
                        style:--column="{size.column}px"
                        data-mat-half-short={half.key}
                    >
                        <span class="tab-at">{@render tab(half)}</span>
                    </div>
                {/if}
            {:else}
                {@const tops = tabTops(halves, size)}
                {#each halves as half, index (half.key)}
                    {@render tabAlone(half, side, tops[index])}
                {/each}
            {/if}
        {/each}
    </div>
    {#if inColumn}
        <div class="column" style:width="{size.column}px" data-raised-column>
            {#each raised.halves as half (half.key)}
                {@render tabAlone(half, 'right')}
            {/each}
            {@render discard()}
        </div>
    {:else}
        {@render discard()}
    {/if}
</div>

<style>
    .raised {
        position: relative;
        display: flex;
        flex-direction: column;
        align-items: center;
        pointer-events: none;
    }

    .raised.alone {
        flex-direction: row;
        align-items: center;
    }

    .card-row {
        position: relative;
        flex-shrink: 0;
    }

    .card {
        position: absolute;
        top: 0;
        border-radius: 8px;
        box-shadow:
            0 0 0 3px var(--feudum-accent),
            0 0 0 7px color-mix(in srgb, var(--feudum-accent) 35%, transparent);
        line-height: 0;
    }

    /* R-4.4.2 */
    .half {
        position: absolute;
        border: 2px solid var(--feudum-accent);
        border-radius: 6px;
        pointer-events: none;
        background-color: color-mix(in srgb, var(--feudum-accent) 14%, transparent);
    }

    .half.picked {
        border-color: var(--feudum-accent-light);
        box-shadow: 0 0 0 2px var(--feudum-accent);
    }

    .side-press,
    .tab-alone {
        position: absolute;
        display: flex;
        align-items: center;
        padding: 0;
        border: 0;
        background: none;
        pointer-events: auto;
    }

    .side-press.right {
        justify-content: flex-end;
    }

    .dark,
    .tab-alone.dark {
        pointer-events: none;
    }

    .tab-at {
        display: flex;
        width: var(--column);
        justify-content: center;
        padding-inline: 2px;
    }

    .tab-alone {
        justify-content: center;
    }

    .tab-alone.left {
        left: 0;
    }

    .tab-alone.right {
        right: 0;
    }

    .column {
        display: flex;
        flex-direction: column;
        align-items: center;
        align-self: flex-end;
    }

    .tab-alone.in-column {
        position: static;
    }

    .again {
        position: absolute;
        inset: 0;
        padding: 0;
        border: 0;
        border-radius: 8px;
        background: none;
        pointer-events: auto;
    }

    .discard {
        display: flex;
        min-width: var(--discard-width);
        height: var(--discard-height);
        flex-shrink: 0;
        align-items: center;
        justify-content: center;
        margin-top: 8px;
        padding: 0 8px;
        border: 2px solid var(--feudum-accent);
        border-radius: 10px;
        background-color: var(--feudum-surface-raised);
        box-shadow: 0 0 0 3px var(--feudum-halo);
        color: var(--feudum-text);
        line-height: 0;
        pointer-events: auto;
    }

    .discard.round {
        width: var(--discard-height);
        min-width: 0;
        margin: 0 0 0 8px;
        padding: 0;
        border-radius: 50%;
    }

    .column .discard.round {
        margin: 4px 0 0;
    }

    .discard.round :global(.under-deck) {
        gap: 1px;
    }

    .under {
        position: relative;
        display: flex;
        flex-shrink: 0;
    }

    .lens {
        pointer-events: auto;
    }

    .lens.beside {
        position: absolute;
        bottom: 0;
        left: calc(100% + 8px);
    }

    .lens.beneath {
        position: absolute;
        top: calc(100% + 8px);
        left: 8px;
    }

    .raised:not(.alone) .lens:not(.beside) {
        margin-top: 8px;
    }

    .column .under {
        padding-left: 4px;
    }

    .column .lens {
        margin: 4px 0 0 4px;
    }

    .lens :global([data-enlarge]) {
        display: flex;
        width: var(--discard-height);
        height: var(--discard-height);
        align-items: center;
        justify-content: center;
        border: 1px solid var(--feudum-frame);
        border-radius: 50%;
        background-color: var(--feudum-surface-raised);
        color: var(--feudum-text);
    }
</style>
