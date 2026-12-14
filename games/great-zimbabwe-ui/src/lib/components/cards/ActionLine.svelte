<script lang="ts">
    import type { GameAction } from '@tabletop/common'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import {
        PlayerForm,
        actionStory,
        list,
        stepStory,
        type StoryPart
    } from '$lib/utils/describe.js'
    import { actionNotes } from '$lib/utils/powers.js'
    import PowerNote from './PowerNote.svelte'
    import StoryParts from './StoryParts.svelte'
    import StoryPicture from './StoryPicture.svelte'

    // `named` leads the line with whose action it was; without it the line opens on the deed.
    let {
        action,
        named = true,
        tellsTurnEnd = false
    }: { action: GameAction; named?: boolean; tellsTurnEnd?: boolean } = $props()

    const session = getGameSession()
    const story = $derived(tellsTurnEnd ? stepStory(action) : actionStory(action))
    const notes = $derived(actionNotes(action, session.viewer))
    const subject: StoryPart[] = $derived(
        named && story?.playerId !== undefined
            ? [{ kind: 'player', playerId: story.playerId, form: PlayerForm.Named }]
            : []
    )
    const shares = $derived(
        list(
            (story?.shares ?? []).map(
                (share) => `${session.nameOf(share.playerId)} ${share.cattle}`
            )
        )
    )
</script>

{#if story}
    {#if story.lead}<span class="lead"><StoryPicture picture={story.lead} cardHeightPx={24} /></span
        >{/if}
    <span
        ><StoryParts parts={[...subject, ...story.parts]} opening={!named} />{#if shares !== ''}:
            {shares}{/if}</span
    >
    {#each story.details as row, index (index)}
        <span class="then">· <StoryParts parts={row} opening /></span>
    {/each}
    {#each notes as note (note.key)}
        <span class="by"><PowerNote {note} small /></span>
    {/each}
{/if}

<style>
    .lead {
        margin-right: 5px;
    }
    .by {
        margin-left: 4px;
        white-space: nowrap;
    }
</style>
