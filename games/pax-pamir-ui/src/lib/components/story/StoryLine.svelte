<script lang="ts">
    import type { GameAction } from '@tabletop/common'
    import { isEndTurn } from '@tabletop/pax-pamir'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import { actionStory } from '$lib/utils/describe.js'
    import StoryParts from './StoryParts.svelte'

    // One action told in a line, as in the lists of Undo and Redo and over the map in History.
    let { action, named = true }: { action: GameAction; named?: boolean } = $props()

    const session = getGameSession()
    const story = $derived(actionStory(action))
</script>

{#if story}
    <span class="line"
        >{#if named && story.playerId}<b>{session.nameOf(story.playerId)}</b>:&nbsp;{/if}<StoryParts
            row={story.main}
        /></span
    >
{:else if isEndTurn(action)}
    <span class="line"
        >{#if named}<b>{session.nameOf(action.playerId)}</b>:&nbsp;{/if}Ended the turn</span
    >
{/if}

<style>
    .line {
        line-height: 1.4;
    }
</style>
