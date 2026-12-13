<script lang="ts">
    import CardsList from './CardsList.svelte'

    let { pane = $bindable() }: { pane?: HTMLElement } = $props()

    const sections = ['Gods', 'Specialists', 'Technologies']
    let body: HTMLElement | undefined = $state()

    function bring(section: string) {
        const start = body?.querySelector<HTMLElement>(`[data-section="${section.toLowerCase()}"]`)
        if (body && start) body.scrollTo({ top: start.offsetTop - body.offsetTop })
    }
</script>

<section bind:this={pane} class="pane" aria-label="Cards" data-testid="gz-cards" tabindex="-1">
    <h2 class="gz-display">
        {#each sections as section, index (section)}
            {#if index > 0}<span class="bar" aria-hidden="true">/</span>{/if}
            <button type="button" onclick={() => bring(section)}>{section}</button>
        {/each}
    </h2>
    <div class="gz-frieze"></div>
    <div class="body" bind:this={body}>
        <CardsList />
    </div>
</section>

<style>
    .pane {
        display: flex;
        flex-direction: column;
        flex: 1 1 auto;
        min-height: 0;
        border: 2px solid var(--gz-edge);
        border-radius: 8px;
        background: var(--gz-earth);
        color: var(--gz-bone);
        font-family: var(--gz-text);
        overflow: hidden;
    }
    .pane:focus {
        outline: none;
        border-color: var(--gz-ochre);
    }
    h2 {
        display: flex;
        align-items: baseline;
        gap: 7px;
        margin: 0;
        padding: 7px 12px 5px;
        font-size: 17px;
        white-space: nowrap;
        color: var(--gz-ochre);
    }
    h2 button {
        padding: 0;
        font: inherit;
        color: inherit;
        cursor: pointer;
    }
    .bar {
        color: var(--gz-edge);
    }
    .body {
        flex: 1 1 auto;
        min-height: 0;
        padding: 0 8px 12px;
        overflow-y: auto;
    }
</style>
