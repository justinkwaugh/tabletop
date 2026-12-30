import type { PlaywrightTestConfig } from '@playwright/test'

const config: PlaywrightTestConfig = {
    webServer: {
        command: 'pnpm run dev --port 5245',
        port: 5245,
        reuseExistingServer: !process.env.CI
    },
    use: {
        baseURL: 'http://localhost:5245',
        actionTimeout: 6_000,
        viewport: { width: 1280, height: 900 }
    },
    timeout: 30_000,
    fullyParallel: true,
    testDir: 'tests',
    testMatch: /(.+\.)?(test|spec)\.[jt]s/
}

export default config
