<script lang="ts">
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'

    let { right = false }: { right?: boolean } = $props()

    const session = getGameSession()
    const { take } = $derived(session)
</script>

<div class="edge" class:right class:compact={session.layout.compact} aria-hidden="true">
    {#if !session.layout.compact}
        <span>{right ? 'Cannes 35' : 'Splotter safety film'}</span>
        <span>▸ {take}</span>
        <span>▸ {take}A</span>
    {/if}
</div>

<style>
    .edge {
        display: flex;
        grid-area: left;
        gap: 110px;
        min-height: 0;
        padding: 34px 3px 0 0;
        overflow: hidden;
        font: 400 12px/1 var(--cn-ticket);
        letter-spacing: 0.1em;
        text-transform: uppercase;
        white-space: nowrap;
        color: var(--cn-edge-print);
        background: repeating-linear-gradient(
                #0000 0 14px,
                var(--cn-hole) 14px 36px,
                #0000 36px 48px
            )
            22% -26px / 23px 100% repeat-y;
        writing-mode: vertical-rl;
    }

    .right {
        grid-area: right;
        align-content: flex-start;
        justify-content: flex-end;
        padding: 0 31px 34px 0;
        background-position: 78% -26px;
    }

    .edge.compact {
        background: repeating-linear-gradient(#0000 0 6px, var(--cn-hole) 6px 18px, #0000 18px 25px)
            50% -9px / 8px 100% repeat-y;
    }
</style>
