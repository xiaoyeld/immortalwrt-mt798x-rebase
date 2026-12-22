'use strict';
'require form';
'require fs';
'require poll';
'require ui';
'require dockerman.common as dm2';

/*
Copyright 2026
Docker manager JS for Luci by Paul Donald <newtwen+github@gmail.com> 
Based on Docker Lua by lisaac <https://github.com/lisaac/luci-app-dockerman>
LICENSE: GPLv2.0
*/

/* API v1.52:

GET /containers/{id}/json: the NetworkSettings no longer returns the deprecated
 Bridge, HairpinMode, LinkLocalIPv6Address, LinkLocalIPv6PrefixLen,
 SecondaryIPAddresses, SecondaryIPv6Addresses, EndpointID, Gateway,
 GlobalIPv6Address, GlobalIPv6PrefixLen, IPAddress, IPPrefixLen, IPv6Gateway,
 and MacAddress fields. These fields were deprecated in API v1.21 (docker
 v1.9.0) but kept around for backward compatibility.

*/

/*
 * SL3000 docker containers page styling.
 * Injected by this view only so the LuCI theme (argon) stays completely stock.
 * Covers:
 *  - action buttons grouped next to the top prune/refresh button and next to
 *    the bottom "create" button; clicking a table row selects the container
 *  - larger summary text in the table footer
 *  - compact operational output box ("操作输出")
 *  - phone/tablet layout for these docker action bars and container table
 */
const PAGE_CSS = `
#cbi-json-prune .cbi-section-table td {
  text-align: center;
}
#cbi-json-prune .dm-action-bar {
  display: inline-flex;
  flex-wrap: wrap;
  justify-content: center;
  align-items: center;
  gap: 0.5rem;
  margin-left: 0.5rem;
  vertical-align: middle;
}
#cbi-json-prune output {
  display: inline-block;
  vertical-align: middle;
}
#cbi-json-prune .dm-action-bar .btn,
#cbi-json-container .dm-create-bar .btn {
  border-radius: 0.35rem;
  padding: 0.55rem 1.05rem;
  font-size: 0.875rem;
  line-height: 1.2;
}
#cbi-json-container .cbi-section-create.dm-create-bar {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.5rem;
}
#cbi-json-container tbody tr.cbi-section-table-row.dm-selectable {
  cursor: pointer;
}
#cbi-json-container tbody tr.cbi-section-table-row.dm-selected > td {
  background: rgba(59, 125, 233, 0.08);
}
#cbi-json-container tbody tr.cbi-section-table-row.dm-selected > td:first-child {
  box-shadow: inset 0.1875rem 0 0 var(--link-color, #2b74d9);
}

/* Rows no longer carry action buttons; hide the leftover actions column
   (header/footer cells) so the container table columns stay aligned. */
#cbi-json-container .cbi-section-table .cbi-section-actions {
  display: none;
}

/* Larger summary text in the container table footer (总数 / 运行中 / 已暂停 / 已停止) */
#cbi-json-container .cbi-section-table tfoot.cbi-section-tfoot td,
#cbi-json-container .cbi-section-table .cbi-section-table-footer td {
  padding-top: 0.8rem;
  padding-bottom: 0.8rem;
  font-size: 0.9375rem;
  line-height: 1.8;
}
#cbi-json-container .cbi-section-table tfoot.cbi-section-tfoot td:first-child,
#cbi-json-container .cbi-section-table .cbi-section-table-footer td:first-child {
  font-size: 1rem;
  font-weight: 600;
}
#cbi-json-container .cbi-section-table tbody td {
  font-size: 0.9rem;
}

/* "操作输出": keep the output console compact so it does not take over the page */
#inspect-output-text {
  display: block;
  box-sizing: border-box;
  width: 100%;
  max-width: 40rem;
  height: 9rem;
  min-height: 6rem;
  max-height: 18rem;
  padding: 0.6rem 0.75rem;
  font-size: 0.8125rem;
  line-height: 1.45;
  resize: vertical;
}

/* ---------- Tablet / phone: <= 900px (docker page only) ---------- */
@media screen and (max-width: 900px) {
  #cbi-json-prune .cbi-section-table,
  #cbi-json-prune .cbi-section-table > tbody,
  #cbi-json-prune .cbi-section-table tr,
  #cbi-json-prune .cbi-section-table td {
    display: block;
    width: 100%;
  }
  #cbi-json-prune .cbi-section-table td {
    padding: 0.65rem 0.5rem;
    text-align: center;
  }
  #cbi-json-prune output {
    display: block;
    margin: 0 auto 0.55rem;
    max-width: 100%;
  }
  #cbi-json-prune .dm-action-bar {
    display: flex;
    flex-wrap: wrap;
    justify-content: center;
    gap: 0.5rem;
    margin-left: 0;
  }
  #cbi-json-container .cbi-section-create.dm-create-bar {
    display: flex;
    flex-wrap: wrap;
    justify-content: center;
    align-items: center;
    gap: 0.5rem;
    padding: 0.75rem 0.65rem;
  }
  #cbi-json-container .cbi-section-table {
    display: block;
    width: 100%;
    background: transparent;
    border: 0;
    box-shadow: none;
  }
  #cbi-json-container .cbi-section-table > thead,
  #cbi-json-container .cbi-section-table > tbody,
  #cbi-json-container .cbi-section-table > tfoot {
    display: block;
    width: 100%;
  }
  #cbi-json-container .cbi-section-table > thead {
    display: none;
  }
  #cbi-json-container .cbi-section-table tbody tr.cbi-section-table-row {
    display: flex;
    flex-direction: column;
    flex-wrap: nowrap;
    width: 100%;
    margin: 0 0 0.75rem;
    padding: 0.3rem 0;
    border: 1px solid var(--border-subtle, #e3e8f0);
    border-radius: 0.65rem;
    overflow: hidden;
    box-shadow: 0 1px 3px rgba(0, 0, 0, 0.08);
  }
  #cbi-json-container .cbi-section-table tbody tr.cbi-section-table-row > td {
    display: block;
    flex: 1 1 100%;
    width: 100% !important;
    min-width: 0 !important;
    max-width: 100%;
    padding: 0.45rem 0.8rem;
    border-top: 0;
    text-align: left !important;
    font-size: 0.9rem;
    line-height: 1.5;
  }
  #cbi-json-container .cbi-section-table tbody tr.cbi-section-table-row > td[data-title]::before {
    display: block;
    margin-bottom: 0.15rem;
    font-size: 0.75rem;
    font-weight: 600;
    color: var(--text-muted, #7c8798);
  }
  #cbi-json-container .cbi-section-table tbody tr.cbi-section-table-row.dm-selected {
    border-color: var(--primary, #3b74d9);
    box-shadow: 0 0 0 2px rgba(59, 125, 233, 0.18);
  }
  #cbi-json-container .cbi-section-table tbody tr.cbi-section-table-row.dm-selected > td:first-child {
    box-shadow: none;
  }
  #cbi-json-container .cbi-section-table tfoot.cbi-section-tfoot,
  #cbi-json-container .cbi-section-table tfoot.cbi-section-tfoot > tr,
  #cbi-json-container .cbi-section-table .cbi-section-table-footer {
    display: flex;
    flex-wrap: wrap;
    justify-content: center;
    align-items: center;
    gap: 0.25rem 1rem;
    width: 100%;
    padding: 0.35rem 0.5rem;
  }
  #cbi-json-container .cbi-section-table tfoot.cbi-section-tfoot td,
  #cbi-json-container .cbi-section-table .cbi-section-table-footer td {
    display: block;
    flex: 0 1 auto;
    width: auto !important;
    min-width: 0;
    padding: 0.2rem 0.35rem;
    border-top: 0;
    text-align: center !important;
  }
  #cbi-json-container .cbi-section-table .cbi-section-table-footer td:empty {
    display: none;
  }
  #inspect-output-text {
    max-width: 100%;
    height: 8rem;
  }
}

/* ---------- Small phones: <= 600px (docker buttons only) ---------- */
@media screen and (max-width: 600px) {
  #cbi-json-prune .dm-action-bar .btn,
  #cbi-json-container .dm-create-bar .btn {
    min-height: 2.5rem;
    padding: 0.55rem 0.9rem;
    font-size: 0.875rem;
  }
}

/* ---------- Narrow Android phones: <= 420px (docker page only) ---------- */
@media screen and (max-width: 420px) {
  #cbi-json-prune .dm-action-bar,
  #cbi-json-container .cbi-section-create.dm-create-bar {
    display: flex;
    flex-wrap: wrap;
    gap: 0.45rem;
  }
  #cbi-json-prune .dm-action-bar .btn,
  #cbi-json-container .dm-create-bar .btn {
    flex: 0 0 calc(50% - 0.25rem);
    max-width: calc(50% - 0.25rem);
    min-width: 0;
    padding: 0.55rem 0.5rem;
    font-size: 0.85rem;
    white-space: normal;
    text-align: center;
    justify-content: center;
  }
  #cbi-json-container .cbi-section-create.dm-create-bar > * {
    max-width: 100%;
  }
  #inspect-output-text {
    height: 7rem;
    font-size: 0.775rem;
  }
}
`;

function ensurePageStyles() {
	if (typeof document === 'undefined' || !document.head || typeof document.createElement !== 'function')
		return;
	if (document.getElementById('sl3000-docker-page-style'))
		return;
	const style = document.createElement('style');
	style.id = 'sl3000-docker-page-style';
	style.textContent = PAGE_CSS;
	document.head.appendChild(style);
}

return dm2.dv.extend({
	load() {
		return Promise.all([
			dm2.container_list({query: {all: true}}),
			dm2.image_list({query: {all: true}}),
			dm2.network_list({query: {all: true}}),
		]);
	},

	render([containers, images, networks]) {
		ensurePageStyles();
		if (containers?.code !== 200) {
			return E('div', {}, [ containers?.body?.message ]);
		}

		let container_list = containers.body;
		let network_list = networks.body;
		let image_list = images.body;

		const view = this;
		let containerTable;


		const m = new form.JSONMap({container: view.getContainersTable(container_list, image_list, network_list), prune: {}},
			_('Docker - Containers'),
			_('This page displays all docker Containers that have been created on the connected docker host.') + '<br />' +
			_('Note: docker provides no container import facility.'));
		m.submit = false;
		m.reset = false;

		let s, o;


		let pollPending = null;
		let conSec = null;
		const calculateTotals = () => {
			return {
				running_total: Array.isArray(container_list) ?
					container_list.filter(c => c?.State === 'running').length : 0,
				paused_total: Array.isArray(container_list) ?
					container_list.filter(c => c?.State === 'paused').length : 0,
				stopped_total: Array.isArray(container_list) ?
					container_list.filter(c => ['exited', 'created'].includes(c?.State)).length : 0
			};
		};

		/* ---------- 选中容器 + 顶部/底部文字按钮工具栏 ---------- */
		const getContainerList = () => (Array.isArray(container_list) ? container_list : []);
		let selectedId = view._selectedContainerId || null;
		let toolbarButtons = [];

		const getSelectedContainer = () => {
			const list = getContainerList();
			if (list.length === 0) {
				selectedId = null;
				return null;
			}
			let cont = list.find(c => c && c.Id === selectedId) || null;
			if (!cont) {
				cont = list[0];
				selectedId = cont.Id;
			}
			view._selectedContainerId = selectedId;
			return cont;
		};

		const isActiveState = (cont) => !!cont &&
			(cont.State === 'running' || cont.State === 'paused' || cont.State === 'restarting');

		const actInspect = (cont) => view.executeDockerAction(
			dm2.container_inspect, { id: cont.Id }, dm2.ActionTypes['inspect'].i18n,
			{ showOutput: true, showSuccess: false });
		const actEdit = (cont) => { window.location.href = `${view.dockerman_url}/container/${cont.Id}`; };
		const actRemove = (cont) => view.executeDockerAction(
			dm2.container_remove, { id: cont.Id, query: { force: false } },
			dm2.ActionTypes['remove'].i18n, { showOutput: true, showSuccess: false });
		const actForceRemove = (cont) => view.executeDockerAction(
			dm2.container_remove, { id: cont.Id, query: { force: true } },
			_('Force Remove'), { showOutput: true, showSuccess: false });
		const actStop = (cont) => view.executeDockerAction(
			dm2.container_stop, { id: cont.Id }, dm2.Types['container'].sub['stop'].i18n,
			{ showOutput: true, showSuccess: false });
		const actRestart = (cont) => view.executeDockerAction(
			dm2.container_restart, { id: cont.Id }, _('Restart'),
			{ showOutput: true, showSuccess: false });
		const actExport = (cont) => { window.location.href = `${view.dockerman_url}/container/export/${cont.Id}`; };
		const actKill = (cont) => view.executeDockerAction(
			dm2.container_kill, { id: cont.Id }, dm2.Types['container'].sub['kill'].i18n,
			{ showOutput: true, showSuccess: false });

		const getPauseAction = (cont) => {
			if (cont.State === 'running')
				return { label: _('暂停'), title: _('Pause this container'), run: () => view.executeDockerAction(
					dm2.container_pause, { id: cont.Id }, dm2.Types['container'].sub['pause'].i18n,
					{ showOutput: true, showSuccess: false }) };
			if (cont.State === 'paused')
				return { label: _('继续'), title: _('Unpause this container'), run: () => view.executeDockerAction(
					dm2.container_unpause, { id: cont.Id }, dm2.Types['container'].sub['unpause'].i18n,
					{ showOutput: true, showSuccess: false }) };
			return { label: _('启动'), title: _('Start this container'), run: () => view.executeDockerAction(
				dm2.container_start, { id: cont.Id }, dm2.Types['container'].sub['start'].i18n,
				{ showOutput: true, showSuccess: false }) };
		};

		let mapRoot = null;

		const topActions = () => [
			{ name: 'inspect', label: _('日志'), title: dm2.ActionTypes['inspect'].i18n, cls: 'cbi-button-neutral', run: actInspect },
			{ name: 'edit', label: _('编辑'), title: _('Edit this container'), cls: 'cbi-button-action', run: actEdit },
			{ name: 'remove', label: _('删除'), title: dm2.ActionTypes['remove'].i18n, cls: 'cbi-button-negative', run: actRemove },
			{ name: 'force_remove', label: _('强制删除'), title: dm2.ActionTypes['force_remove'].i18n, cls: 'cbi-button-negative', run: actForceRemove },
		];

		const bottomActions = () => [
			{ name: 'stop', label: _('停止'), title: _('Stop this container'), cls: 'cbi-button-action', run: actStop, enabled: isActiveState },
			{ name: 'restart', label: _('重启'), title: _('Restart this container'), cls: 'cbi-button-neutral', run: actRestart },
			{ name: 'pause', label: _('暂停'), title: _('Pause this container'), cls: 'cbi-button-neutral', run: (cont) => getPauseAction(cont).run() },
			{ name: 'export', label: _('导出'), title: _('Export this container'), cls: 'cbi-button-neutral', run: actExport },
			{ name: 'kill', label: _('强制终止'), title: _('Kill this container'), cls: 'cbi-button-negative', run: actKill, enabled: isActiveState },
		];

		const makeActionButton = (def) => {
			const node = E('button', {
				'type': 'button',
				'class': 'btn ' + def.cls,
				'click': () => {
					const cont = getSelectedContainer();
					if (!cont) return;
					return def.run(cont);
				}
			}, [ def.label ]);
			return { def: def, node: node };
		};

		const refreshToolbar = () => {
			const cont = getSelectedContainer();
			for (const b of toolbarButtons) {
				const def = b.def;
				let label = def.label;
				let title = def.title;
				if (def.name === 'pause' && cont) {
					const pa = getPauseAction(cont);
					label = pa.label;
					title = pa.title;
				}
				b.node.textContent = label;
				b.node.title = title;
				b.node.disabled = !cont || (typeof def.enabled === 'function' && !def.enabled(cont));
			}
			const mapEl = document.getElementById('cbi-json') || mapRoot;
			if (mapEl) {
				mapEl.querySelectorAll('#cbi-json-container tbody tr.cbi-section-table-row').forEach(tr => {
					tr.classList.toggle('dm-selected', !!cont && tr.dataset.containerId === cont.Id);
				});
			}
		};

		const decorateMap = (mapEl) => {
			if (!mapEl) return mapEl;
			mapRoot = mapEl;
			toolbarButtons = [];

			/* 顶部：放到“容器概览”行的单元格内，紧跟红色按钮（prune） */
			const pruneSection = mapEl.querySelector('#cbi-json-prune');
			if (pruneSection) {
				const output = pruneSection.querySelector('output');
				const host = (output && output.parentElement) || pruneSection.querySelector('td') || pruneSection;
				const bar = E('span', { 'class': 'dm-action-bar' });
				topActions().forEach(def => {
					const b = makeActionButton(def);
					toolbarButtons.push(b);
					bar.appendChild(b.node);
				});
				host.appendChild(bar);
			}

			/* 底部：放到“创建”按钮所在的 .cbi-section-create 里，紧跟“创建” */
			const createBar = mapEl.querySelector('#cbi-json-container .cbi-section-create');
			if (createBar) {
				bottomActions().forEach(def => {
					const b = makeActionButton(def);
					toolbarButtons.push(b);
					createBar.appendChild(b.node);
				});
				createBar.classList.add('dm-create-bar');
			}

			/* 行点击选中：工具栏按钮作用于被选中的容器（默认第一个） */
			const rows = mapEl.querySelectorAll('#cbi-json-container tbody tr.cbi-section-table-row');
			rows.forEach(tr => {
				const sid = tr.getAttribute('data-sid') ?? tr.getAttribute('data-section-id');
				const cont = view._containersBySid ? view._containersBySid[sid] : null;
				if (!cont || !cont.Id) return;
				tr.dataset.containerId = cont.Id;
				tr.classList.add('dm-selectable');
				tr.addEventListener('click', (ev) => {
					if (ev.target && ev.target.closest &&
						ev.target.closest('a, button, input, select, textarea, label'))
						return;
					selectedId = cont.Id;
					view._selectedContainerId = cont.Id;
					refreshToolbar();
				});
			});

			refreshToolbar();
			return mapEl;
		};

		const refresh = () => {
			if (pollPending) return pollPending;
			pollPending = view.load().then(([containers2, images2, networks2]) => {
				image_list = images2.body;
				container_list = containers2.body;
				network_list = networks2.body;
				m.data = new m.data.constructor({ container: view.getContainersTable(container_list, image_list, network_list), prune: {} });

				const totals = calculateTotals();
				if (conSec) {
					conSec.footer = [
						`${_('Total')} ${container_list.length}`,
						[
							`${_('Running')} ${totals.running_total}`,
							E('br'),
							`${_('Paused')} ${totals.paused_total}`,
							E('br'),
							`${_('Stopped')} ${totals.stopped_total}`,
						],
						'',
						'',
					];
				}
				
				return m.render().then(decorateMap);
			}).catch((err) => { console.warn(err) }).finally(() => { pollPending = null });
			return pollPending;
		};

		s = m.section(form.TableSection, 'prune', _('Containers overview'), null);
		s.addremove = false;
		s.anonymous = true;

		const prune = s.option(form.Button, '_prune', null);
		prune.inputtitle = `${dm2.ActionTypes['prune'].i18n} ${dm2.ActionTypes['prune'].e}`;
		prune.inputstyle = 'negative';
		prune.onclick = L.bind(function(section_id, ev) {
			return this.super('handleXHRTransfer', [{
				q_params: {  },
				commandCPath: '/containers/prune',
				commandDPath: '/containers/prune',
				commandTitle: dm2.ActionTypes['prune'].i18n,
				onUpdate: (msg) => {
					try {
						if(msg.error)
							ui.addTimeLimitedNotification(dm2.ActionTypes['prune'].i18n, msg.error, 7000, 'error');

						const output = JSON.stringify(msg, null, 2) + '\n';
						view.insertOutput(output);
					} catch { }
				},
				noFileUpload: true,
			}]);
		}, this);

		const totals = calculateTotals();
		let running_total = totals.running_total;
		let paused_total = totals.paused_total;
		let stopped_total = totals.stopped_total;

		conSec = m.section(form.TableSection, 'container');
		conSec.anonymous = true;
		conSec.nodescriptions = true;
		conSec.addremove = true;
		conSec.sortable = true;
		conSec.filterrow = true;
		conSec.addbtntitle = `${dm2.ActionTypes['create'].i18n} ${dm2.ActionTypes['create'].e}`;
		conSec.footer = [
			`${_('Total')} ${container_list.length}`,
			[
				`${_('Running')} ${running_total}`,
				E('br'),
				`${_('Paused')} ${paused_total}`,
				E('br'),
				`${_('Stopped')} ${stopped_total}`,
			],
			'',
			'',
		];

		conSec.handleAdd = function(section_id, ev) {
			window.location.href = `${view.dockerman_url}/container_new`;
		};

		conSec.renderRowActions = function(sid) {
			/* 操作按钮已移到顶部/底部文字工具栏，表格行不再放按钮列 */
			return E([]);
		}

		o = conSec.option(form.DummyValue, 'cid', _('Container'));
		o = conSec.option(form.DummyValue, 'State', _('State'));
		o = conSec.option(form.DummyValue, 'Networks', _('Networks'));
		o.rawhtml = true;
		o = conSec.option(form.DummyValue, 'Ports', _('Ports'));
		o.rawhtml = true;
		o = conSec.option(form.DummyValue, 'Command', _('Command'));
		o.width = 200;
		o = conSec.option(form.DummyValue, 'Created', _('Created'));

		poll.add(L.bind(() => { refresh(); }, this), 10);

		this.insertOutputFrame(conSec, m);
		return m.render().then(decorateMap);

	},

	buildContainerActions(cont, idx) {
		const view = this;
		const isRunning = cont?.State === 'running';
		const isRestarting = cont?.State === 'restarting';
		const isPaused = cont?.State === 'paused';
		const btns = [
			E('button', {
				'class': 'cbi-button view',
				'title': dm2.ActionTypes['inspect'].i18n,
				'click': () => view.executeDockerAction(
					dm2.container_inspect,
					{id: cont.Id},
					dm2.ActionTypes['inspect'].i18n,
					{showOutput: true, showSuccess: false}
				)
			}, [dm2.ActionTypes['inspect'].e]),

			E('button', {
				'class': 'cbi-button cbi-button-positive edit',
				'title': _('Edit this container'),
				'click': () => window.location.href = `${view.dockerman_url}/container/${cont?.Id}`
			}, [dm2.ActionTypes['edit'].e]),

			(() => {
				const icon = isRunning
					? dm2.Types['container'].sub['pause'].e
					: (isPaused 
						? dm2.Types['container'].sub['unpause'].e
						: dm2.Types['container'].sub['start'].e);
				const title = isRunning
					? _('Pause this container')
					: (isPaused ? _('Unpause this container') : _('Start this container'));
				const handler = isRunning
					? () => view.executeDockerAction(
							dm2.container_pause,
							{id: cont.Id},
							dm2.Types['container'].sub['pause'].i18n,
							{showOutput: true, showSuccess: false}
						)
					: (isPaused ? () => view.executeDockerAction(
							dm2.container_unpause,
							{id: cont.Id},
							dm2.Types['container'].sub['unpause'].i18n,
							{showOutput: true, showSuccess: false}
						) : () => view.executeDockerAction(
							dm2.container_start,
							{id: cont.Id},
							dm2.Types['container'].sub['start'].i18n,
							{showOutput: true, showSuccess: false}
						));
				const btnClass = isRunning ? 'cbi-button cbi-button-neutral' : 'cbi-button cbi-button-positive start';

				return E('button', {
					'class': btnClass,
					'title': title,
					'click': handler,
				}, [icon]);
			})(),

			E('button', {
				'class': 'cbi-button cbi-button-neutral restart',
				'title': _('Restart this container'),
				'click': () => view.executeDockerAction(
					dm2.container_restart,
					{id: cont.Id},
					_('Restart'),
					{showOutput: true, showSuccess: false}
				)
			}, [dm2.Types['container'].sub['restart'].e]),

			E('button', {
				'class': 'cbi-button cbi-button-neutral stop',
				'title': _('Stop this container'),
				'click': () => view.executeDockerAction(
					dm2.container_stop,
					{id: cont.Id},
					dm2.Types['container'].sub['stop'].i18n,
					{showOutput: true, showSuccess: false}
				),
				'disabled' : !(isRunning || isPaused || isRestarting) ? true : null
			}, [dm2.Types['container'].sub['stop'].e]),

			E('button', {
				'class': 'cbi-button cbi-button-negative kill',
				'title': _('Kill this container'),
				'click': () => view.executeDockerAction(
					dm2.container_kill,
					{id: cont.Id},
					dm2.Types['container'].sub['kill'].i18n,
					{showOutput: true, showSuccess: false}
				),
				'disabled' : !(isRunning || isPaused || isRestarting) ? true : null
			}, [dm2.Types['container'].sub['kill'].e]),

			E('button', {
				'class': 'cbi-button cbi-button-neutral export',
				'title': _('Export this container'),
				'click': () => {
					window.location.href = `${view.dockerman_url}/container/export/${cont.Id}`;
				}
			}, [dm2.Types['container'].sub['export'].e]),

			E('div', {
				'style': 'width: 20px',
				// Some safety margin for mis-clicks
			}, [' ']),

			E('button', {
				'class': 'cbi-button cbi-button-negative remove',
				'title': dm2.ActionTypes['remove'].i18n,
				'click': () => view.executeDockerAction(
					dm2.container_remove,
					{id: cont.Id, query: { force: false }},
					dm2.ActionTypes['remove'].i18n,
					{showOutput: true, showSuccess: false}
				)
			}, [dm2.ActionTypes['remove'].e]),

			E('button', {
				'class': 'cbi-button cbi-button-negative important remove',
				'title': dm2.ActionTypes['force_remove'].i18n,
				'click': () => view.executeDockerAction(
					dm2.container_remove,
					{id: cont.Id, query: { force: true }},
					_('Force Remove'),
					{showOutput: true, showSuccess: false}
				)
			}, [dm2.ActionTypes['force_remove'].e]),
		];

		return E('td', { 
			'class': 'td',
		}, E('div', btns));
	},

	buildPortLinks(ports) {
		// cont.Ports[] from GET /containers/json — flat array.
		// Published ports have {IP, PrivatePort, PublicPort, Type}.
		// Exposed-only ports omit IP and PublicPort: {PrivatePort, Type}.
		if (!Array.isArray(ports) || ports.length === 0) return '';

		const LOCAL_IPS = new Set(['0.0.0.0', '::']);

		// Sort: published (has PublicPort) before exposed-only, then by PrivatePort
		const sorted = [...ports].sort((a, b) => {
			const aHasPub = a.PublicPort ? 1 : 0;
			const bHasPub = b.PublicPort ? 1 : 0;
			if (aHasPub !== bHasPub) return bHasPub - aHasPub;
			return (a.PrivatePort || 0) - (b.PrivatePort || 0);
		});

		const lines = sorted.map(p => {
			const ip   = p.IP || '';
			const pub  = p.PublicPort || '';
			const priv = p.PrivatePort || '';
			const type = p.Type || '';

			const isIPv6    = ip.includes(':');
			const isLocal   = LOCAL_IPS.has(ip);
			const displayIp = isIPv6 ? `[${ip}]` : ip;

			let label;
			if (pub && ip)  label = `${displayIp}:${pub}->${priv}/${type}`;
			else if (pub)   label = `${pub}->${priv}/${type}`;
			else            label = `${priv}/${type}`;

			// Clickable link for published TCP ports only
			if (type === 'tcp' && pub) {
				const host = isLocal ? window.location.hostname : displayIp;
				return E('div', {}, [
					E('a', {
						href: `http://${host}:${pub}`,
						target: '_blank',
						rel: 'noopener noreferrer',
						title: _('Open in browser'),
					}, [label]),
				]);
			}

			return E('div', {}, [label]);
		});

		return E('div', {}, lines);
	},

	handleSave: null,
	handleSaveApply: null,
	handleReset: null,

	getContainersTable(containers, image_list, network_list) {
		const data = [];
		const bySid = {};
		this._containersBySid = bySid;

		const contList = Array.isArray(containers) ? containers : [];

		for (let idx = 0; idx < contList.length; idx++) {
			const cont = contList[idx];
			bySid['container' + idx] = cont;

			// build Container ID: xxxxxxx image: xxxx
			const names = Array.isArray(cont?.Names) ? cont.Names : [];
			const cleanedNames = names
				.map(n => (typeof n === 'string' ? n.substring(1) : ''))
				.filter(Boolean)
				.join(', ');
			const statusColorName = this.wrapStatusText(cleanedNames, cont.State, 'font-weight:600;');
			const imageName = this.getImageFirstTag(image_list, cont.ImageID);
			const shortId = (cont?.Id || '').substring(0, 12);

			const cid = E('div', {}, [
					E('a', { href: `container/${cont.Id}`, title: dm2.ActionTypes['edit'].i18n }, [
						statusColorName,
						E('div', { 'style': 'font-size: 0.9em; font-family: monospace; ' }, [`ID: ${shortId}`]),
					]),
				E('div', { 'style': 'font-size: 0.85em;' }, [`${dm2.Types['image'].i18n}: ${imageName}`]),
			])

			// Just push plain data objects without UCI metadata
			data.push({
				...cont,
				cid: cid,
				_shortId: (cont?.Id || '').substring(0, 12),
				Networks: this.parseNetworkLinksForContainer(network_list, cont?.NetworkSettings?.Networks || {}, true),
				Created: this.buildTimeString(cont?.Created) || '',
				Ports: this.buildPortLinks(cont.Ports),
			});
		}

		return data;
	},

});
'use strict';
'require form';
'require fs';
'require poll';
'require ui';
'require dockerman.common as dm2';

/*
Copyright 2026
Docker manager JS for Luci by Paul Donald <newtwen+github@gmail.com> 
Based on Docker Lua by lisaac <https://github.com/lisaac/luci-app-dockerman>
LICENSE: GPLv2.0
*/

/* API v1.52:

GET /containers/{id}/json: the NetworkSettings no longer returns the deprecated
 Bridge, HairpinMode, LinkLocalIPv6Address, LinkLocalIPv6PrefixLen,
 SecondaryIPAddresses, SecondaryIPv6Addresses, EndpointID, Gateway,
 GlobalIPv6Address, GlobalIPv6PrefixLen, IPAddress, IPPrefixLen, IPv6Gateway,
 and MacAddress fields. These fields were deprecated in API v1.21 (docker
 v1.9.0) but kept around for backward compatibility.

*/

return dm2.dv.extend({
	load() {
		return Promise.all([
			dm2.container_list({query: {all: true}}),
			dm2.image_list({query: {all: true}}),
			dm2.network_list({query: {all: true}}),
		]);
	},

	render([containers, images, networks]) {
		if (containers?.code !== 200) {
			return E('div', {}, [ containers?.body?.message ]);
		}

		let container_list = containers.body;
		let network_list = networks.body;
		let image_list = images.body;

		const view = this;
		let containerTable;


		const m = new form.JSONMap({container: view.getContainersTable(container_list, image_list, network_list), prune: {}},
			_('Docker - Containers'),
			_('This page displays all docker Containers that have been created on the connected docker host.') + '<br />' +
			_('Note: docker provides no container import facility.'));
		m.submit = false;
		m.reset = false;

		let s, o;


		let pollPending = null;
		let conSec = null;
		const calculateTotals = () => {
			return {
				running_total: Array.isArray(container_list) ?
					container_list.filter(c => c?.State === 'running').length : 0,
				paused_total: Array.isArray(container_list) ?
					container_list.filter(c => c?.State === 'paused').length : 0,
				stopped_total: Array.isArray(container_list) ?
					container_list.filter(c => ['exited', 'created'].includes(c?.State)).length : 0
			};
		};

		/* ---------- 选中容器 + 顶部/底部文字按钮工具栏 ---------- */
		const getContainerList = () => (Array.isArray(container_list) ? container_list : []);
		let selectedId = view._selectedContainerId || null;
		let toolbarButtons = [];

		const getSelectedContainer = () => {
			const list = getContainerList();
			if (list.length === 0) {
				selectedId = null;
				return null;
			}
			let cont = list.find(c => c && c.Id === selectedId) || null;
			if (!cont) {
				cont = list[0];
				selectedId = cont.Id;
			}
			view._selectedContainerId = selectedId;
			return cont;
		};

		const isActiveState = (cont) => !!cont &&
			(cont.State === 'running' || cont.State === 'paused' || cont.State === 'restarting');

		const actInspect = (cont) => view.executeDockerAction(
			dm2.container_inspect, { id: cont.Id }, dm2.ActionTypes['inspect'].i18n,
			{ showOutput: true, showSuccess: false });
		const actEdit = (cont) => { window.location.href = `${view.dockerman_url}/container/${cont.Id}`; };
		const actRemove = (cont) => view.executeDockerAction(
			dm2.container_remove, { id: cont.Id, query: { force: false } },
			dm2.ActionTypes['remove'].i18n, { showOutput: true, showSuccess: false });
		const actForceRemove = (cont) => view.executeDockerAction(
			dm2.container_remove, { id: cont.Id, query: { force: true } },
			_('Force Remove'), { showOutput: true, showSuccess: false });
		const actStop = (cont) => view.executeDockerAction(
			dm2.container_stop, { id: cont.Id }, dm2.Types['container'].sub['stop'].i18n,
			{ showOutput: true, showSuccess: false });
		const actRestart = (cont) => view.executeDockerAction(
			dm2.container_restart, { id: cont.Id }, _('Restart'),
			{ showOutput: true, showSuccess: false });
		const actExport = (cont) => { window.location.href = `${view.dockerman_url}/container/export/${cont.Id}`; };
		const actKill = (cont) => view.executeDockerAction(
			dm2.container_kill, { id: cont.Id }, dm2.Types['container'].sub['kill'].i18n,
			{ showOutput: true, showSuccess: false });

		const getPauseAction = (cont) => {
			if (cont.State === 'running')
				return { label: _('暂停'), title: _('Pause this container'), run: () => view.executeDockerAction(
					dm2.container_pause, { id: cont.Id }, dm2.Types['container'].sub['pause'].i18n,
					{ showOutput: true, showSuccess: false }) };
			if (cont.State === 'paused')
				return { label: _('继续'), title: _('Unpause this container'), run: () => view.executeDockerAction(
					dm2.container_unpause, { id: cont.Id }, dm2.Types['container'].sub['unpause'].i18n,
					{ showOutput: true, showSuccess: false }) };
			return { label: _('启动'), title: _('Start this container'), run: () => view.executeDockerAction(
				dm2.container_start, { id: cont.Id }, dm2.Types['container'].sub['start'].i18n,
				{ showOutput: true, showSuccess: false }) };
		};

		let mapRoot = null;

		const topActions = () => [
			{ name: 'inspect', label: _('日志'), title: dm2.ActionTypes['inspect'].i18n, cls: 'cbi-button-neutral', run: actInspect },
			{ name: 'edit', label: _('编辑'), title: _('Edit this container'), cls: 'cbi-button-action', run: actEdit },
			{ name: 'remove', label: _('删除'), title: dm2.ActionTypes['remove'].i18n, cls: 'cbi-button-negative', run: actRemove },
			{ name: 'force_remove', label: _('强制删除'), title: dm2.ActionTypes['force_remove'].i18n, cls: 'cbi-button-negative', run: actForceRemove },
		];

		const bottomActions = () => [
			{ name: 'stop', label: _('停止'), title: _('Stop this container'), cls: 'cbi-button-action', run: actStop, enabled: isActiveState },
			{ name: 'restart', label: _('重启'), title: _('Restart this container'), cls: 'cbi-button-neutral', run: actRestart },
			{ name: 'pause', label: _('暂停'), title: _('Pause this container'), cls: 'cbi-button-neutral', run: (cont) => getPauseAction(cont).run() },
			{ name: 'export', label: _('导出'), title: _('Export this container'), cls: 'cbi-button-neutral', run: actExport },
			{ name: 'kill', label: _('强制终止'), title: _('Kill this container'), cls: 'cbi-button-negative', run: actKill, enabled: isActiveState },
		];

		const makeActionButton = (def) => {
			const node = E('button', {
				'type': 'button',
				'class': 'btn ' + def.cls,
				'click': () => {
					const cont = getSelectedContainer();
					if (!cont) return;
					return def.run(cont);
				}
			}, [ def.label ]);
			return { def: def, node: node };
		};

		const refreshToolbar = () => {
			const cont = getSelectedContainer();
			for (const b of toolbarButtons) {
				const def = b.def;
				let label = def.label;
				let title = def.title;
				if (def.name === 'pause' && cont) {
					const pa = getPauseAction(cont);
					label = pa.label;
					title = pa.title;
				}
				b.node.textContent = label;
				b.node.title = title;
				b.node.disabled = !cont || (typeof def.enabled === 'function' && !def.enabled(cont));
			}
			const mapEl = document.getElementById('cbi-json') || mapRoot;
			if (mapEl) {
				mapEl.querySelectorAll('#cbi-json-container tbody tr.cbi-section-table-row').forEach(tr => {
					tr.classList.toggle('dm-selected', !!cont && tr.dataset.containerId === cont.Id);
				});
			}
		};

		const decorateMap = (mapEl) => {
			if (!mapEl) return mapEl;
			mapRoot = mapEl;
			toolbarButtons = [];

			/* 顶部：放到“容器概览”行的单元格内，紧跟红色按钮（prune） */
			const pruneSection = mapEl.querySelector('#cbi-json-prune');
			if (pruneSection) {
				const output = pruneSection.querySelector('output');
				const host = (output && output.parentElement) || pruneSection.querySelector('td') || pruneSection;
				const bar = E('span', { 'class': 'dm-action-bar' });
				topActions().forEach(def => {
					const b = makeActionButton(def);
					toolbarButtons.push(b);
					bar.appendChild(b.node);
				});
				host.appendChild(bar);
			}

			/* 底部：放到“创建”按钮所在的 .cbi-section-create 里，紧跟“创建” */
			const createBar = mapEl.querySelector('#cbi-json-container .cbi-section-create');
			if (createBar) {
				bottomActions().forEach(def => {
					const b = makeActionButton(def);
					toolbarButtons.push(b);
					createBar.appendChild(b.node);
				});
				createBar.classList.add('dm-create-bar');
			}

			/* 行点击选中：工具栏按钮作用于被选中的容器（默认第一个） */
			const rows = mapEl.querySelectorAll('#cbi-json-container tbody tr.cbi-section-table-row');
			rows.forEach(tr => {
				const sid = tr.getAttribute('data-sid') ?? tr.getAttribute('data-section-id');
				const cont = view._containersBySid ? view._containersBySid[sid] : null;
				if (!cont || !cont.Id) return;
				tr.dataset.containerId = cont.Id;
				tr.classList.add('dm-selectable');
				tr.addEventListener('click', (ev) => {
					if (ev.target && ev.target.closest &&
						ev.target.closest('a, button, input, select, textarea, label'))
						return;
					selectedId = cont.Id;
					view._selectedContainerId = cont.Id;
					refreshToolbar();
				});
			});

			refreshToolbar();
			return mapEl;
		};

		const refresh = () => {
			if (pollPending) return pollPending;
			pollPending = view.load().then(([containers2, images2, networks2]) => {
				image_list = images2.body;
				container_list = containers2.body;
				network_list = networks2.body;
				m.data = new m.data.constructor({ container: view.getContainersTable(container_list, image_list, network_list), prune: {} });

				const totals = calculateTotals();
				if (conSec) {
					conSec.footer = [
						`${_('Total')} ${container_list.length}`,
						[
							`${_('Running')} ${totals.running_total}`,
							E('br'),
							`${_('Paused')} ${totals.paused_total}`,
							E('br'),
							`${_('Stopped')} ${totals.stopped_total}`,
						],
						'',
						'',
					];
				}
				
				return m.render().then(decorateMap);
			}).catch((err) => { console.warn(err) }).finally(() => { pollPending = null });
			return pollPending;
		};

		s = m.section(form.TableSection, 'prune', _('Containers overview'), null);
		s.addremove = false;
		s.anonymous = true;

		const prune = s.option(form.Button, '_prune', null);
		prune.inputtitle = `${dm2.ActionTypes['prune'].i18n} ${dm2.ActionTypes['prune'].e}`;
		prune.inputstyle = 'negative';
		prune.onclick = L.bind(function(section_id, ev) {
			return this.super('handleXHRTransfer', [{
				q_params: {  },
				commandCPath: '/containers/prune',
				commandDPath: '/containers/prune',
				commandTitle: dm2.ActionTypes['prune'].i18n,
				onUpdate: (msg) => {
					try {
						if(msg.error)
							ui.addTimeLimitedNotification(dm2.ActionTypes['prune'].i18n, msg.error, 7000, 'error');

						const output = JSON.stringify(msg, null, 2) + '\n';
						view.insertOutput(output);
					} catch { }
				},
				noFileUpload: true,
			}]);
		}, this);

		const totals = calculateTotals();
		let running_total = totals.running_total;
		let paused_total = totals.paused_total;
		let stopped_total = totals.stopped_total;

		conSec = m.section(form.TableSection, 'container');
		conSec.anonymous = true;
		conSec.nodescriptions = true;
		conSec.addremove = true;
		conSec.sortable = true;
		conSec.filterrow = true;
		conSec.addbtntitle = `${dm2.ActionTypes['create'].i18n} ${dm2.ActionTypes['create'].e}`;
		conSec.footer = [
			`${_('Total')} ${container_list.length}`,
			[
				`${_('Running')} ${running_total}`,
				E('br'),
				`${_('Paused')} ${paused_total}`,
				E('br'),
				`${_('Stopped')} ${stopped_total}`,
			],
			'',
			'',
		];

		conSec.handleAdd = function(section_id, ev) {
			window.location.href = `${view.dockerman_url}/container_new`;
		};

		conSec.renderRowActions = function(sid) {
			/* 操作按钮已移到顶部/底部文字工具栏，表格行不再放按钮列 */
			return E([]);
		}

		o = conSec.option(form.DummyValue, 'cid', _('Container'));
		o = conSec.option(form.DummyValue, 'State', _('State'));
		o = conSec.option(form.DummyValue, 'Networks', _('Networks'));
		o.rawhtml = true;
		o = conSec.option(form.DummyValue, 'Ports', _('Ports'));
		o.rawhtml = true;
		o = conSec.option(form.DummyValue, 'Command', _('Command'));
		o.width = 200;
		o = conSec.option(form.DummyValue, 'Created', _('Created'));

		poll.add(L.bind(() => { refresh(); }, this), 10);

		this.insertOutputFrame(conSec, m);
		return m.render().then(decorateMap);

	},

	buildContainerActions(cont, idx) {
		const view = this;
		const isRunning = cont?.State === 'running';
		const isRestarting = cont?.State === 'restarting';
		const isPaused = cont?.State === 'paused';
		const btns = [
			E('button', {
				'class': 'cbi-button view',
				'title': dm2.ActionTypes['inspect'].i18n,
				'click': () => view.executeDockerAction(
					dm2.container_inspect,
					{id: cont.Id},
					dm2.ActionTypes['inspect'].i18n,
					{showOutput: true, showSuccess: false}
				)
			}, [dm2.ActionTypes['inspect'].e]),

			E('button', {
				'class': 'cbi-button cbi-button-positive edit',
				'title': _('Edit this container'),
				'click': () => window.location.href = `${view.dockerman_url}/container/${cont?.Id}`
			}, [dm2.ActionTypes['edit'].e]),

			(() => {
				const icon = isRunning
					? dm2.Types['container'].sub['pause'].e
					: (isPaused 
						? dm2.Types['container'].sub['unpause'].e
						: dm2.Types['container'].sub['start'].e);
				const title = isRunning
					? _('Pause this container')
					: (isPaused ? _('Unpause this container') : _('Start this container'));
				const handler = isRunning
					? () => view.executeDockerAction(
							dm2.container_pause,
							{id: cont.Id},
							dm2.Types['container'].sub['pause'].i18n,
							{showOutput: true, showSuccess: false}
						)
					: (isPaused ? () => view.executeDockerAction(
							dm2.container_unpause,
							{id: cont.Id},
							dm2.Types['container'].sub['unpause'].i18n,
							{showOutput: true, showSuccess: false}
						) : () => view.executeDockerAction(
							dm2.container_start,
							{id: cont.Id},
							dm2.Types['container'].sub['start'].i18n,
							{showOutput: true, showSuccess: false}
						));
				const btnClass = isRunning ? 'cbi-button cbi-button-neutral' : 'cbi-button cbi-button-positive start';

				return E('button', {
					'class': btnClass,
					'title': title,
					'click': handler,
				}, [icon]);
			})(),

			E('button', {
				'class': 'cbi-button cbi-button-neutral restart',
				'title': _('Restart this container'),
				'click': () => view.executeDockerAction(
					dm2.container_restart,
					{id: cont.Id},
					_('Restart'),
					{showOutput: true, showSuccess: false}
				)
			}, [dm2.Types['container'].sub['restart'].e]),

			E('button', {
				'class': 'cbi-button cbi-button-neutral stop',
				'title': _('Stop this container'),
				'click': () => view.executeDockerAction(
					dm2.container_stop,
					{id: cont.Id},
					dm2.Types['container'].sub['stop'].i18n,
					{showOutput: true, showSuccess: false}
				),
				'disabled' : !(isRunning || isPaused || isRestarting) ? true : null
			}, [dm2.Types['container'].sub['stop'].e]),

			E('button', {
				'class': 'cbi-button cbi-button-negative kill',
				'title': _('Kill this container'),
				'click': () => view.executeDockerAction(
					dm2.container_kill,
					{id: cont.Id},
					dm2.Types['container'].sub['kill'].i18n,
					{showOutput: true, showSuccess: false}
				),
				'disabled' : !(isRunning || isPaused || isRestarting) ? true : null
			}, [dm2.Types['container'].sub['kill'].e]),

			E('button', {
				'class': 'cbi-button cbi-button-neutral export',
				'title': _('Export this container'),
				'click': () => {
					window.location.href = `${view.dockerman_url}/container/export/${cont.Id}`;
				}
			}, [dm2.Types['container'].sub['export'].e]),

			E('div', {
				'style': 'width: 20px',
				// Some safety margin for mis-clicks
			}, [' ']),

			E('button', {
				'class': 'cbi-button cbi-button-negative remove',
				'title': dm2.ActionTypes['remove'].i18n,
				'click': () => view.executeDockerAction(
					dm2.container_remove,
					{id: cont.Id, query: { force: false }},
					dm2.ActionTypes['remove'].i18n,
					{showOutput: true, showSuccess: false}
				)
			}, [dm2.ActionTypes['remove'].e]),

			E('button', {
				'class': 'cbi-button cbi-button-negative important remove',
				'title': dm2.ActionTypes['force_remove'].i18n,
				'click': () => view.executeDockerAction(
					dm2.container_remove,
					{id: cont.Id, query: { force: true }},
					_('Force Remove'),
					{showOutput: true, showSuccess: false}
				)
			}, [dm2.ActionTypes['force_remove'].e]),
		];

		return E('td', { 
			'class': 'td',
		}, E('div', btns));
	},

	buildPortLinks(ports) {
		// cont.Ports[] from GET /containers/json — flat array.
		// Published ports have {IP, PrivatePort, PublicPort, Type}.
		// Exposed-only ports omit IP and PublicPort: {PrivatePort, Type}.
		if (!Array.isArray(ports) || ports.length === 0) return '';

		const LOCAL_IPS = new Set(['0.0.0.0', '::']);

		// Sort: published (has PublicPort) before exposed-only, then by PrivatePort
		const sorted = [...ports].sort((a, b) => {
			const aHasPub = a.PublicPort ? 1 : 0;
			const bHasPub = b.PublicPort ? 1 : 0;
			if (aHasPub !== bHasPub) return bHasPub - aHasPub;
			return (a.PrivatePort || 0) - (b.PrivatePort || 0);
		});

		const lines = sorted.map(p => {
			const ip   = p.IP || '';
			const pub  = p.PublicPort || '';
			const priv = p.PrivatePort || '';
			const type = p.Type || '';

			const isIPv6    = ip.includes(':');
			const isLocal   = LOCAL_IPS.has(ip);
			const displayIp = isIPv6 ? `[${ip}]` : ip;

			let label;
			if (pub && ip)  label = `${displayIp}:${pub}->${priv}/${type}`;
			else if (pub)   label = `${pub}->${priv}/${type}`;
			else            label = `${priv}/${type}`;

			// Clickable link for published TCP ports only
			if (type === 'tcp' && pub) {
				const host = isLocal ? window.location.hostname : displayIp;
				return E('div', {}, [
					E('a', {
						href: `http://${host}:${pub}`,
						target: '_blank',
						rel: 'noopener noreferrer',
						title: _('Open in browser'),
					}, [label]),
				]);
			}

			return E('div', {}, [label]);
		});

		return E('div', {}, lines);
	},

	handleSave: null,
	handleSaveApply: null,
	handleReset: null,

	getContainersTable(containers, image_list, network_list) {
		const data = [];
		const bySid = {};
		this._containersBySid = bySid;

		const contList = Array.isArray(containers) ? containers : [];

		for (let idx = 0; idx < contList.length; idx++) {
			const cont = contList[idx];
			bySid['container' + idx] = cont;

			// build Container ID: xxxxxxx image: xxxx
			const names = Array.isArray(cont?.Names) ? cont.Names : [];
			const cleanedNames = names
				.map(n => (typeof n === 'string' ? n.substring(1) : ''))
				.filter(Boolean)
				.join(', ');
			const statusColorName = this.wrapStatusText(cleanedNames, cont.State, 'font-weight:600;');
			const imageName = this.getImageFirstTag(image_list, cont.ImageID);
			const shortId = (cont?.Id || '').substring(0, 12);

			const cid = E('div', {}, [
					E('a', { href: `container/${cont.Id}`, title: dm2.ActionTypes['edit'].i18n }, [
						statusColorName,
						E('div', { 'style': 'font-size: 0.9em; font-family: monospace; ' }, [`ID: ${shortId}`]),
					]),
				E('div', { 'style': 'font-size: 0.85em;' }, [`${dm2.Types['image'].i18n}: ${imageName}`]),
			])

			// Just push plain data objects without UCI metadata
			data.push({
				...cont,
				cid: cid,
				_shortId: (cont?.Id || '').substring(0, 12),
				Networks: this.parseNetworkLinksForContainer(network_list, cont?.NetworkSettings?.Networks || {}, true),
				Created: this.buildTimeString(cont?.Created) || '',
				Ports: this.buildPortLinks(cont.Ports),
			});
		}

		return data;
	},

});
