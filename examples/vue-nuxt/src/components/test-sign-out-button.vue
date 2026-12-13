<script setup lang="ts">
import { useQuilttSession } from '@quiltt/vue'

// Ending the session signs the Connector out as well.
const { session, forgetSession } = useQuilttSession()
</script>

<template>
  <button type="button" class="launcher-button" :disabled="!session" @click="forgetSession()">
    Sign out
  </button>
</template>
