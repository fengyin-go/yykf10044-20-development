<template>
  <div class="pk-netbar" :class="{ 'is-offline': !online }" data-testid="net-bar">
    <span class="pk-net-dot" :data-online="online ? 'true' : 'false'" />
    <span class="pk-net-text" data-testid="net-status">{{ netLabel }}</span>
    <span class="pk-net-hint">{{ online ? '在线：领用/撤销以中心实时核对为准' : '离线：结果仅存本机并标注核对时间，联网后核对' }}</span>
    <span class="pk-net-actions">
      <button
        type="button"
        class="btn pk-net-btn"
        data-testid="set-offline"
        :disabled="!online"
        @click="goOffline"
      >
        模拟断网（切后台/无信号）
      </button>
      <button
        type="button"
        class="btn primary pk-net-btn"
        data-testid="set-online"
        :disabled="online"
        @click="goOnline"
      >
        恢复联网
      </button>
    </span>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'

import { describeNet, isOnline, setManualOffline } from '@/pickup/store'

const online = isOnline
const netLabel = computed(() => describeNet())

function goOffline() {
  setManualOffline(true)
}
function goOnline() {
  setManualOffline(false)
  window.dispatchEvent(new CustomEvent('pickup-reconnect'))
}
</script>
