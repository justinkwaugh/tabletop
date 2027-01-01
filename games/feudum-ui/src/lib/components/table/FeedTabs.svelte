<script lang="ts">
    import { visualClientRect } from '@tabletop/frontend-components'
    import type { BoundingBox } from '@tabletop/common'
    import GoodToken from '$lib/components/pieces/GoodToken.svelte'
    import PawnPiece from '$lib/components/pieces/PawnPiece.svelte'
    import WineBarrel from '$lib/components/pieces/WineBarrel.svelte'
    import { isTab } from '$lib/model/askTabs.js'
    import type { FeedGround, FeedGroup } from '$lib/model/feedTabs.js'
    import type { Feed, HungryPawn } from '$lib/model/nourishDraft.svelte.js'
    import { unionOfBoxes } from '$lib/model/packedChips.js'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import AskStands from './AskStands.svelte'
    import CrossFace from './CrossFace.svelte'

    /** R-4.10.1 */
    let {
        ground,
        viewport,
        phone,
        tiles
    }: {
        ground: FeedGround
        viewport: HTMLElement
        phone: boolean
        tiles: BoundingBox | undefined
    } = $props()

    const gameSession = getGameSession()

    const Pieces = {
        desk: { good: 28, barrel: 34, cross: 26, pawn: 30 },
        phone: { good: 26, barrel: 32, cross: 26, pawn: 32 }
    } as const

    const { feedTable } = gameSession

    function coveredNow(): BoundingBox | undefined {
        // What hangs grows by the goods a tile asks of.
        void gameSession.ownPlate?.goods
        const { hung } = feedTable
        if (phone || hung.length === 0) {
            return tiles
        }
        const view = visualClientRect(viewport)
        const { x, y, ...size } = unionOfBoxes(hung.map((one) => visualClientRect(one)))
        return { x: x - view.x, y: y - view.y, ...size }
    }

    let size = $derived(Pieces[phone ? 'phone' : 'desk'])
    let pawns = $derived(
        new Map((gameSession.nourishPanel?.pawns ?? []).map((pawn) => [pawn.n, pawn]))
    )
    let paint = $derived(gameSession.paintOf(gameSession.myPlayerId ?? ''))

    const rowsOf = ({ pawns: own }: FeedGroup) => own.flatMap((n) => pawns.get(n) ?? [])
    const asks = (groups: readonly FeedGroup[]) =>
        groups.some((group) => rowsOf(group).some(({ answer }) => !answer))
</script>

{#snippet art(feed: Feed, dim: boolean)}
    {#if feed === 'food'}
        <GoodToken good="food" size={size.good} {dim} />
    {:else if feed === 'wine'}
        <WineBarrel {paint} size={size.barrel} {dim} />
    {:else}
        <CrossFace size={size.cross} {dim} />
    {/if}
{/snippet}

{#snippet ways(pawn: HungryPawn)}
    {#each pawn.ways as { feed, label, spent } (feed)}
        <button
            type="button"
            class="cell"
            aria-label={label}
            disabled={spent}
            data-feed={feed}
            onclick={() => gameSession.pressFeed(pawn.n, feed)}
        >
            {@render art(feed, spent)}
        </button>
    {/each}
{/snippet}

<AskStands
    {ground}
    {viewport}
    covered={coveredNow}
    placer={feedTable.placer}
    {asks}
    mark={(groups) => ({ 'data-feed-stand': isTab(groups) ? 'tab' : 'box' })}
>
    {#snippet rows(group, alone)}
        {#each rowsOf(group) as pawn (pawn.n)}
            {#if alone}
                <div class="row" role="group" aria-label={pawn.name} data-feed-pawn={pawn.n}>
                    {@render ways(pawn)}
                </div>
            {:else if pawn.answer}
                {@const { answer } = pawn}
                <!-- Pressed again on the map alone, so a second quick press here takes nothing
                     back. -->
                <div
                    class="row answered"
                    role="img"
                    aria-label={answer.label}
                    data-feed-pawn={pawn.n}
                    data-feed-answer={answer.feed}
                >
                    <span class="cell">
                        <PawnPiece {paint} character={pawn.character} size={size.pawn} />
                    </span>
                    {#each pawn.ways as { feed } (feed)}
                        <span class="cell">
                            {#if feed === answer.feed}{@render art(feed, false)}{/if}
                        </span>
                    {/each}
                </div>
            {:else}
                <div class="row" role="group" aria-label={pawn.name} data-feed-pawn={pawn.n}>
                    <span class="cell">
                        <PawnPiece {paint} character={pawn.character} size={size.pawn} />
                    </span>
                    {@render ways(pawn)}
                </div>
            {/if}
        {/each}
    {/snippet}
</AskStands>

<style>
    .row {
        display: flex;
        gap: var(--gap);
    }

    .cell {
        display: flex;
        flex: none;
        align-items: center;
        justify-content: center;
        width: var(--cell);
        height: var(--cell);
        border-radius: 8px;
    }

    .answered {
        border-radius: 8px;
    }

    button:not(:disabled):hover {
        background: var(--feudum-control-hover);
    }
</style>
