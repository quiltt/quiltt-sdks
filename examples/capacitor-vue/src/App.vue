<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from 'vue'

import { Capacitor } from '@capacitor/core'
import { QuilttButton, QuilttConnector } from '@quiltt/capacitor/vue'

import { type ExitRecorder, mountExitRecorder } from '../../capacitor-e2e/harness/exitRecorder'
import { mountPopupProbe } from '../../capacitor-e2e/harness/popupProbe'

const connectorId = import.meta.env.VITE_QUILTT_CONNECTOR_ID ?? 'connector'
const appLauncherUrl = import.meta.env.VITE_APP_LAUNCHER_URL ?? 'https://app.example.com/quiltt/callback'

// Native E2E builds add the shared popup probe; see examples/capacitor-e2e.
const isE2E = import.meta.env.VITE_QUILTT_E2E === 'true'
const popupProbe = ref<HTMLElement | null>(null)
let unmountPopupProbe: (() => void) | undefined

// Provider sandbox smoke builds add the shared exit recorder; see
// examples/capacitor-e2e/sandbox.
const isSandboxSmoke = import.meta.env.VITE_QUILTT_SANDBOX_SMOKE === 'true'
const exitRecorderElement = ref<HTMLElement | null>(null)
let exitRecorder: ExitRecorder | undefined

onMounted(() => {
  if (popupProbe.value) {
    unmountPopupProbe = mountPopupProbe(popupProbe.value, Capacitor.getPlatform())
  }
  if (exitRecorderElement.value) {
    exitRecorder = mountExitRecorder(exitRecorderElement.value)
  }
})

onBeforeUnmount(() => {
  unmountPopupProbe?.()
  exitRecorder?.unmount()
  exitRecorder = undefined
})

const events = ref<string[]>([])

const addEvent = (message: string) => {
  events.value = [message, ...events.value].slice(0, 8)
}

const onInlineLoad = () => {
  exitRecorder?.load()
  addEvent('Load')
}

const onInlineExitSuccess = (metadata: { connectionId?: string; profileId?: string }) => {
  exitRecorder?.exitSuccess(metadata)
  addEvent(`Inline ExitSuccess: ${metadata.connectionId ?? 'n/a'}`)
}

const onInlineExitAbort = () => {
  exitRecorder?.exitAbort()
  addEvent('Inline ExitAbort')
}

const onInlineExitError = () => {
  exitRecorder?.exitError()
  addEvent('Inline ExitError')
}
</script>

<template>
  <main class="app-shell">
    <header class="app-header">
      <h1>Quiltt Capacitor Vue Example</h1>
      <p>Connector ID: {{ connectorId }}</p>
    </header>

    <section class="app-content">
      <div v-if="isE2E" class="panel">
        <h2>CAPACITOR POPUP PROBE</h2>
        <div ref="popupProbe" />
      </div>

      <div v-if="isSandboxSmoke" class="panel">
        <h2>SANDBOX SMOKE</h2>
        <div ref="exitRecorderElement" />
      </div>

      <div class="panel">
        <h2>Modal Connector</h2>
        <QuilttButton
          :connector-id="connectorId"
          :app-launcher-url="appLauncherUrl"
          theme-mode="dark"
          class="launch-button"
          @exit-success="(metadata: any) => addEvent(`ExitSuccess: ${metadata.connectionId ?? 'n/a'}`)"
          @exit-abort="() => addEvent('ExitAbort')"
          @exit-error="() => addEvent('ExitError')"
        >
          Connect Account
        </QuilttButton>
      </div>

      <div class="panel connector-panel">
        <h2>Inline Connector</h2>
        <QuilttConnector
          :connector-id="connectorId"
          :app-launcher-url="appLauncherUrl"
          theme-mode="auto"
          style="width: 100%; height: 100%"
          @load="onInlineLoad"
          @exit-success="onInlineExitSuccess"
          @exit-abort="onInlineExitAbort"
          @exit-error="onInlineExitError"
        />
      </div>

      <div class="panel">
        <h2>Recent Events</h2>
        <ul class="events-list">
          <li v-if="events.length === 0">No events yet.</li>
          <li v-for="event in events" :key="event">{{ event }}</li>
        </ul>
      </div>
    </section>
  </main>
</template>
