<script lang="ts">
    import PlayedCards from '$lib/components/table/PlayedCards.svelte'
    import { CardPeek, HandCardWidth, KeepChips, SlotGap } from '$lib/model/playedSlot.js'
    import { PhoneLayout } from '$lib/model/phoneLayout.svelte.js'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import {
        BesideBoardRoom,
        BesideCard,
        PlayedRoom,
        sidewaysCardWidth
    } from '$lib/utils/handLayout.js'

    let {
        covered = false,
        besideBoard = false,
        peeks = false,
        lapped = false,
        besideRound = false,
        column
    }: {
        covered?: boolean
        besideBoard?: boolean
        /** R-3.15 */
        peeks?: boolean
        /** R-3.3 */
        lapped?: boolean
        /** R-3.15 */
        besideRound?: boolean
        /** In px. */
        column?: number
    } = $props()

    const gameSession = getGameSession()
    const glide = gameSession.cardGlide
    const layout = new PhoneLayout()

    let slot = $derived(gameSession.tableSlot)
    let cardWidth = $derived(layout.sideways ? sidewaysCardWidth(column) : HandCardWidth)
    let peek = $derived(layout.phone || peeks ? CardPeek : undefined)
    let beside = $derived(layout.sideways && !besideBoard)
</script>

{#if slot}
    {@const paint = gameSession.paintOf(slot.playerId)}
    <div
        class="in-hand"
        class:sideways={layout.sideways}
        class:beside-board={besideBoard}
        class:beside-round={besideRound}
        class:desk={!layout.phone}
        style:--head-room="{layout.phone ? PlayedRoom.head : PlayedRoom.desk}px"
        style:--foot-room="{PlayedRoom.foot}px"
        style:--beside-head="{BesideCard.head}px"
        style:--beside-foot="{BesideCard.foot}px"
        style:--beside-room="{BesideCard.side}px"
        style:--column-head="{BesideBoardRoom.head}px"
        style:--column-foot="{BesideBoardRoom.foot}px"
        style:--column-side="{BesideBoardRoom.side}px"
        data-played-in-hand
        data-played-of={slot.playerId}
        {@attach slot.own && glide.played}
    >
        <PlayedCards
            cards={slot.cards}
            {paint}
            ring={slot.own ? undefined : paint.fill}
            width={cardWidth}
            gap={besideBoard ? SlotGap : layout.sideways ? 44 : SlotGap * 2}
            {beside}
            keepChips={KeepChips[beside ? 'sideways' : layout.phone ? 'phone' : 'desk']}
            {covered}
            {peek}
            {lapped}
            controls={slot.own ? gameSession.playedControls : undefined}
            deals={slot.own &&
                (gameSession.writFan !== undefined || gameSession.drawnWrits.dealt.length > 0)}
        />
    </div>
{/if}

<style>
    .in-hand {
        display: flex;
        flex-shrink: 0;
        align-items: center;
        justify-content: center;
        padding-block: var(--head-room) var(--foot-room);
    }

    .in-hand.desk {
        align-self: flex-start;

        --head-chip: -12px;
        --head-press: -0.5px -9px -17.5px;
        --head-gap: 0px;
        --keep-drop: 3px;
    }

    .in-hand.sideways {
        padding-block: var(--beside-head) var(--beside-foot);
        padding-inline: var(--beside-room);
    }

    .in-hand.beside-board {
        padding-block: var(--column-head) var(--column-foot);
        padding-inline: var(--column-side);
    }

    .in-hand.beside-round {
        align-self: auto;
        padding: 0;
    }
</style>
