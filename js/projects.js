// Project list: search, create, rename, duplicate, delete, reorder, per-project theme.
import * as S from './store.js';
import { summarize } from './calc.js';
import { esc, h, money } from './util.js';
import { icon, actionMenu, promptDialog, confirmDialog, toast } from './ui.js';
import { enableReorder } from './drag.js';

export async function newProjectFlow() {
  const name = await promptDialog({ title: 'New project', label: 'Project name', placeholder: 'e.g. Kitchen renovation', confirm: 'Create' });
  if (name) { S.createProject(name); toast(`Created “${name}”`); }
}
export async function renameFlow(id) {
  const p = S.getProject(id);
  const name = await promptDialog({ title: 'Rename project', label: 'Project name', value: p.name });
  if (name) S.renameProject(id, name);
}
export async function deleteFlow(id) {
  const p = S.getProject(id);
  const ok = await confirmDialog({ title: 'Delete project?', message: `“${p.name}” and its ${p.rows.length} item(s) will be permanently deleted from this device.`, confirm: 'Delete', danger: true });
  if (ok) { S.deleteProject(id); toast('Project deleted'); }
}

export function projectMenu(anchor, id, { openTheme }) {
  actionMenu(anchor, [
    { label: 'Rename', icon: 'edit', run: () => renameFlow(id) },
    { label: 'Duplicate', icon: 'dup', run: async () => { await S.duplicateProject(id); toast('Project duplicated'); } },
    { label: 'Project theme', icon: 'palette', run: () => { S.setActive(id); openTheme('project'); } },
    '-',
    { label: 'Delete', icon: 'trash', danger: true, run: () => deleteFlow(id) },
  ]);
}

/** Renders a project list into host. onPick(id) after a project is chosen. */
export function createProjectList(host, { onPick, openTheme }) {
  let query = '';
  host.innerHTML = `
    <div class="plist-head">
      <label class="search"><span>${icon('search')}</span><input type="search" placeholder="Search projects" aria-label="Search projects" autocomplete="off"></label>
      <button class="btn primary sm new-proj">${icon('plus')}New</button>
    </div>
    <div class="plist" role="listbox" aria-label="Projects"></div>`;
  const list = host.querySelector('.plist');
  const search = host.querySelector('input[type=search]');
  search.addEventListener('input', () => { query = search.value.trim().toLowerCase(); render(); });
  host.querySelector('.new-proj').addEventListener('click', () => newProjectFlow());

  list.addEventListener('click', (e) => {
    const item = e.target.closest('.pitem');
    if (!item) return;
    const id = item.dataset.id;
    const more = e.target.closest('[data-act=more]');
    if (more) { e.stopPropagation(); projectMenu(more, id, { openTheme }); return; }
    if (e.target.closest('.drag')) return;
    S.setActive(id);
    onPick?.(id);
  });
  list.addEventListener('keydown', (e) => {
    const item = e.target.closest('.pitem');
    if (item && (e.key === 'Enter' || e.key === ' ') && e.target === item) { e.preventDefault(); item.click(); }
  });
  enableReorder(list, {
    item: '.pitem', handle: '.drag', enabled: () => !query,
    onMove: (from, to) => S.moveProject(from, to),
  });

  function render() {
    const ps = S.state.projects.filter((p) => !query || p.name.toLowerCase().includes(query) || p.rows.some((r) => (r.item || '').toLowerCase().includes(query)));
    list.classList.toggle('filtered', !!query);
    list.innerHTML = ps.length ? '' : `<div class="muted pad">${query ? 'No matching projects' : 'No projects yet'}</div>`;
    for (const p of ps) {
      const s = summarize(p);
      const activeCls = p.id === S.state.activeId ? 'active' : '';
      const swatch = p.themeEnabled && p.theme ? `style="--sw1:${p.theme.accent};--sw2:${p.theme.accent2}"` : '';
      list.append(h('div', {
        class: `pitem ${activeCls}`, 'data-id': p.id, role: 'option', tabindex: 0, 'aria-selected': String(!!activeCls),
        html: `
          <span class="drag grip" aria-label="Drag to reorder">${icon('grip')}</span>
          <span class="pswatch" ${swatch}></span>
          <span class="pinfo">
            <span class="pname">${esc(p.name)}</span>
            <span class="pmeta">${s.count} item${s.count === 1 ? '' : 's'} · ${Math.round(s.taskPct)}% · ${esc(money(s.estimated, p.currency))}</span>
            <span class="pdates">Created ${new Date(p.createdAt).toLocaleDateString('en-GB')} · Edited ${new Date(p.updatedAt).toLocaleDateString('en-GB')}</span>
          </span>
          <button class="icon-btn" data-act="more" aria-label="Project options" title="Project options">${icon('more')}</button>`,
      }));
    }
  }
  render();
  return { render, focusSearch: () => search.focus() };
}
