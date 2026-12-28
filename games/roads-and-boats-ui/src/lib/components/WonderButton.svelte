<script lang="ts">
    import { LAST_BRICK, ROW_POINTS, wonderScores } from '@tabletop/roads-and-boats'
    import { wonderMark } from '$lib/images/art.js'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import { keepsOwnEvents } from './ownEvents.js'
    import Icon from './ui/Icon.svelte'
    import Name from './ui/Name.svelte'
    import WonderBoard from './WonderBoard.svelte'

    const session = getGameSession()
    const id = $props.id()
    let isOpen = $state(false)

    const { wonder, players, firstBrickCost } = $derived(session.gameState)
    const all = $derived(LAST_BRICK[players.length])
    const rows = $derived(wonderScores(session.gameState))
    const laid = $derived(
        players.map(({ playerId }) => ({
            playerId,
            bricks: wonder.filter((owner) => owner === playerId).length,
            points: rows.reduce((sum, { points }) => sum + points[playerId], 0)
        }))
    )
</script>

<button
    type="button"
    class="opener"
    popovertarget={id}
    aria-label="The wonder, {wonder.length} of {all} bricks"
    ><img src={wonderMark} alt="" /><b>{wonder.length}<small>/{all}</small></b></button
>
<div
    {id}
    popover="auto"
    class="board"
    onbeforetoggle={({ newState }) => (isOpen = newState === 'open')}
    {@attach keepsOwnEvents}
>
    {#if isOpen}<div class="whole"><WonderBoard /></div>{/if}
    <div class="laid">
        {#each laid as { playerId, bricks, points } (playerId)}
            <span
                ><Name {playerId} />
                {bricks}
                {bricks === 1 ? 'brick' : 'bricks'},
                <b>{points}</b>
                {points === 1 ? 'point' : 'points'}</span
            >
        {/each}
    </div>
    <p>
        Your first brick each turn costs {firstBrickCost}
        {firstBrickCost === 1 ? 'good' : 'goods'}, and each one after that costs 1 more than the
        last. Each row is worth
        {ROW_POINTS} points, divided among the players by how many of its bricks they laid. White bricks
        are neutral.
    </p>
    <button type="button" class="rb-button" popovertarget={id} aria-label="Close the wonder"
        ><Icon name="close" size={18} /></button
    >
</div>

<style>
    .opener {
        display: flex;
        align-items: center;
        gap: 9px;
        height: 40px;
        padding: 0 9px 0 5px;
        border: 2px solid var(--rb-ink);
        border-radius: 4px;
        color: var(--rb-ink);
        background: var(--rb-board);
        touch-action: manipulation;
    }

    .opener img {
        width: 29px;
        height: 29px;
        padding: 4px;
        object-fit: contain;
        background: var(--rb-ink);
    }

    .opener b,
    .laid b {
        font: 900 20px/1 var(--rb-cut);
    }

    small {
        font-size: 15px;
        color: var(--rb-quiet);
    }

    .board {
        position: fixed;
        width: min(94vw, 400px);
        max-height: 94dvh;
        margin: auto;
        padding: 0;
        overflow: hidden auto;
        border: 2.5px solid var(--rb-ink);
        border-radius: 5px;
        font-size: 16px;
        color: var(--rb-ink);
        background: var(--rb-paper);
    }

    .board::backdrop {
        background: rgb(29 23 19 / 62%);
    }

    .whole {
        aspect-ratio: 1160 / 1262;
    }

    .laid {
        display: flex;
        flex-wrap: wrap;
        gap: 6px 14px;
        padding: 11px 12px 3px;
        border-top: 2.5px solid var(--rb-ink);
    }

    .laid span {
        display: flex;
        align-items: center;
        gap: 6px;
        min-width: 0;
        max-width: 100%;
        font-weight: 700;
    }

    p {
        margin: 0;
        padding: 5px 12px 12px;
        line-height: 1.2;
    }

    .rb-button {
        position: absolute;
        top: 8px;
        right: 8px;
        width: 44px;
        padding: 0;
    }
</style>
