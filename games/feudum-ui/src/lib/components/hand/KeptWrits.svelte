<script lang="ts">
    import WritFace from '$lib/components/pieces/WritFace.svelte'
    import type { FanWrit } from '$lib/model/keepWritsDraft.svelte.js'
    import { matRim, writHeight, type MatSize } from '$lib/model/matLayout.js'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'

    let {
        playerId,
        writs,
        places,
        size
    }: {
        playerId: string
        writs: readonly FanWrit[]
        places: number
        size: MatSize
    } = $props()

    const gameSession = getGameSession()
    const { arrives } = gameSession.drawnWrits
</script>

{#if places > 0}
    <div
        class="kept"
        style:--writ="{size.writ}px"
        style:--writ-height="{writHeight(size.writ)}px"
        style:gap="{size.gap}px"
        style:padding={matRim(size)}
        role="group"
        aria-label="Kept writs"
        data-kept-writs
        data-kept-of={playerId}
    >
        {#each { length: places } as _, at (at)}
            {@const writ = writs.at(at)}
            <div class="place" data-kept-slot={writ ? undefined : ''}>
                {#if writ}
                    {#key writ.writId}
                        <div data-writ-offer={writ.writId} in:arrives|global={writ.writId}>
                            <button
                                type="button"
                                class="face"
                                aria-label={writ.label}
                                aria-pressed={writ.picked}
                                onclick={() => void gameSession.pressWrit(writ.writId)}
                            >
                                <WritFace faceShown writId={writ.writId} width={size.writ} />
                            </button>
                        </div>
                    {/key}
                {/if}
            </div>
        {/each}
    </div>
{/if}

<style>
    .kept {
        position: relative;
        z-index: 32;
        display: flex;
        pointer-events: none;
    }

    .place {
        width: var(--writ);
        height: var(--writ-height);
    }

    .face {
        display: block;
        padding: 0;
        border: 0;
        border-radius: 6px;
        background: none;
        line-height: 0;
        pointer-events: auto;
    }
</style>
