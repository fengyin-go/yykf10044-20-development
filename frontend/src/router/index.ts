import { createRouter, createWebHistory } from 'vue-router'

import Overview from '@/views/Overview.vue'
import WorkbenchView from '@/views/WorkbenchView.vue'
import PickupPhoneView from '@/views/PickupPhoneView.vue'
import PickupDispatchView from '@/views/PickupDispatchView.vue'

const router = createRouter({
  history: createWebHistory(),
  routes: [
    { path: '/', name: 'overview', component: Overview },
    { path: '/pickup', name: 'pickup-phone', component: PickupPhoneView },
    { path: '/pickup-dispatch', name: 'pickup-dispatch', component: PickupDispatchView },
    { path: '/:moduleKey', name: 'module', component: WorkbenchView, props: true },
  ],
})

export default router
