<script lang="ts">
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import PlayerCard from './PlayerCard.svelte'

    const session = getGameSession()
</script>

<div class="tab">
    <div class="players" style:--players={session.gameState.players.length}>
        {#each session.gameState.players as playerState (playerState.playerId)}
            <PlayerCard {playerState} />
        {/each}
    </div>
</div>

<style>
    .tab {
        container-type: size;
        height: 100%;
    }

    /* Room at the sides and top for the figures and the light round each plot; the beds as deep as
       lets every plot show, each 51 px deeper than its bed. */
    .players {
        --above: 24px;
        --below: 12px;
        --between: 22px;
        --bed: clamp(
            50px,
            calc(
                (100cqh - var(--above) - var(--below) + var(--between)) / var(--players) - 51px -
                    var(--between)
            ),
            78px
        );
        display: flex;
        flex-direction: column;
        gap: var(--between);
        padding: var(--above) 16px var(--below) 22px;
    }
</style>
