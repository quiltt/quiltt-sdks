<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from 'vue'

import { Capacitor } from '@capacitor/core'
import { QuilttButton, QuilttConnector, useQuilttSession } from '@quiltt/capacitor/vue'

import { mountPopupProbe } from '../../capacitor-e2e/harness/popupProbe'

const connectorId = import.meta.env.VITE_QUILTT_CONNECTOR_ID ?? 'connector'
const appLauncherUrl = import.meta.env.VITE_APP_LAUNCHER_URL ?? 'https://app.example.com/quiltt/callback'

// Native E2E builds add the shared popup probe; see examples/capacitor-e2e.
const isE2E = import.meta.env.VITE_QUILTT_E2E === 'true'
const popupProbe = ref<HTMLElement | null>(null)
let unmountPopupProbe: (() => void) | undefined

onMounted(() => {
  if (popupProbe.value) {
    unmountPopupProbe = mountPopupProbe(popupProbe.value, Capacitor.getPlatform())
  }
})

onBeforeUnmount(() => unmountPopupProbe?.())

// Ending the session signs the Connector out as well.
const { session, forgetSession } = useQuilttSession()

const events = ref<string[]>([])

const addEvent = (message: string) => {
  events.value = [message, ...events.value].slice(0, 8)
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

      <div class="panel">
        <h2>Session</h2>
        <button type="button" class="launch-button" :disabled="!session" @click="forgetSession()">
          Sign out
        </button>
      </div>

      <div class="panel connector-panel">
        <h2>Inline Connector</h2>
        <QuilttConnector
          :connector-id="connectorId"
          :app-launcher-url="appLauncherUrl"
          theme-mode="auto"
          style="width: 100%; height: 100%"
          @load="() => addEvent('Load')"
          @exit-success="(metadata: any) => addEvent(`Inline ExitSuccess: ${metadata.connectionId ?? 'n/a'}`)"
          @exit-abort="() => addEvent('Inline ExitAbort')"
          @exit-error="() => addEvent('Inline ExitError')"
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
