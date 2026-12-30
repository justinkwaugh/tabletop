<script lang="ts">
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import Icon from '../ui/Icon.svelte'

    // On a phone fingers zoom, so only what they cannot do has a button.
    let {
        upright = false,
        onfull,
        onwhole
    }: { upright?: boolean; onfull: () => void; onwhole: () => void } = $props()

    const session = getGameSession()
</script>

<div class="controls" class:upright>
    <button
        type="button"
        aria-label={session.mapFills ? 'Leave full screen' : 'Fill the screen'}
        onclick={onfull}><Icon name={session.mapFills ? 'shrink' : 'full'} size={20} /></button
    >
    <button type="button" aria-label="The whole map" onclick={onwhole}
        ><Icon name="whole" size={20} /></button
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
        border-radius: 5px;
        overflow: hidden;
        color: var(--cn-light);
        background: var(--cn-film);
    }

    button {
        display: grid;
        place-items: center;
        width: 40px;
        height: 37px;
        touch-action: manipulation;
    }

    .aid {
        font: 700 21px/1 var(--cn-body);
    }

    button + button {
        border-left: 2px solid var(--cn-slate-low);
    }

    .upright {
        flex-direction: column;
    }

    .upright button + button {
        border-top: 2px solid var(--cn-slate-low);
        border-left: 0;
    }

    button:focus-visible {
        outline: 3px solid var(--cn-hole);
        outline-offset: -4px;
    }
</style>
