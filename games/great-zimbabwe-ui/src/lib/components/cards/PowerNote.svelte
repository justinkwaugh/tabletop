<script lang="ts">
    import type { PowerNote } from '$lib/utils/powers.js'

    let { note, small = false }: { note: PowerNote; small?: boolean } = $props()
</script>

<span class="power" class:small data-testid="gz-power-{note.key}">
    <img src={note.art} alt={note.text === '' ? note.name : ''} />
    {#if note.text !== ''}
        <span class="says"><b class="gz-display">{note.name}</b> {note.text}</span>
    {/if}
</span>

<style>
    .power {
        display: inline-flex;
        align-items: center;
        gap: 6px;
        min-width: 0;
        text-align: left;
        vertical-align: middle;
    }
    img {
        flex: none;
        height: 26px;
        width: auto;
        border-radius: 2px;
    }
    .says {
        font-size: 12.5px;
        line-height: 1.2;
    }
    .small {
        gap: 4px;
    }
    .small img {
        height: 20px;
    }
    .small .says {
        font-size: inherit;
        line-height: inherit;
    }
    .small b {
        font-size: inherit;
    }
    b {
        font-size: 14px;
        font-weight: 700;
        color: var(--gz-ochre);
    }
</style>
