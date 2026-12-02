<template>
  <span class="pk-badge" :data-status="status" :data-tone="tone">{{ display }}</span>
</template>

<script setup lang="ts">
import { computed } from 'vue'

const props = defineProps<{ status: string }>()

const LABELS: Record<string, string> = {
  有效: '有效',
  待核: '现场待核',
  现场待核记录: '现场待核',
  驳回: '核对驳回',
  已补登有效: '联网补登有效',
  已发出: '已发出',
  已领用: '已领用',
  撤销申请中: '撤销申请中',
  已收回: '已收回失效',
  已过期: '已过期',
  待浇: '待浇',
  已领活: '已领活',
  已浇待核准: '已浇待核准',
  已核准: '已核准',
  已撤销: '已撤销',
  待受理: '撤销待受理',
  '已受理·资格已收回': '已受理·资格已收回',
  已驳回: '撤销已驳回',
  已结算: '已结算',
  启用: '启用',
  待启用: '待启用',
  已停用: '已停用',
  草稿: '草稿',
  待确认: '待确认',
  已确认: '已确认',
  已撤回: '已撤回',
}

const TONE_BY_STATUS: Record<string, string> = {
  有效: 'ok',
  已确认: 'ok',
  已核准: 'ok',
  启用: 'ok',
  已结算: 'ok',
  已补登有效: 'ok',
  现场待核: 'warn',
  待核: 'warn',
  待确认: 'warn',
  待浇: 'warn',
  已领活: 'info',
  已浇待核准: 'warn',
  待启用: 'warn',
  撤销申请中: 'warn',
  待受理: 'warn',
  已发出: 'info',
  已领用: 'info',
  已停用: 'muted',
  已撤回: 'muted',
  已驳回: 'bad',
  核对驳回: 'bad',
  已撤销: 'bad',
  已收回: 'bad',
  已收回失效: 'bad',
  已过期: 'bad',
  '已受理·资格已收回': 'bad',
  撤销已驳回: 'muted',
}

const display = computed(() => LABELS[props.status] ?? props.status)
const tone = computed(() => TONE_BY_STATUS[props.status] ?? 'info')
</script>
