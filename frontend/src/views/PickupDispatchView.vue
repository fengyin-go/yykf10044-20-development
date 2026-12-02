<template>
  <section class="page pk-page" data-page="pickup-dispatch" data-testid="pickup-dispatch">
    <header class="page-head pk-head">
      <div>
        <h2>主管台 · 分区启用与撤销（另一入口）</h2>
        <p class="page-desc">
          主管从本页启用重新同号的西区新 07，并提交撤销东区旧 07 待浇的申请；
          撤销受理与资格收回结果联网核对后生效，办理冲突在两页同步可见。
        </p>
      </div>
      <div class="page-actions">
        <RouterLink class="btn primary" to="/pickup" data-testid="goto-phone">回到技术员手机旧页</RouterLink>
        <RouterLink class="btn" to="/water" data-testid="goto-water-from-dispatch">浇水日志</RouterLink>
        <button class="btn ghost" type="button" data-testid="reset-scenario-dispatch" @click="onReset">重置剧本</button>
      </div>
    </header>

    <NetBar />

    <div v-if="feedback" class="pk-feedback" :class="feedback.ok ? 'is-ok' : 'is-bad'" data-testid="dispatch-feedback" :data-ok="String(feedback.ok)">
      <span>{{ feedback.text }}</span>
      <button type="button" class="pk-feedback-close" aria-label="关闭提示" @click="feedback = null">×</button>
    </div>

    <!-- ① 分区启用 -->
    <section class="pk-panel" data-testid="zone-enable-panel">
      <h3>① 灌溉分区启用 / 停用台账（同号身份分开管理）</h3>
      <div class="pk-zone-grid">
        <article
          v-for="zone in pickupState.zones"
          :key="zone.id"
          class="pk-zone-card"
          :class="{ 'is-deactivated': zone.status === '已停用' }"
          :data-testid="`dispatch-zone-${zone.id}`"
        >
          <header class="pk-zone-head">
            <strong>{{ zone.name }}</strong>
            <StatusBadge :status="zone.status" />
          </header>
          <p class="pk-zone-identity"><code>{{ zone.id }}</code> ｜ {{ zone.region }} ｜ 编号 {{ zone.code }} ｜ {{ zone.plotName }}</p>
          <p class="pk-muted">{{ zone.searchHint }}</p>
          <div class="pk-zone-actions">
            <button
              v-if="zone.id === 'Z-WEST-07-NEW' && zone.status === '待启用'"
              type="button"
              class="btn primary"
              data-testid="enable-west-07"
              @click="onEnable(zone.id)"
            >
              启用西区新 07（Z-WEST-07-NEW）
            </button>
            <span v-else-if="zone.id === 'Z-WEST-07-NEW'" class="pk-enable-done" data-testid="west-07-enabled">
              ✓ 西区新 07 已启用{{ zone.enabledAt ? `（${fmtDateTime(zone.enabledAt)}）` : '' }}
            </span>
            <button
              v-else-if="zone.status === '待启用'"
              type="button"
              class="btn primary"
              :data-testid="`enable-${zone.id}`"
              @click="onEnable(zone.id)"
            >
              启用{{ zone.name }}
            </button>
            <span v-else-if="zone.status === '已停用'" class="pk-enable-done is-muted" data-testid="east-07-deactivated">
              东区旧 07 已停用；历史任务仍可在手机旧任务入口按老编号检索，不得删除绑定
            </span>
            <span v-else class="pk-enable-done is-muted">运行中</span>
          </div>
        </article>
      </div>
    </section>

    <!-- ② 撤销东区旧任务 -->
    <section class="pk-panel" data-testid="revoke-panel">
      <h3>② 撤销东区旧 07 待浇申请（主管另一入口）</h3>
      <div class="pk-revoke-target" data-testid="revoke-target">
        <dl class="pk-kv">
          <dt>目标旧任务</dt><dd><b>{{ eastTask?.title }}</b>（{{ eastTask?.businessNo }}，{{ eastTask?.id }}）</dd>
          <dt>绑定分区</dt><dd><code>Z-EAST-07-OLD</code> 东区 · 旧号 07（已停用，仍可检索）</dd>
          <dt>已发出资格</dt><dd><code>{{ eastQual?.token ?? '无' }}</code>（{{ eastQual?.id }}，当前状态：{{ eastQual?.status ?? '—' }}）</dd>
          <dt>任务状态</dt><dd><StatusBadge :status="eastTask?.status ?? ''" /></dd>
        </dl>
        <label class="pk-reason-field">
          <span>撤销理由（随申请留痕）</span>
          <textarea v-model="reason" rows="2" data-testid="revoke-reason" placeholder="例如：东区旧 07 已停用，同号由西区新 07 复用，撤销东区待浇并收回资格。"></textarea>
        </label>
        <div class="pk-btn-row">
          <button
            type="button"
            class="btn pk-btn-danger"
            data-testid="submit-revoke-east"
            :disabled="eastTask?.status === '已撤销' || hasOpenRevocation"
            @click="onRevoke"
          >
            提交撤销东区旧任务申请
          </button>
          <button type="button" class="btn primary" data-testid="dispatch-sync" @click="onSync">
            联网查看实际受理 / 收回结果
          </button>
        </div>
        <p class="pk-action-hint" v-if="hasOpenRevocation">
          已有待受理撤销申请；在联网核对前，资格是否收回尚未确认，手机旧页的领用会进入冲突处理（现场待核记录）。
        </p>
      </div>

      <h4>撤销申请台账</h4>
      <div class="table-scroll">
        <table class="data-table pk-table" data-testid="revocation-table">
          <thead>
            <tr><th>申请号</th><th>对象</th><th>提交时间/人</th><th>状态</th><th>受理与资格收回</th><th>冲突领用</th></tr>
          </thead>
          <tbody>
            <tr v-for="rev in pickupState.revocations" :key="rev.id" :data-testid="`rev-row-${rev.id}`">
              <td>{{ rev.id }}</td>
              <td>{{ rev.region }}旧 {{ rev.zoneCode }}<br /><code>{{ rev.zoneId }}</code></td>
              <td>{{ fmtDateTime(rev.submittedAt) }}<br />{{ rev.submittedBy }}</td>
              <td><StatusBadge :status="rev.status" /></td>
              <td>{{ rev.acceptedAt ? fmtDateTime(rev.acceptedAt) : '待联网受理' }}</td>
              <td>{{ rev.conflictClaimId ?? '—' }}</td>
            </tr>
            <tr v-if="!pickupState.revocations.length"><td colspan="6" class="empty-state">尚未提交撤销申请。</td></tr>
          </tbody>
        </table>
      </div>
    </section>

    <!-- ③ 冲突台账 -->
    <section class="pk-panel" data-testid="conflict-ledger-panel">
      <h3>③ 两页办理冲突台账</h3>
      <p class="pk-muted">技术员在手机旧页的领用/办理与主管撤销申请并行时，这里汇总双方记录；未受理前以「待核」为准，受理后资格实际失效。</p>
      <ul class="pk-record-list" data-testid="conflict-ledger">
        <li v-for="claim in conflictClaims" :key="claim.id" class="pk-record" :data-testid="`conflict-claim-${claim.id}`">
          <div class="pk-record-title">
            <span class="pk-kind-tag" :class="claim.kind === '有效浇水资格' ? 'ok' : 'warn'">{{ claim.kind }}</span>
            <StatusBadge :status="claim.status" />
            <span class="pk-channel">{{ claim.channel === 'online' ? '手机在线' : '手机离线' }}</span>
          </div>
          <p>{{ claim.id }} ｜ {{ claim.region }}/{{ claim.zoneCode }}（{{ claim.zoneId }}）｜ 核对时间 {{ fmtDateTime(claim.checkedAt) }}</p>
          <p class="pk-record-reason">{{ claim.reason }}</p>
          <p v-if="claim.reconcileNote" class="pk-reconcile">对账：{{ claim.reconcileNote }}</p>
        </li>
        <li v-if="!conflictClaims.length" class="empty-state">暂无领用与撤销的冲突记录。</li>
      </ul>
    </section>

    <!-- ④ 实浇核准与结算管控 -->
    <section class="pk-panel" data-testid="settlement-panel">
      <h3>④ 已核准原实浇查询与正式结算管控</h3>
      <p class="pk-muted">
        已核准的原实浇长期可查；已经发出的现场资格一旦随撤销实际失效，不得再用于正式结算。
      </p>
      <div class="table-scroll">
        <table class="data-table pk-table" data-testid="approved-water-table">
          <thead>
            <tr><th>浇水日志</th><th>实际片区/编号</th><th>凭条</th><th>水量</th><th>核准状态</th><th>关联资格</th><th>资格状态</th><th>结算</th><th>操作</th></tr>
          </thead>
          <tbody>
            <tr v-for="b in pickupState.bindings" :key="b.waterEntryId" :data-testid="`settle-row-${b.waterEntryId}`">
              <td><RouterLink to="/water">#{{ b.waterEntryId }}</RouterLink></td>
              <td>{{ b.region }} {{ b.zoneCode }}（{{ b.generation === 'old' ? '旧' : '新' }}）<br /><code>{{ b.zoneId }}</code></td>
              <td>{{ b.slipNo }}</td>
              <td>{{ b.liters }} 升</td>
              <td data-testid="binding-water-status">{{ b.waterStatus }}</td>
              <td><code>{{ b.qualificationId || '—' }}</code></td>
              <td>
                <StatusBadge :status="qualStatusOf(b.qualificationId)" />
              </td>
              <td>{{ b.settlementNo ?? '未结算' }}</td>
              <td class="row-actions">
                <button
                  v-if="b.waterStatus === '待确认'"
                  type="button"
                  class="link"
                  :data-testid="`dispatch-approve-${b.waterEntryId}`"
                  @click="onApprove(b.waterEntryId)"
                >
                  核准原实浇
                </button>
                <button
                  v-if="b.waterStatus === '已确认' && !b.settlementNo"
                  type="button"
                  class="link"
                  :data-testid="`dispatch-settle-${b.waterEntryId}`"
                  @click="onSettle(b.waterEntryId)"
                >
                  正式结算
                </button>
                <span v-if="b.settlementNo" class="pk-muted">已结算</span>
              </td>
            </tr>
            <tr v-if="!pickupState.bindings.length"><td colspan="9" class="empty-state">暂无凭条办理的实浇；技术员在手机端凭选区凭条办理后出现在这里。</td></tr>
          </tbody>
        </table>
      </div>

      <h4>结算单</h4>
      <ul class="pk-record-list" data-testid="settlement-list">
        <li v-for="s in pickupState.settlements" :key="s.no" class="pk-record">
          <b>{{ s.no }}</b> ｜ 日志 #{{ s.waterEntryId }} ｜ 资格 {{ s.qualificationId }} ｜ {{ s.liters }} 升 ｜ {{ fmtDateTime(s.at) }} ｜ <StatusBadge :status="s.status" />
        </li>
        <li v-if="!pickupState.settlements.length" class="empty-state">暂无结算单。</li>
      </ul>
    </section>

    <!-- ⑤ 事件流水 -->
    <section class="pk-panel pk-event-panel">
      <h3>主管台事件流水</h3>
      <ul class="pk-event-list" data-testid="dispatch-event-log">
        <li v-for="evt in pickupState.events.slice(0, 24)" :key="evt.id" :data-tone="evt.tone">
          <span class="pk-event-time">{{ fmtDateTime(evt.at) }}</span>
          <span class="pk-event-page">[{{ evt.page }}]</span>
          <span>{{ evt.text }}</span>
        </li>
      </ul>
    </section>
  </section>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'

import NetBar from '@/pickup/components/NetBar.vue'
import StatusBadge from '@/pickup/components/StatusBadge.vue'
import {
  approveActualWater,
  enableZone,
  resetScenario,
  settleBinding,
  submitRevocation,
  syncCentral,
} from '@/pickup/actions'
import { fmtDateTime } from '@/pickup/model'
import { pickupState } from '@/pickup/store'

const feedback = ref<{ ok: boolean; text: string } | null>(null)
const reason = ref('东区旧 07 分区已于 2026-12-02 停用，同号 07 由西区新分区重新启用；撤销东区待浇并收回昨日发出的现场资格，避免旧任务错绑西区。')

const eastTask = computed(() => pickupState.tasks.find((t) => t.id === 'TASK-E07-20261201') ?? null)
const eastQual = computed(() => {
  const list = pickupState.qualifications.filter((q) => q.taskId === 'TASK-E07-20261201')
  return list[list.length - 1] ?? null
})
const hasOpenRevocation = computed(() =>
  pickupState.revocations.some((r) => r.taskId === 'TASK-E07-20261201' && r.status === '待受理'),
)
const conflictClaims = computed(() => {
  const qualIds = new Set(pickupState.revocations.map((r) => r.qualificationId))
  return pickupState.claims.filter((c) => qualIds.has(c.qualificationId) || c.zoneId === 'Z-EAST-07-OLD')
})

function qualStatusOf(qualId: string): string {
  return pickupState.qualifications.find((q) => q.id === qualId)?.status ?? '无资格'
}

function show(outcome: { ok: boolean; message: string }) {
  feedback.value = { ok: outcome.ok, text: outcome.message }
}

function onEnable(zoneId: string) {
  show(enableZone(zoneId))
}

function onRevoke() {
  show(submitRevocation({ taskId: 'TASK-E07-20261201', reason: reason.value }))
}

function onSync() {
  show(syncCentral())
}

function onApprove(waterEntryId: number) {
  show(approveActualWater(waterEntryId))
}

function onSettle(waterEntryId: number) {
  show(settleBinding(waterEntryId))
}

function onReset() {
  show(resetScenario())
  reason.value = '东区旧 07 分区已于 2026-12-02 停用，同号 07 由西区新分区重新启用；撤销东区待浇并收回昨日发出的现场资格，避免旧任务错绑西区。'
}
</script>
