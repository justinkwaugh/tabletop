<script lang="ts">
    import { Canvas } from '@threlte/core'
    import Scene from './Scene.svelte'
    import Renderer from './Renderer.svelte'
    import { setContext } from 'svelte'
    import { Effects } from '$lib/model/Effects.svelte'
    import WebGL from 'three/addons/capabilities/WebGL.js'

    setContext('effects', new Effects())

    const webGL2Available = WebGL.isWebGL2Available()
</script>

<div class="relative w-full h-full">
    {#if webGL2Available}
        <Canvas renderMode="on-demand" autoRender={false}>
            <Renderer />
            <Scene />
        </Canvas>
    {:else}
        <div class="flex h-full items-center justify-center p-4">
            <div
                class="max-w-md rounded-lg border border-gray-500 bg-gray-800 p-4 text-center text-gray-200"
            >
                <p class="mb-2 text-lg">This game needs WebGL, which your browser can't use.</p>
                <p>
                    Turn on hardware or graphics acceleration in your browser's settings, then
                    reload the page.
                </p>
            </div>
        </div>
    {/if}
</div>
