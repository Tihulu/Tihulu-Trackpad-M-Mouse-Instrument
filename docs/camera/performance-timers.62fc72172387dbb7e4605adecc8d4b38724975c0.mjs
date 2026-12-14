// Browsers may suspend rendering and coalesce window timers in hidden tabs.
// Keep a single outstanding worker tick; never replay missed musical beats.
const scope = globalThis;
const inWorker = typeof DedicatedWorkerGlobalScope !== 'undefined' && scope instanceof DedicatedWorkerGlobalScope;
if (inWorker) {
  let timer;
  scope.onmessage = ({data}) => {
    scope.clearTimeout(timer);
    if (typeof data === 'number') timer = scope.setTimeout(() => scope.postMessage('tick'), Math.max(4, data));
  };
}

const tasks = new Set();
let worker, workerDue = Infinity, failed = false;
const now = () => scope.performance.now();
function wake() {
  if (!scope.document?.hidden || failed || typeof Worker === 'undefined') return;
  let next = Infinity;
  for (const task of tasks) next = Math.min(next, task.due);
  if (workerDue === next) return;
  try {
    if (!worker) {
      worker = new Worker(import.meta.url, {type:'module'});
      worker.onmessage = () => {
        workerDue = Infinity;
        for (const task of [...tasks]) if (task.due <= now()) fire(task);
        wake();
      };
      worker.onerror = () => { failed = true; retire(); };
    }
    workerDue = next;
    worker.postMessage(Number.isFinite(next) ? Math.max(0, next - now()) : null);
  } catch { failed = true; retire(); }
}
function retire() { worker?.terminate(); worker = null; workerDue = Infinity; }
function clear(task) {
  if (!tasks.delete(task)) return;
  (task.repeat ? scope.clearInterval : scope.clearTimeout).call(scope,task.native);
  wake();
}
function fire(task) {
  if (!tasks.has(task)) return;
  if (task.repeat) task.due = now() + task.delay;
  else clear(task);
  try { task.fn(); } finally { wake(); }
}
function schedule(fn, delay, repeat) {
  delay = Math.max(1, Number(delay) || 1);
  const task = {fn, delay, repeat, due:now() + delay, native:null};
  const nativeFire = () => {
    if (!repeat || !scope.document?.hidden || now() + 1 >= task.due) fire(task);
  };
  task.native = (repeat ? scope.setInterval : scope.setTimeout).call(scope,nativeFire,delay);
  task.unref = () => task.native?.unref?.();
  tasks.add(task);
  wake();
  return task;
}
scope.document?.addEventListener?.('visibilitychange', () => {
  if (scope.document.hidden) wake();
  else { failed = false; retire(); }
});
export const performanceTimers = {
  setTimeout:(fn, delay) => schedule(fn, delay, false), clearTimeout:clear,
  setInterval:(fn, delay) => schedule(fn, delay, true), clearInterval:clear,
};
