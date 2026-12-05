import { createRouter, createWebHashHistory, RouteRecordRaw } from 'vue-router';

const routes: RouteRecordRaw[] = [
  { path: '/', redirect: { name: 'finder' } },
  {
    path: '/market',
    component: () => import('../views/market/index.vue'),
    meta: { market: true },
    children: [
      { path: '', redirect: { name: 'finder' } },
      {
        path: 'explore',
        alias: '/finder',
        name: 'finder',
        component: () => import('../views/market/components/finder.vue'),
      },
      {
        path: 'result',
        alias: '/result',
        name: 'result',
        component: () => import('../views/market/components/result.vue'),
      },
      {
        path: 'worker',
        alias: '/worker',
        name: 'worker',
        component: () => import('../views/market/components/worker.vue'),
      },
      {
        path: 'tools',
        alias: '/tools',
        name: 'tools',
        component: () => import('../views/market/components/tools.vue'),
      },
      {
        path: 'image',
        alias: '/image',
        name: 'image',
        component: () => import('../views/market/components/image.vue'),
      },
      {
        path: 'development',
        alias: '/devPlugin',
        name: 'devPlugin',
        component: () => import('../views/market/components/devlopment.vue'),
      },
      {
        path: 'system',
        alias: '/system',
        name: 'system',
        component: () => import('../views/market/components/system.vue'),
      },
      {
        path: 'local',
        alias: '/localPlugin',
        name: 'localPlugin',
        component: () => import('../views/market/components/local-plugin.vue'),
      },
    ],
  },
  {
    path: '/installed',
    name: 'installed',
    component: () => import('../views/installed/index.vue'),
  },
  {
    path: '/installed/:plugin',
    name: 'plugin',
    component: () => import('../views/installed/index.vue'),
  },
  {
    path: '/import',
    name: 'import',
    component: () => import('../views/installed/import.vue'),
  },
  {
    path: '/account',
    name: 'account',
    component: () => import('../views/account/index.vue'),
  },
  {
    path: '/settings',
    name: 'settings',
    component: () => import('../views/settings/user.vue'),
  },
  {
    path: '/dev',
    name: 'dev',
    component: () => import('../views/dev/index.vue'),
  },
  { path: '/:pathMatch(.*)*', redirect: { name: 'finder' } },
];

export default createRouter({ history: createWebHashHistory(), routes });
