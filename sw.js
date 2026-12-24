// 예전에는 여기서 화면을 저장해 두었는데, 옛 화면이 계속 뜰 수 있어서 뺐다.
// 이미 저장해 둔 폰을 위해 남겨 둔 파일: 저장한 것을 지우고, 스스로 없어지고, 열린 화면을 새로 연다. 지우지 말 것.
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e => e.waitUntil((async () => {
  for (const k of await caches.keys()) if (k.startsWith('lolstarkop')) await caches.delete(k);
  const open = await clients.matchAll({ type: 'window' });
  await self.registration.unregister();
  for (const w of open) w.navigate(w.url).catch(() => { });
})()));
