<script lang="ts">
    import './titleActions.css'
    import type { Session1839 } from './session.svelte.js'
    let { session }: { session: Session1839 } = $props()
    /** Leaving the game is offered at any time, below whatever else the panel shows (§9). */
    const offered = $derived(session.canConcede)
</script>

{#if session.confirmingConcession}
    <section class="title-panel" aria-label="Concede">
        <span>Concede and leave the game with a score of {session.presentation.money(0)}?</span>
        <p class="note">
            Your privates close, the companies you direct are nationalized, your other shares go to
            the Bank Pool, and trains leave the supply. The others play on.
        </p>
        <div class="choices">
            <button
                class="choice"
                disabled={!session.canChooseAction}
                onclick={() => void session.concede()}>Concede</button
            >
        </div>
    </section>
{:else if offered}
    <div class="title-panel" role="group" aria-label="Leave the game">
        <button class="quiet" onclick={() => session.chooseConcession()}>Concede…</button>
    </div>
{/if}
