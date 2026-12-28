<script lang="ts">
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'

    const session = getGameSession()
</script>

<button
    type="button"
    class="rb-button"
    aria-haspopup="dialog"
    aria-label="Player aid"
    onclick={() => (session.isAidOpen = true)}
    ><span class="long">Player aid</span><span class="short">?</span></button
>

<style>
    button {
        margin-left: 5px;
        white-space: nowrap;
    }

    .long {
        display: none;
    }

    .short {
        width: 18px;
        font: 900 24px/1 var(--rb-cut);
    }

    @container game (width >= 1000px) {
        .long {
            display: inline;
        }

        .short {
            display: none;
        }
    }
</style>
