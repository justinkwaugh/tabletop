import devtoolsJson from 'vite-plugin-devtools-json'
import { sveltekit } from '@sveltejs/kit/vite'
import { defineProject, mergeConfig } from 'vitest/config'
import { VitestConfig } from '@tabletop/vitest-config'

export default defineProject(
    mergeConfig(VitestConfig, {
        plugins: [sveltekit(), devtoolsJson()],
        server: {
            // Without this vite listens on [::1] only, and a container port forwarded over IPv4, as VS Code's
            // devcontainer does, refuses the connection.
            host: true,
            port: 5250
        }
    })
)
