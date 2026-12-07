/* مبدّل المظهر — ثيمات متعددة مع انتقال دائري سلس */
(function () {
  'use strict';
  const KEY = 'mw.theme';
  const THEMES = [
    { id: 'royal',    name: 'ليلي ملكي',  hint: 'أزرق ملكي وذهبي — المظهر الأساسي', c: ['#050b1a', '#1d4ed8', '#c8a55f', '#20b8ac'] },
    { id: 'mawhiba',  name: 'بنفسجي موهبة', hint: 'مستوحى من هوية مؤسسة موهبة',    c: ['#0c061e', '#7c4dff', '#c8a55f', '#a78bfa'] },
    { id: 'emerald',  name: 'زمرّدي',      hint: 'أخضر عميق ولمسات ذهبية',        c: ['#03120e', '#0f9d6e', '#c8a55f', '#2dd4a7'] },
    { id: 'heritage', name: 'عنّابي تراثي', hint: 'عنّابي دافئ وذهب الصحراء',      c: ['#16060a', '#9f1d35', '#c8a55f', '#d9a95b'] },
    { id: 'daylight', name: 'نهاري مضيء',  hint: 'فاتح وواضح للقاعات المضيئة',     c: ['#f7f5ef', '#ffffff', '#b8913f', '#0d9488'] }
  ];
  const root = document.documentElement;
  const current = () => root.dataset.theme || 'royal';

  function set(id, x, y) {
    if (id === current()) return;
    const run = () => { root.dataset.theme = id; try { localStorage.setItem(KEY, id); } catch (e) {} mark(); };
    const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (!document.startViewTransition || reduce) { root.classList.add('theme-fade'); run(); setTimeout(() => root.classList.remove('theme-fade'), 600); return; }
    const r = Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y));
    document.startViewTransition(run).ready.then(() => {
      root.animate({ clipPath: [`circle(0px at ${x}px ${y}px)`, `circle(${r}px at ${x}px ${y}px)`] },
        { duration: 750, easing: 'cubic-bezier(.65,0,.35,1)', pseudoElement: '::view-transition-new(root)' });
    });
  }

  function mark() { document.querySelectorAll('.th-opt').forEach(o => o.classList.toggle('on', o.dataset.t === current())); }

  function build() {
    if (!document.querySelector('.aurora')) {
      const a = document.createElement('div'); a.className = 'aurora'; a.setAttribute('aria-hidden', 'true');
      a.innerHTML = '<i></i><i></i><i></i>'; document.body.prepend(a);
    }
    const btn = document.createElement('button');
    btn.className = 'btn icon th-btn'; btn.type = 'button'; btn.title = 'تغيير المظهر'; btn.setAttribute('aria-label', 'تغيير المظهر');
    btn.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 22a10 10 0 1 1 10-10c0 2.8-2.2 4-4 4h-2.2a2 2 0 0 0-1.4 3.4A2 2 0 0 1 12 22z"/><circle cx="7.5" cy="10.5" r="1.3" fill="currentColor"/><circle cx="11" cy="7" r="1.3" fill="currentColor"/><circle cx="15.5" cy="8.5" r="1.3" fill="currentColor"/></svg>';
    const pop = document.createElement('div'); pop.className = 'th-pop'; pop.hidden = true;
    pop.innerHTML = '<div class="th-title">مظهر الواجهة</div>' + THEMES.map(t => `
      <button type="button" class="th-opt" data-t="${t.id}">
        <span class="th-prev" style="--a:${t.c[0]};--b:${t.c[1]};--c:${t.c[2]};--d:${t.c[3]}"><i></i><i></i><i></i></span>
        <span class="th-txt"><b>${t.name}</b><small>${t.hint}</small></span>
        <span class="th-check">✓</span>
      </button>`).join('');
    const host = document.querySelector('.topbar');
    const wrap = document.createElement('div'); wrap.className = 'th-wrap' + (host ? '' : ' floating');
    wrap.append(btn, pop);
    if (host) { const sp = host.querySelector('.spacer'); sp ? sp.after(wrap) : host.append(wrap); } else document.body.append(wrap);
    btn.addEventListener('click', e => { e.stopPropagation(); pop.hidden = !pop.hidden; });
    pop.addEventListener('click', e => { const o = e.target.closest('.th-opt'); if (!o) return; e.stopPropagation(); set(o.dataset.t, e.clientX, e.clientY); });
    document.addEventListener('click', () => { pop.hidden = true; });
    document.addEventListener('keydown', e => { if (e.key === 'Escape') pop.hidden = true; });
    mark();
  }

  window.MWTheme = { THEMES, set, current };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', build); else build();
})();
