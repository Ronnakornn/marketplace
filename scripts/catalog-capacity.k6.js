import http from 'k6/http'
import { check, sleep } from 'k6'
import { Counter } from 'k6/metrics'

// Run on an isolated staging ingress host against its loopback HTTP listener.
const port = Number(__ENV.CAPACITY_PORT)
const users = Number(__ENV.CAPACITY_USERS || 10)
const seconds = Number(__ENV.CAPACITY_SECONDS || 60)
const activitiesPerSecond = Number(__ENV.CAPACITY_ACTIVITIES_PER_SECOND || 0)
const terms = (__ENV.CAPACITY_SEARCH_TERMS || '').split(',').map(term => term.trim()).filter(Boolean)
if (!Number.isInteger(port) || port < 1 || port > 65535
    || !Number.isInteger(users) || users < 1 || users > 10000
    || !Number.isInteger(seconds) || seconds < 30 || seconds > 3600
    || !Number.isSafeInteger(activitiesPerSecond) || activitiesPerSecond < 0 || !terms.length) {
  throw new Error('Set CAPACITY_PORT, CAPACITY_SEARCH_TERMS, CAPACITY_USERS (1–10000) and CAPACITY_SECONDS (30–3600)')
}
const base = `http://127.0.0.1:${port}`
const pages = new Counter('valid_product_pages')
const expectedViews = (activitiesPerSecond || users / 10) * seconds
const thresholds = {
  checks: ['rate>0.99'],
  http_req_failed: ['rate<0.01'],
  valid_product_pages: [`count>=${Math.ceil(expectedViews * 0.95)}`],
}
if (activitiesPerSecond) thresholds.dropped_iterations = ['count==0']
for (const route of ['catalog', 'search', 'detail']) {
  thresholds[`http_req_duration{route:${route}}`] = ['p(95)<300']
  thresholds[`checks{route:${route}}`] = ['rate>0.99']
}
export const options = {
  scenarios: {
    browse: activitiesPerSecond
      ? { executor: 'constant-arrival-rate', rate: activitiesPerSecond, timeUnit: '1s', preAllocatedVUs: users, duration: `${seconds}s` }
      : { executor: 'constant-vus', vus: users, duration: `${seconds}s`, gracefulStop: '0s' },
  },
  thresholds,
  summaryTrendStats: ['med', 'p(95)', 'p(99)', 'max'],
  // The detail URL varies by product. Keep one time series per operation.
  systemTags: ['name', 'method', 'status', 'scenario', 'expected_response'],
}

function get(route, path) {
  const response = http.get(base + path, { tags: { name: route, route }, redirects: 0, timeout: '5s' })
  if (response.status !== 200) return null
  try { return response.json() } catch { return null }
}

export default function browse() {
  if (!activitiesPerSecond && __ITER === 0) sleep((__VU - 1) / users * 10)
  const start = Date.now()
  const turn = __ITER + __VU - 1
  const search = turn % 3 === 0
  const route = search ? 'search' : 'catalog'
  const term = terms[Math.floor(turn / 3) % terms.length]
  const list = get(route, search
    ? `/api/search/products?q=${encodeURIComponent(term)}&limit=20`
    : '/api/products?limit=20')
  const items = list && list.items
  const item = Array.isArray(items) && items.length ? items[turn % items.length] : null
  const id = item && (search ? item.productId : item.id)
  if (check(id, { 'listing returned a product': value => typeof value === 'string' && value.length > 0 }, { route })) {
    const detail = get('detail', `/api/products/${encodeURIComponent(id)}`)
    if (check(detail, { 'opened listed product': value => value && value.id === id }, { route: 'detail' })) pages.add(1)
  }
  if (!activitiesPerSecond) sleep(Math.max(0, 10 - (Date.now() - start) / 1000))
}
