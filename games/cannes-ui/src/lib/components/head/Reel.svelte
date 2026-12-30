<script lang="ts">
    import { Scene } from '$lib/model/session.svelte.js'
    import { getGameSession } from '$lib/model/sessionContext.svelte.js'
    import { SCENE_NAMES } from '$lib/words/sceneWords.js'

    const session = getGameSession()

    const SCENES = [Scene.Tiles, Scene.Network, Scene.Produce]
    const playing = $derived(SCENES.findIndex((scene) => scene === session.scene))
</script>

{#if playing >= 0 && !session.over}
    <ol aria-label="The turn">
        {#each SCENES as scene, index (scene)}
            <li
                class:played={index < playing}
                class:plays={index === playing}
                aria-current={index === playing ? 'step' : undefined}
            >
                {SCENE_NAMES[scene]}
            </li>
        {/each}
    </ol>
{/if}

<style>
    ol {
        display: flex;
        flex: none;
        gap: 14px;
        align-items: center;
        margin: 0;
        padding: 0 16px;
        border-right: 2px solid var(--cn-light);
        font: 400 21px/1 var(--cn-title);
        list-style: none;
    }

    li {
        position: relative;
        color: #9a9d99;
    }

    .plays {
        color: var(--cn-gold);
    }

    .played::after {
        position: absolute;
        top: 48%;
        right: -5px;
        left: -5px;
        height: 2.5px;
        border-radius: 2px;
        rotate: -2.5deg;
        background: #9a9d99;
        content: '';
    }

    @container table (width < 1000px) {
        ol {
            gap: 11px;
            padding: 0 12px;
            font-size: 18px;
        }
    }
</style>
