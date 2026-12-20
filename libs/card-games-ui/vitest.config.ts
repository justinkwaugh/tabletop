import { svelte } from '@sveltejs/vite-plugin-svelte'
import { defineProject, mergeConfig } from 'vitest/config'
import { VitestConfig, projectRoot } from '@tabletop/vitest-config'

export default defineProject(
    mergeConfig(VitestConfig, {
        root: projectRoot(import.meta.url),
        plugins: [svelte({ hot: false })],
        test: { passWithNoTests: true }
    })
)
