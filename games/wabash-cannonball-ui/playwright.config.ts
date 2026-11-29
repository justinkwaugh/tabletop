import type { PlaywrightTestConfig } from '@playwright/test'

// Every spec runs at desktop width; the phone specs run on a 390 × 844 phone with touch.
const config: PlaywrightTestConfig = {
    webServer: {
        command: 'pnpm run dev --port 4263',
        port: 4263,
        reuseExistingServer: !process.env.CI
    },
    use: { baseURL: 'http://localhost:4263', browserName: 'chromium' },
    projects: [
        {
            name: 'desktop',
            testIgnore: /phone\.spec\.ts/,
            use: { viewport: { width: 1280, height: 900 } }
        },
        {
            name: 'phone',
            testMatch: /phone\.spec\.ts/,
            use: {
                viewport: { width: 390, height: 844 },
                deviceScaleFactor: 2,
                hasTouch: true,
                isMobile: true
            }
        }
    ],
    timeout: 60_000,
    testDir: 'tests',
    testMatch: /(.+\.)?(test|spec)\.[jt]s/
}

export default config
