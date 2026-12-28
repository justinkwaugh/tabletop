<script lang="ts">
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import Icon from './ui/Icon.svelte'

    // On a phone fingers zoom, so only what they cannot do has a button.
    let { onfull, onwhole }: { onfull: () => void; onwhole: () => void } = $props()

    const session = getGameSession()
</script>

<div class="controls">
    <button
        type="button"
        aria-label={session.mapFills ? 'Leave full screen' : 'Fill the screen'}
        onclick={onfull}><Icon name={session.mapFills ? 'shrink' : 'full'} size={21} /></button
    >
    <button type="button" aria-label="The whole map" onclick={onwhole}
        ><Icon name="whole" size={21} /></button
    >
    <button
        type="button"
        class="aid"
        aria-haspopup="dialog"
        aria-label="Player aid"
        onclick={() => (session.isAidOpen = true)}>?</button
    >
</div>

<style>
    .controls {
        display: flex;
        border: 2px solid var(--rb-ink);
        border-radius: 4px;
        overflow: hidden;
        color: var(--rb-ink);
        background: var(--rb-board);
    }

    button {
        display: grid;
        place-items: center;
        width: 40px;
        height: 36px;
        touch-action: manipulation;
    }

    .aid {
        font: 900 23px/1 var(--rb-cut);
    }

    button + button {
        border-left: 2px solid var(--rb-ink);
    }

    button:focus-visible {
        outline: 3px solid var(--rb-quiet);
        outline-offset: -4px;
    }
</style>
