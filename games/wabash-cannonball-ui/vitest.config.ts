import { fileURLToPath } from 'node:url'
import { svelte } from '@sveltejs/vite-plugin-svelte'
import { defineProject, mergeConfig } from 'vitest/config'
import { VitestConfig, projectRoot } from '@tabletop/vitest-config'

// Unit tests use the plain Svelte plugin rather than sveltekit(): SvelteKit resets Vite's root
// to the working directory, which breaks this project when Vitest runs from the repo root.
// The session's rune classes only react when compiled for the client.
export default defineProject(
    mergeConfig(VitestConfig, {
        root: projectRoot(import.meta.url),
        plugins: [svelte({ hot: false })],
        resolve: {
            conditions: ['browser'],
            alias: { $lib: fileURLToPath(new URL('./src/lib', import.meta.url)) }
        },
        test: {
            // The palette spec reads the title's tokens from app.css as raw text.
            css: { include: [/app\.css/] },
            environment: fileURLToPath(
                new URL('../../config/config-vitest/clientRunesEnvironment.ts', import.meta.url)
            )
        }
    })
)
