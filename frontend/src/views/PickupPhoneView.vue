<template>
  <section class="page pk-page" data-page="pickup-phone" data-testid="pickup-phone">
    <header class="page-head pk-head">
      <div>
        <h2>同号分区取水定位 · 技术员手机端</h2>
        <p class="page-desc">
          苗圃手机旧任务入口：按老编号检索灌溉分区，凭「分区选区凭条」找到应补浇的那块地；
          东区旧 07 与西区新 07 同号不同区，历史任务永远绑定原分区身份。
        </p>
      </div>
      <div class="page-actions">
        <RouterLink class="btn" to="/pickup-dispatch" data-testid="goto-dispatch">打开主管启用撤销台（另一页）</RouterLink>
        <RouterLink class="btn" to="/water" data-testid="goto-water">打开浇水日志</RouterLink>
        <button class="btn ghost" type="button" data-testid="reset-scenario" @click="onReset">重置剧本数据</button>
      </div>
    </header>

    <NetBar />

    <div v-if="feedback" class="pk-feedback" :class="feedback.ok ? 'is-ok' : 'is-bad'" data-testid="action-feedback" :data-ok="String(feedback.ok)">
      <span>{{ feedback.text }}</span>
      <button type="button" class="pk-feedback-close" aria-label="关闭提示" @click="feedback = null">×</button>
    </div>

    <section class="pk-guide" data-testid="scenario-guide">
      <h3>本次交接班剧本（按顺序办理）</h3>
      <ol class="pk-steps">
        <li v-for="item in checklist" :key="item.key" :data-done="String(item.done)" :class="{ done: item.done }">
          <span class="pk-step-mark">{{ item.done ? '✓' : '○' }}</span>{{ item.label }}
        </li>
      </ol>
    </section>

    <div class="pk-tabs" role="tablist">
      <button
        type="button"
        class="pk-tab"
        :class="{ active: mode === 'old' }"
        data-testid="mode-old"
        role="tab"
        :aria-selected="mode === 'old'"
        @click="switchMode('old')"
      >
        旧任务入口 · 按老编号检索
      </button>
      <button
        type="button"
        class="pk-tab"
        :class="{ active: mode === 'new' }"
        data-testid="mode-new"
        role="tab"
        :aria-selected="mode === 'new'"
        @click="switchMode('new')"
      >
        今日新任务 · 检索西区新 07
      </button>
    </div>

    <!-- ============================ 旧任务入口 ============================ -->
    <div v-if="mode === 'old'" data-testid="old-mode">
      <section class="pk-task-todo">
        <h3>我的旧任务待办（停用东区仍可在原任务中检索）</h3>
        <div class="pk-task-cards">
          <article
            v-for="task in oldTasks"
            :key="task.id"
            class="pk-task-card"
            :class="{ selected: selectedTaskId === task.id }"
            :data-testid="`old-task-card-${task.id}`"
            :data-task-id="task.id"
          >
            <div class="pk-card-top">
              <strong>{{ task.title }}</strong>
              <StatusBadge :status="task.status" />
            </div>
            <dl class="pk-kv">
              <dt>任务号</dt><dd>{{ task.businessNo }}</dd>
              <dt>绑定分区</dt><dd><code>{{ task.zoneId }}</code>（{{ task.region }} · {{ task.generation === 'old' ? '旧' : '新' }}号 {{ task.zoneCode }}）</dd>
              <dt>任务日期</dt><dd>{{ task.taskDate }} ｜ 计划 {{ task.planLiters }} 升</dd>
              <dt>待办同步</dt><dd :data-testid="`todo-sync-${task.id}`">{{ task.todoSynced ? '办理结果已同步旧任务待办' : '尚未同步办理结果' }}</dd>
            </dl>
            <button
              type="button"
              class="btn primary"
              :data-testid="task.id === 'TASK-E07-20261201' ? 'open-old-east07' : `open-task-${task.id}`"
              @click="openOldTask(task)"
            >
              进入：按老编号 {{ task.zoneCode }} 定位取水地块
            </button>
          </article>
        </div>
      </section>

      <form class="filter-bar pk-search-bar" @submit.prevent="runOldSearch">
        <label class="filter-item pk-search-item">
          <span>按老编号检索灌溉分区（试试 07）</span>
          <input
            v-model="oldQuery"
            data-testid="old-code-search"
            placeholder="输入老编号，如 07 / 东区"
            aria-label="老编号检索"
          />
        </label>
        <button class="btn primary" type="submit" data-testid="old-search">检索分区选区</button>
        <button class="btn ghost" type="button" data-testid="old-search-chip-07" @click="oldQuery = '07'">快速检索 07</button>
      </form>

      <section class="pk-zone-grid" data-testid="old-zone-results">
        <article
          v-for="zone in oldHits"
          :key="zone.id"
          class="pk-zone-card"
          :class="{ 'is-deactivated': zone.status === '已停用', 'is-same-code': zone.code === '07' }"
          :data-testid="`zone-card-${zone.id}`"
          :data-zone-id="zone.id"
          :data-region="zone.region"
        >
          <header class="pk-zone-head">
            <strong>{{ zone.name }}</strong>
            <StatusBadge :status="zone.status" />
          </header>
          <p class="pk-zone-identity">
            稳定标识 <code>{{ zone.id }}</code> ｜ 片区 <b>{{ zone.region }}</b> ｜ 编号 <b>{{ zone.code }}</b>
            ｜ 号段 {{ zone.generation === 'old' ? '旧号复用前' : '重新启用新号' }}
          </p>
          <dl class="pk-kv">
            <dt>应补浇地块</dt><dd>{{ zone.plotName }}</dd>
            <dt>取水定位</dt><dd>{{ zone.waterPoint }}<br />{{ zone.location }}（{{ zone.coordinates }}）</dd>
            <dt>备注</dt><dd>{{ zone.searchHint }}</dd>
          </dl>
          <div class="pk-zone-actions">
            <button
              v-if="zone.id === 'Z-EAST-07-OLD'"
              type="button"
              class="btn primary"
              data-testid="slip-east07"
              @click="openOldTask(eastTask!)"
            >
              凭此分区出示选区凭条（绑定旧任务）
            </button>
            <button
              v-else-if="zone.id === 'Z-WEST-07-NEW'"
              type="button"
              class="btn pk-btn-danger"
              data-testid="cross-zone-attempt-west07"
              @click="onCrossZone"
            >
              拿东区旧号 07 在西区新 07 办理（越权尝试）
            </button>
            <button
              v-else
              type="button"
              class="btn"
              @click="oldQuery = zone.code"
            >
              按此编号检索
            </button>
          </div>
        </article>
        <p v-if="!oldHits.length" class="empty-state">没有匹配「{{ oldQuery }}」的灌溉分区。</p>
      </section>
    </div>

    <!-- ====================== 选中任务的凭条办理工作台（旧任务模式） ====================== -->
    <section v-if="mode === 'old' && selectedTask" class="pk-workspace" data-testid="slip-workspace" :data-task-id="selectedTask.id">
      <header class="pk-workspace-head">
        <div>
          <h3>分区选区凭条办理台：{{ selectedTask.title }}</h3>
          <p class="page-desc">
            当前通道：<b :data-testid="`channel-${isOnline ? 'online' : 'offline'}`">{{ isOnline ? '在线' : '离线（无信号）' }}</b>
            ｜ 核对时间基准：本机时钟
          </p>
        </div>
        <StatusBadge :status="selectedTask.status" />
      </header>

      <div class="pk-identity-strip" :class="identityMatched ? 'ok' : 'bad'" data-testid="identity-strip">
        <span>任务绑定 <code>{{ selectedTask.zoneId }}</code>（{{ selectedTask.region }}/{{ selectedTask.zoneCode }}/{{ selectedTask.generation === 'old' ? '旧号' : '新号' }}）</span>
        <span>凭条分区 <code>{{ selectedZone?.id ?? '—' }}</code></span>
        <b>{{ identityMatched ? '✓ 身份一致，可按凭条办理' : '✗ 身份不一致，禁止办理' }}</b>
      </div>

      <div class="pk-slip-ticket" v-if="selectedSlip" data-testid="slip-ticket">
        <div class="pk-ticket-head">
          <span>分区选区凭条</span>
          <strong data-testid="slip-no">{{ selectedSlip.no }}</strong>
        </div>
        <div class="pk-ticket-body">
          <p><label>片区 / 编号</label><b>{{ selectedSlip.region }} · {{ selectedSlip.zoneCode }}（{{ selectedSlip.generation === 'old' ? '旧编号' : '新编号' }}）</b></p>
          <p><label>稳定分区标识</label><code>{{ selectedSlip.zoneId }}</code></p>
          <p><label>应补浇地块</label><b>{{ selectedSlip.plotName }}</b></p>
          <p><label>取水定位</label>{{ selectedSlip.waterPoint }} ；{{ selectedSlip.location }}</p>
          <p><label>持条人</label>{{ selectedSlip.holder }} ｜ 签发 {{ fmtDateTime(selectedSlip.issuedAt) }}</p>
          <p class="pk-ticket-notice" data-testid="slip-binding-notice">{{ selectedSlip.bindingNotice }}</p>
        </div>
        <div class="pk-ticket-foot">凭条请与手机端老编号检索结果核对后使用 · 离线结果以核对时间为准</div>
      </div>
      <div v-else class="pk-no-slip">
        <p>该任务尚未出示分区选区凭条。</p>
        <button type="button" class="btn primary" data-testid="generate-slip" @click="onEnsureSlip">生成选区凭条</button>
      </div>

      <div class="pk-action-grid">
        <div class="pk-action-card">
          <h4>① 资格领用</h4>
          <p class="pk-qual-line" data-testid="qual-info">
            凭证 <code>{{ selectedQual?.token ?? '无' }}</code> ｜ 状态
            <StatusBadge :status="qualStatusText" />
            <template v-if="selectedQual">｜ 发出 {{ fmtDateTime(selectedQual.issuedAt) }}</template>
          </p>
          <div class="pk-btn-row">
            <button
              type="button"
              class="btn primary"
              data-testid="claim-qual"
              :disabled="qualDisabled"
              @click="onClaim(false)"
            >
              {{ claimButtonLabel }}
            </button>
            <button type="button" class="btn" data-testid="claim-offline-force" @click="onClaim(true)">
              到地头离线领活（强制离线结果）
            </button>
            <button type="button" class="btn" data-testid="phone-sync" @click="onSync">联网核对受理结果</button>
          </div>
          <p class="pk-action-hint">
            在线且资格有效 → 取得「有效浇水资格」；断网且撤销结果未确认/重复领用 → 仅留「现场待核记录」并标明核对时间。
          </p>
        </div>

        <div class="pk-action-card">
          <h4>② 凭条办理补浇（写入浇水日志并同步旧任务待办）</h4>
          <div class="pk-btn-row">
            <button type="button" class="btn primary" data-testid="process-water" @click="onProcessWater">
              {{ selectedBinding ? '查看/重复凭条办理结果' : '凭选区凭条处理东区补浇' }}
            </button>
            <button
              v-if="selectedBinding && selectedBinding.waterStatus === '待确认'"
              type="button"
              class="btn"
              data-testid="approve-water"
              @click="onApprove"
            >
              核准原实浇（浇水日志 #{{ selectedBinding.waterEntryId }}）
            </button>
            <button
              v-if="selectedBinding && selectedBinding.waterStatus === '已确认'"
              type="button"
              class="btn"
              data-testid="settle-water"
              @click="onSettle"
            >
              正式结算（校验资格是否仍有效）
            </button>
            <RouterLink class="btn ghost" to="/water">去浇水日志核对</RouterLink>
          </div>
          <p class="pk-action-hint" v-if="selectedBinding">
            已绑定浇水日志 #{{ selectedBinding.waterEntryId }}（{{ selectedBinding.waterStatus }}），
            凭条 {{ selectedBinding.slipNo }}，{{ selectedBinding.liters }} 升；
            结算单 {{ selectedBinding.settlementNo ?? '未结算' }}。
          </p>
        </div>
      </div>

      <div v-if="conflictForSelected || globalConflicts.length" class="pk-conflict" data-testid="conflict-panel">
        <h4>⚠ 两页办理冲突</h4>
        <ul>
          <li v-for="rev in globalConflicts" :key="rev.id" :data-testid="`conflict-item-${rev.id}`">
            撤销申请 <b>{{ rev.id }}</b>：{{ rev.region }}旧 {{ rev.zoneCode }} 任务 {{ rev.taskId }}
            ｜ 状态 <b>{{ rev.status }}</b> ｜ 提交于 {{ fmtDateTime(rev.submittedAt) }}
            <template v-if="rev.conflictClaimId">｜ 关联领用记录 {{ rev.conflictClaimId }}</template>
            <br />主管已从另一入口提交撤销，但资格是否已收回尚未确认；此时离线领用只能形成现场待核记录。
          </li>
        </ul>
      </div>

      <div v-if="latestClaim" class="pk-claim-result" :class="latestClaim.kind === '有效浇水资格' ? 'is-valid' : 'is-pending'" data-testid="claim-result" :data-kind="latestClaim.kind" :data-status="latestClaim.status">
        <div class="pk-result-banner">
          <span class="pk-result-kind">{{ latestClaim.kind }}</span>
          <StatusBadge :status="claimStatusText(latestClaim.status)" />
        </div>
        <dl class="pk-kv">
          <dt>记录号</dt><dd>{{ latestClaim.id }}（通道：{{ latestClaim.channel === 'online' ? '在线' : '离线' }}）</dd>
          <dt>核对时间</dt><dd data-testid="claim-checked-at">{{ fmtDateTime(latestClaim.checkedAt) }}</dd>
          <dt>绑定身份</dt><dd><code>{{ latestClaim.zoneId }}</code>（{{ latestClaim.region }}/{{ latestClaim.zoneCode }}/{{ latestClaim.generation === 'old' ? '旧号' : '新号' }}）</dd>
          <dt>结论说明</dt><dd>{{ latestClaim.reason }}</dd>
          <dt v-if="latestClaim.reconcileNote">联网核对</dt><dd v-if="latestClaim.reconcileNote">{{ latestClaim.reconcileNote }}（{{ fmtDateTime(latestClaim.reconciledAt) }}）</dd>
        </dl>
      </div>
    </section>

    <!-- ============================ 今日新任务 ============================ -->
    <div v-if="mode === 'new'" data-testid="new-mode">
      <form class="filter-bar pk-search-bar" @submit.prevent="runNewSearch">
        <label class="filter-item pk-search-item">
          <span>用今日新任务检索西区分区</span>
          <input v-model="newQuery" data-testid="new-code-search" placeholder="输入编号，如 07 / 西区" aria-label="今日新任务检索" />
        </label>
        <button class="btn primary" type="submit" data-testid="new-search">检索今日新任务</button>
        <button class="btn ghost" type="button" data-testid="new-search-chip-07" @click="newQuery = '07'">西区新 07</button>
      </form>

      <section class="pk-zone-grid" data-testid="new-zone-results">
        <article
          v-for="zone in newHits"
          :key="zone.id"
          class="pk-zone-card"
          :class="{ 'is-deactivated': zone.status === '已停用' }"
          :data-testid="`new-zone-card-${zone.id}`"
          :data-zone-id="zone.id"
        >
          <header class="pk-zone-head">
            <strong>{{ zone.name }}</strong>
            <StatusBadge :status="zone.status" />
          </header>
          <p class="pk-zone-identity"><code>{{ zone.id }}</code> ｜ {{ zone.region }} ｜ 编号 {{ zone.code }} ｜ {{ zone.searchHint }}</p>
          <dl class="pk-kv">
            <dt>地块/取水点</dt><dd>{{ zone.plotName }}<br />{{ zone.waterPoint }}</dd>
          </dl>
          <div class="pk-zone-actions">
            <button type="button" class="btn primary" :data-testid="`new-open-${zone.id}`" @click="openNewZone(zone)">
              在今日新任务中打开此分区
            </button>
          </div>
        </article>
        <p v-if="!newHits.length" class="empty-state">没有匹配「{{ newQuery }}」的今日分区。</p>
      </section>

      <section v-if="newSelectedTask" class="pk-workspace" data-testid="new-task-workspace" :data-task-id="newSelectedTask.id">
        <header class="pk-workspace-head">
          <div>
            <h3>今日新任务：{{ newSelectedTask.title }}</h3>
            <p class="page-desc">稳定身份 <code>{{ newSelectedTask.zoneId }}</code>（{{ newSelectedTask.region }} 新 {{ newSelectedTask.zoneCode }}）</p>
          </div>
          <StatusBadge :status="newSelectedTask.status" />
        </header>
        <div class="pk-slip-ticket" v-if="newSelectedSlip" data-testid="new-slip-ticket">
          <div class="pk-ticket-head"><span>今日分区凭条</span><strong>{{ newSelectedSlip.no }}</strong></div>
          <div class="pk-ticket-body">
            <p><label>地块</label><b>{{ newSelectedSlip.plotName }}</b></p>
            <p><label>取水定位</label>{{ newSelectedSlip.waterPoint }} ；{{ newSelectedSlip.location }}</p>
            <p class="pk-ticket-notice">{{ newSelectedSlip.bindingNotice }}</p>
          </div>
        </div>
        <button v-else type="button" class="btn" data-testid="new-generate-slip" @click="onEnsureNewSlip">出示西区新 07 凭条</button>

        <h4>该今日任务名下的实浇记录</h4>
        <ul class="pk-binding-list" data-testid="new-task-bindings">
          <li v-for="b in newTaskBindings" :key="b.waterEntryId">
            浇水日志 <RouterLink :to="'/water'">#{{ b.waterEntryId }}</RouterLink>
            ｜ {{ b.region }}/{{ b.zoneCode }} ｜ 凭条 {{ b.slipNo }} ｜ {{ b.liters }} 升 ｜ {{ b.waterStatus }}
          </li>
          <li v-if="!newTaskBindings.length" class="pk-empty-guard" data-testid="west-empty-guard">
            西区新 07（Z-WEST-07-NEW）名下没有任何实浇记录；东区旧 07 的旧实浇绑定 Z-EAST-07-OLD，不会落到西区。
          </li>
        </ul>
      </section>
    </div>

    <!-- ============================ 台账与留痕 ============================ -->
    <section class="pk-ledger-grid">
      <article class="pk-panel" data-testid="claim-list-panel">
        <h3>资格领用 / 离线结果记录</h3>
        <ul class="pk-record-list" data-testid="claim-list">
          <li v-for="claim in [...pickupState.claims].reverse()" :key="claim.id" class="pk-record" :data-testid="`claim-item-${claim.id}`" :data-kind="claim.kind">
            <div class="pk-record-title">
              <span class="pk-kind-tag" :class="claim.kind === '有效浇水资格' ? 'ok' : 'warn'">{{ claim.kind }}</span>
              <StatusBadge :status="claimStatusText(claim.status)" />
              <span class="pk-channel">{{ claim.channel === 'online' ? '在线' : '离线' }}</span>
            </div>
            <p>{{ claim.id }} ｜ {{ claim.region }}旧/新 {{ claim.zoneCode }}（{{ claim.zoneId }}）｜ 核对时间 {{ fmtDateTime(claim.checkedAt) }}</p>
            <p class="pk-record-reason">{{ claim.reason }}</p>
            <p v-if="claim.reconcileNote" class="pk-reconcile">联网核对：{{ claim.reconcileNote }}</p>
          </li>
          <li v-if="!pickupState.claims.length" class="empty-state">还没有领用记录；在上方凭条办理台领取昨日资格。</li>
        </ul>
      </article>

      <article class="pk-panel" data-testid="revocation-list-panel">
        <h3>撤销申请与受理结果</h3>
        <ul class="pk-record-list" data-testid="revocation-list">
          <li v-for="rev in pickupState.revocations" :key="rev.id" class="pk-record" :data-testid="`rev-item-${rev.id}`">
            <div class="pk-record-title"><b>{{ rev.id }}</b><StatusBadge :status="rev.status" /></div>
            <p>{{ rev.region }}旧 {{ rev.zoneCode }} 任务 {{ rev.taskId }} ｜ {{ rev.submittedBy }} ｜ {{ fmtDateTime(rev.submittedAt) }}</p>
            <p>理由：{{ rev.reason }}</p>
            <p v-if="rev.acceptedAt">受理/收回时间：{{ fmtDateTime(rev.acceptedAt) }}</p>
          </li>
          <li v-if="!pickupState.revocations.length" class="empty-state">暂无撤销申请；主管可在「主管启用撤销台」提交。</li>
        </ul>
      </article>

      <article class="pk-panel" data-testid="binding-list-panel">
        <h3>同号取水办理台账（与浇水日志联动）</h3>
        <div class="table-scroll">
          <table class="data-table pk-table" data-testid="water-binding-table">
            <thead>
              <tr><th>浇水日志</th><th>片区</th><th>编号</th><th>稳定分区</th><th>凭条</th><th>水量</th><th>状态</th><th>结算</th></tr>
            </thead>
            <tbody>
              <tr v-for="b in pickupState.bindings" :key="b.waterEntryId" :data-testid="`binding-row-${b.waterEntryId}`" :data-region="b.region">
                <td><RouterLink to="/water">#{{ b.waterEntryId }}</RouterLink></td>
                <td>{{ b.region }}</td>
                <td>{{ b.zoneCode }}（{{ b.generation === 'old' ? '旧' : '新' }}）</td>
                <td><code>{{ b.zoneId }}</code></td>
                <td>{{ b.slipNo }}</td>
                <td>{{ b.liters }} 升</td>
                <td>{{ b.waterStatus }}</td>
                <td>{{ b.settlementNo ?? '—' }}</td>
              </tr>
              <tr v-if="!pickupState.bindings.length"><td colspan="8" class="empty-state">暂无凭条办理的补浇记录。</td></tr>
            </tbody>
          </table>
        </div>
      </article>

      <article class="pk-panel" data-testid="cross-zone-panel">
        <h3>跨区拿旧号办理 · 越权拒绝留痕</h3>
        <div data-testid="cross-zone-denied">
          <div v-for="d in pickupState.denials" :key="d.id" class="pk-denial" :data-testid="`denial-${d.id}`">
            <b>已拒绝（{{ fmtDateTime(d.at) }}）</b>
            <p>{{ d.message }}</p>
          </div>
          <p v-if="!pickupState.denials.length" class="empty-state">尚无越权尝试；可在西区新 07 卡片上尝试用东区旧号办理，系统将拒绝。</p>
        </div>
      </article>

      <article class="pk-panel pk-handover" data-testid="handover-panel">
        <h3>交班说明（实际去了东区还是西区）</h3>
        <pre class="pk-handover-text" data-testid="handover-summary">{{ handover }}</pre>
        <div class="pk-btn-row">
          <button type="button" class="btn primary" data-testid="copy-handover" @click="copyHandover">复制交班说明</button>
        </div>
      </article>

      <article class="pk-panel pk-event-panel">
        <h3>办理事件流水</h3>
        <ul class="pk-event-list" data-testid="event-log">
          <li v-for="evt in pickupState.events.slice(0, 18)" :key="evt.id" :data-tone="evt.tone">
            <span class="pk-event-time">{{ fmtDateTime(evt.at) }}</span>
            <span class="pk-event-page">[{{ evt.page }}]</span>
            <span>{{ evt.text }}</span>
          </li>
        </ul>
      </article>
    </section>

    <footer class="page-foot">
      <span>同号分区取水定位数据保存在本机 localStorage（nursery-marker:pickup-v1），跨标签页自动同步</span>
      <span>浇水日志写入既有 nursery-marker:entries</span>
    </footer>
  </section>
</template>

<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref } from 'vue'

import NetBar from '@/pickup/components/NetBar.vue'
import StatusBadge from '@/pickup/components/StatusBadge.vue'
import {
  approveActualWater,
  claimQualification,
  attemptCrossZone,
  ensureSlip,
  handoverText,
  processSlipWater,
  resetScenario,
  settleBinding,
  syncCentral,
} from '@/pickup/actions'
import { searchZones } from '@/pickup/engine'
import { fmtDateTime, type FieldClaim, type PickupState, type WaterTask, type PickupZone } from '@/pickup/model'
import { isOnline, pickupState } from '@/pickup/store'

const mode = ref<'old' | 'new'>('old')
const oldQuery = ref('07')
const newQuery = ref('07')
const selectedTaskId = ref('TASK-E07-20261201')
const newSelectedZoneId = ref('Z-WEST-07-NEW')
const feedback = ref<{ ok: boolean; text: string } | null>(null)
const handover = ref(handoverText())

const oldTasks = computed<WaterTask[]>(() => pickupState.tasks.filter((t) => t.source === '旧任务入口'))
const newTasks = computed<WaterTask[]>(() => pickupState.tasks.filter((t) => t.source === '今日新任务'))
const oldHits = computed<PickupZone[]>(() => searchZones(pickupState, oldQuery.value))
const newHits = computed<PickupZone[]>(() => searchZones(pickupState, newQuery.value))

const eastTask = computed(() => pickupState.tasks.find((t) => t.id === 'TASK-E07-20261201') ?? null)

const selectedTask = computed<WaterTask | null>(
  () => pickupState.tasks.find((t) => t.id === selectedTaskId.value) ?? oldTasks.value[0] ?? null,
)
const selectedZone = computed<PickupZone | null>(
  () => pickupState.zones.find((z) => z.id === selectedTask.value?.zoneId) ?? null,
)
const selectedSlip = computed(() => pickupState.slips.find((s) => s.taskId === selectedTask.value?.id) ?? null)
const selectedQual = computed(() => {
  if (!selectedTask.value) return null
  const list = pickupState.qualifications.filter((q) => q.taskId === selectedTask.value!.id)
  return list[list.length - 1] ?? null
})
const selectedBinding = computed(() => pickupState.bindings.find((b) => b.taskId === selectedTask.value?.id) ?? null)

const newSelectedZone = computed<PickupZone | null>(
  () => pickupState.zones.find((z) => z.id === newSelectedZoneId.value) ?? newHits.value[0] ?? null,
)
const newSelectedTask = computed<WaterTask | null>(
  () => pickupState.tasks.find((t) => t.zoneId === newSelectedZone.value?.id && t.source === '今日新任务')
    ?? newTasks.value[0] ?? null,
)
const newSelectedSlip = computed(() => pickupState.slips.find((s) => s.taskId === newSelectedTask.value?.id) ?? null)
const newTaskBindings = computed(() => pickupState.bindings.filter((b) => b.taskId === newSelectedTask.value?.id))

const identityMatched = computed(() => {
  const t = selectedTask.value
  const z = selectedZone.value
  return !!t && !!z && t.zoneId === z.id && t.region === z.region && t.zoneCode === z.code && t.generation === z.generation
})

const globalConflicts = computed(() => pickupState.revocations.filter((r) => r.status === '待受理'))
const conflictForSelected = computed(() =>
  selectedQual.value ? globalConflicts.value.some((r) => r.qualificationId === selectedQual.value!.id) : false,
)

const latestClaim = computed<FieldClaim | null>(() => {
  if (selectedQual.value) {
    const list = pickupState.claims.filter((c) => c.qualificationId === selectedQual.value!.id)
    if (list.length) return list[list.length - 1]
  }
  return pickupState.claims[pickupState.claims.length - 1] ?? null
})

const qualStatusText = computed(() => selectedQual.value?.status ?? '无资格')
const qualDisabled = computed(() => selectedQual.value?.status === '已收回' || selectedQual.value?.status === '已过期')
const claimButtonLabel = computed(() => {
  const status = selectedQual.value?.status
  if (status === '已发出') return '领取昨日补浇资格（在线）'
  if (status === '已领用') return '从旧页筛选并再次尝试领用先前发出的资格'
  if (status === '撤销申请中') return '冲突中尝试领用先前发出的资格'
  if (status === '已收回') return '资格已收回，禁止领用'
  if (status === '已过期') return '资格已过期，禁止领用'
  return '领用资格'
})

function claimStatusText(status: string): string {
  const map: Record<string, string> = {
    有效: '有效',
    待核: '现场待核',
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
  }
  return map[status] ?? status
}

const checklist = computed(() => {
  const state: PickupState = pickupState
  const validEast = state.claims.some((c) => c.zoneId === 'Z-EAST-07-OLD' && c.status === '有效')
  const pending = state.claims.some((c) => c.kind === '现场待核记录')
  const westEnabled = state.zones.find((z) => z.id === 'Z-WEST-07-NEW')?.status === '启用'
  const revSubmitted = state.revocations.some((r) => r.taskId === 'TASK-E07-20261201')
  const revAccepted = state.revocations.some((r) => r.status === '已受理·资格已收回')
  const waterDone = state.bindings.some((b) => b.taskId === 'TASK-E07-20261201')
  const approved = state.bindings.some((b) => b.waterStatus === '已确认')
  const westClean = !state.bindings.some((b) => b.zoneId === 'Z-WEST-07-NEW')
  return [
    { key: '1', label: '在东区旧 07 实际领取昨日补浇资格，取得有效浇水资格', done: validEast },
    { key: '2', label: '手机切后台并断网（用 NetBar 模拟断网，或浏览器离线）', done: !isOnline.value || pending },
    { key: '3', label: '主管在另一页启用西区新 07，并提交撤销东区旧任务', done: westEnabled && revSubmitted },
    { key: '4', label: '交班人未收到撤销结果时，旧页筛选 07 并尝试领用 → 现场待核记录（带核对时间）', done: pending },
    { key: '5', label: '恢复联网查看受理结果：撤销受理、资格收回、待核记录对账', done: revAccepted },
    { key: '6', label: '凭选区凭条在浇水日志处理东区补浇并核准，结果同步旧任务待办', done: waterDone && approved },
    { key: '7', label: '用今日新任务搜索西区：旧实浇仍只在东区，不落西区', done: westClean },
  ]
})

function show(outcome: { ok: boolean; message: string }) {
  feedback.value = { ok: outcome.ok, text: outcome.message }
}

function switchMode(next: 'old' | 'new') {
  mode.value = next
  feedback.value = null
}

function runOldSearch() {
  feedback.value = { ok: true, text: `已按「${oldQuery.value}」检索灌溉分区：同号结果按片区/世代分别列出，旧任务请选择东区旧 07。` }
}

function runNewSearch() {
  feedback.value = { ok: true, text: `今日新任务按「${newQuery.value}」检索；西区新 07 与东区旧 07 是不同稳定身份。` }
}

function openOldTask(task: WaterTask) {
  selectedTaskId.value = task.id
  oldQuery.value = task.zoneCode
  mode.value = 'old'
  const slip = ensureSlip(task.id)
  show(slip)
}

function openNewZone(zone: PickupZone) {
  newSelectedZoneId.value = zone.id
  const task = pickupState.tasks.find((t) => t.zoneId === zone.id && t.source === '今日新任务')
  if (task) {
    const slip = ensureSlip(task.id)
    show(slip)
  } else {
    show({ ok: false, message: `分区 ${zone.name} 还没有今日新任务，请主管先在主管台启用该分区。` })
  }
}

function onEnsureSlip() {
  if (selectedTask.value) show(ensureSlip(selectedTask.value.id))
}

function onEnsureNewSlip() {
  if (newSelectedTask.value) show(ensureSlip(newSelectedTask.value.id))
}

function onClaim(forceOffline: boolean) {
  if (!selectedTask.value) return
  const outcome = claimQualification({ taskId: selectedTask.value.id, forceOffline })
  show(outcome)
  handover.value = handoverText()
}

function onCrossZone() {
  const outcome = attemptCrossZone({
    taskId: 'TASK-E07-20261201',
    targetZoneId: 'Z-WEST-07-NEW',
    code: '07',
  })
  show(outcome)
}

function onSync() {
  show(syncCentral())
  handover.value = handoverText()
}

function onProcessWater() {
  if (!selectedTask.value) return
  show(processSlipWater({ taskId: selectedTask.value.id }))
  handover.value = handoverText()
}

function onApprove() {
  if (!selectedBinding.value) return
  show(approveActualWater(selectedBinding.value.waterEntryId))
  handover.value = handoverText()
}

function onSettle() {
  if (!selectedBinding.value) return
  show(settleBinding(selectedBinding.value.waterEntryId))
}

function onReset() {
  show(resetScenario())
  selectedTaskId.value = 'TASK-E07-20261201'
  newSelectedZoneId.value = 'Z-WEST-07-NEW'
  oldQuery.value = '07'
  newQuery.value = '07'
  mode.value = 'old'
  handover.value = handoverText()
}

async function copyHandover() {
  handover.value = handoverText()
  try {
    await navigator.clipboard.writeText(handover.value)
    feedback.value = { ok: true, text: '交班说明已复制，可直接在交班群说明实际前往东区旧 07。' }
  } catch {
    feedback.value = { ok: true, text: '请手动选择并复制下方交班说明文本。' }
  }
}

// 跨标签页/事件后刷新交班文本；组件卸载时移除监听，避免路由往返累积。
function refreshHandover() {
  handover.value = handoverText()
}
onMounted(() => {
  window.addEventListener('pickup-updated', refreshHandover)
  window.addEventListener('entries-updated', refreshHandover)
})
onUnmounted(() => {
  window.removeEventListener('pickup-updated', refreshHandover)
  window.removeEventListener('entries-updated', refreshHandover)
})
</script>
