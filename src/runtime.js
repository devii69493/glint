// Shared live-data context: clock tick, system stats, weather cache.
window.GlintRuntime = (function () {
  const ctx = { now: new Date(), stats: null, weather: {} };
  const fetched = {};

  function refreshWeather(cities) {
    for (const c of cities) {
      const k = String(c || '').toLowerCase();
      if (!k) { ctx.weather[''] = { error: 'Set a city in Glint' }; continue; }
      if (fetched[k] && Date.now() - fetched[k] < 10 * 60 * 1000) continue;
      fetched[k] = Date.now();
      window.glint.invoke('weather:get', c).then((d) => {
        ctx.weather[k] = d;
        if (d && d.error) fetched[k] = Date.now() - 9 * 60 * 1000; // retry in a minute
      }).catch(() => {});
    }
  }

  function start(getCities, onTick) {
    window.glint.on('stats', (s) => { ctx.stats = s; });
    const tick = () => { ctx.now = new Date(); refreshWeather(getCities()); onTick(ctx); };
    tick();
    setInterval(tick, 1000);
  }

  return { ctx, start };
})();
