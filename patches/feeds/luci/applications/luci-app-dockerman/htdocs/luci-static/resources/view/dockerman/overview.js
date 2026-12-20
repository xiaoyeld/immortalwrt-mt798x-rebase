'use strict';
'require form';
'require fs';
'require uci';
'require dom';
'require poll';
'require rpc';
'require dockerman.common as dm2';

// docker pull / 自定义命令可能较慢，放宽本页 RPC 超时
L.env.timeout = 120;

/*
Copyright 2026
Docker manager JS for Luci by Paul Donald <newtwen+github@gmail.com>
Based on Docker Lua by lisaac <https://github.com/lisaac/luci-app-dockerman>
LICENSE: GPLv2.0

Customized: added Start button and live disk usage monitor.
*/

/**
 * Returns a Set of image IDs in use by containers
 */
function getImagesInUseByContainers(containers) {
	const inUse = new Set();
	for (const c of containers || []) {
		if (c.ImageID) inUse.add(c.ImageID);
		else if (c.Image) inUse.add(c.Image);
	}
	return inUse;
}

/**
 * Returns a Set of network IDs in use by containers
 */
function getNetworksInUseByContainers(containers) {
	const inUse = new Set();
	for (const c of containers || []) {
		const networks = c.NetworkSettings?.Networks;
		if (networks && typeof networks === 'object') {
			for (const netName in networks) {
				const net = networks[netName];
				if (net.NetworkID) inUse.add(net.NetworkID);
				else if (netName) inUse.add(netName);
			}
		}
	}
	return inUse;
}

/**
 * Returns a Set of volume mountpoints in use by containers
 */
function getVolumesInUseByContainers(containers) {
	const inUse = new Set();
	for (const c of containers || []) {
		const mounts = c.Mounts;
		if (Array.isArray(mounts)) {
			for (const m of mounts) {
				if (m.Type === 'volume' && m.Name) inUse.add(m.Name);
			}
		}
	}
	return inUse;
}

/**
 * Find the most specific (longest) mount point containing the given path.
 */
function findBestMount(mounts, path) {
	if (!path) return null;
	let best = null;
	for (const m of mounts || []) {
		if (path === m.mount || path.startsWith(m.mount === '/' ? '/' : m.mount + '/')) {
			if (!best || m.mount.length > best.mount.length)
				best = m;
		}
	}
	return best;
}

function fmtBytes(n) {
	if (!isFinite(n) || n < 0) return '-';
	return '%1024.2m'.format(n);
}

/* 自定义 Docker 命令：调用 rpcd ucode 的 docker.cli */
const dockerCli = rpc.declare({
	object: 'docker',
	method: 'cli',
	params: { cmd: '' },
});

return dm2.dv.extend({
	load() {
		if (!this._diskPollFn)
			this._diskPollFn = this.refreshDiskUsage.bind(this);
		poll.add(this._diskPollFn, 5);

		/* daemon 未启动时 dockerd RPC 会 reject; 全部吞掉换成安全默认值,
		   让 load 始终成功, 由 render 的 !running 分支显示 Start 引导页,
		   而不是整页抛出 "Failed to connect to docker host"。 */
		const emptyResp = () => ({ code: 500, headers: [], body: {} });
		return Promise.all([
			dm2.docker_version().catch(emptyResp),
			dm2.docker_info().catch(emptyResp),
			dm2.container_list().then(r => r.body || []).catch(() => []),
			dm2.image_list().then(r => r.body || []).catch(() => []),
			dm2.network_list().then(r => r.body || []).catch(() => []),
			dm2.volume_list().then(r => r.body || []).catch(() => ({ Volumes: [] })),
			dm2.callMountPoints().catch(() => []),
		]);
	},

	handleAction(name, action, ev) {
		/* 明确反馈：按钮实时显示已等待秒数，30s 硬超时，成功/失败/超时各有明确提示 */
		const btn = ev && ev.currentTarget;
		const oldLabel = btn ? btn.textContent : null;
		const TIMEOUT_MS = 30000;
		const start = Date.now();
		let tick = null, timer = null, settled = false;

		const restore = () => {
			if (tick)   { window.clearInterval(tick); tick = null; }
			if (timer)  { window.clearTimeout(timer); timer = null; }
			if (btn)    { btn.disabled = false; btn.textContent = oldLabel; }
		};

		if (btn) { btn.disabled = true; btn.textContent = _('执行中 0s…'); }
		/* 每秒刷新等待秒数，用户能清楚看到执行到哪一秒 */
		tick = window.setInterval(() => {
			const s = Math.floor((Date.now() - start) / 1000);
			if (btn) btn.textContent = _('执行中 %ds…').format(s);
		}, 1000);
		/* 硬超时保护：避免按钮永久停在“执行中”，给出明确结束反馈 */
		timer = window.setTimeout(() => {
			if (settled) return;
			settled = true;
			restore();
			L.ui.addTimeLimitedNotification(null, E('p',
				_('执行超时：/etc/init.d/%s %s 超过 %ds 仍未返回，请检查 dockerd 状态。').format(name, action, TIMEOUT_MS / 1000)),
				8000, 'warning');
		}, TIMEOUT_MS);

		return dm2.callRcInit(name, action).then(function(ret) {
			if (settled) return false;
			settled = true;
			const secs = ((Date.now() - start) / 1000).toFixed(1);
			restore();
			if (ret) {
				L.ui.addTimeLimitedNotification(null, E('p',
					_('命令失败：/etc/init.d/%s %s（耗时 %ss）').format(name, action, secs)),
					6000, 'warning');
				return false;
			}
			L.ui.addTimeLimitedNotification(null, E('p',
				_('已完成：/etc/init.d/%s %s（耗时 %ss），正在刷新…').format(name, action, secs)),
				4000, 'success');
			window.setTimeout(() => location.reload(), 1200);
			return true;
		}).catch(function(e) {
			if (settled) return false;
			settled = true;
			restore();
			const secs = ((Date.now() - start) / 1000).toFixed(1);
			/* restart/start 时 dockerd 会短暂重启导致 socket 断开，属预期：提示后延时刷新 */
			if (action === 'restart' || action === 'start') {
				L.ui.addTimeLimitedNotification(null, E('p',
					_('命令已发出：dockerd 正在重启，页面稍后自动刷新（耗时 %ss）。').format(secs)),
					5000, 'success');
				window.setTimeout(() => location.reload(), 3000);
			} else {
				L.ui.addTimeLimitedNotification(null, E('p',
					_('执行失败：/etc/init.d/%s %s（耗时 %ss）：%s').format(name, action, secs, e)),
					6000, 'warning');
			}
			return false;
		});
	},

	/* Live disk usage of the partition holding the Docker root dir */
	refreshDiskUsage() {
		const node = document.getElementById('docker-disk-monitor');
		if (!node) return Promise.resolve();

		const root = this._dataRoot;
		return dm2.callMountPoints().then(mounts => {
			const m = findBestMount(mounts, root);
			dom.content(node, null);

			if (!m) {
				node.appendChild(E('div', { 'style': 'color:#888;' },
					_('No disk data for %s').format(root || _('Docker Root Dir'))));
				return;
			}

			const used = m.size - m.avail;
			const pct = m.size > 0 ? Math.min(100, Math.round(used * 100 / m.size)) : 0;
			const color = pct >= 90 ? '#d9534f' : (pct >= 70 ? '#f0ad4e' : '#5cb85c');

			node.appendChild(E('div', {}, [
				E('div', { 'style': 'margin-bottom:4px;' }, [
					E('strong', {}, [ m.mount ]), ' — ', m.device,
				]),
				E('div', { 'style': 'height:14px; background:#eee; border-radius:7px; overflow:hidden;' }, [
					E('div', { 'style': 'height:100%; width:' + pct + '%; background:' + color + ';' }),
				]),
				E('div', { 'style': 'margin-top:4px; font-size:12px;' }, [
					_('Used %s of %s (%s%%), %s available').format(fmtBytes(used), fmtBytes(m.size), pct, fmtBytes(m.avail)),
				]),
			]));
		}).catch(() => {});
	},

	/* 执行“自定义容器”里输入的 docker 命令 */
	runDockerCli() {
		const input = document.getElementById('docker-cli-input');
		const out = document.getElementById('docker-cli-output');
		const cmd = input ? input.value.trim() : '';
		if (!cmd) {
			if (out) out.textContent = _('请至少输入一条 docker 命令。');
			return;
		}
		if (out) out.textContent = _('执行中...');

		return dockerCli({ cmd: cmd }).then(res => {
			if (!out) return;
			if (res && res.error) {
				out.textContent = _('错误：') + res.error;
				return;
			}
			let text = res?.output || '';
			if (res?.background)
				text = _('已在后台启动。') + '\n' + text;
			if (res?.code)
				text += '\n[exit ' + res.code + ']';
			out.textContent = text || _('完成（无输出）。');
		}).catch(e => {
			if (out) out.textContent = _('RPC 失败：') + e;
		});
	},

	render([version_response,
			info_response,
			container_list,
			image_list,
			network_list,
			volume_list,
			mounts,
		]) {
		const version_headers = [];
		const version_body = [];
		const info_body = [];

		let docker_ep = uci.get('dockerd', 'globals', 'hosts');
		if (docker_ep && !Array.isArray(docker_ep))
			docker_ep = [ docker_ep ];
		let isLocal = false;
		if (!docker_ep || docker_ep.length === 0 || docker_ep.map(e => String(e).includes('.sock')).filter(Boolean).length == 1)
			isLocal = true;

		const running = info_response?.code === 200;
		const info = info_response?.body || {};
		this._dataRoot = info.DockerRootDir || uci.get('dockerd', 'globals', 'data_root') || '';

		const mainContainer = E('div', { 'class': 'cbi-map' });

		mainContainer.appendChild(E('h2', { 'class': 'section-title' }, [_('docker')]));
		mainContainer.appendChild(E('div', { 'class': 'cbi-map-descr' }, [
			_('Docker overview with live disk usage monitor.'),
		]));

		/* Daemon controls: 运行中 => 停止 + 重新启动；未运行 => 启动
		   三个按钮都走真实的 rc.init，对应 /etc/init.d/dockerd <action>。 */
		if (isLocal) {
			const ctrlBtns = running ? [
				E('button', { 'class': 'btn cbi-button-action negative', 'click': (ev) => this.handleAction('dockerd', 'stop', ev) }, _('停止')),
				E('button', { 'class': 'btn cbi-button-action', 'click': (ev) => this.handleAction('dockerd', 'restart', ev) }, _('重新启动'))
			] : [
				E('button', { 'class': 'btn cbi-button-action positive', 'click': (ev) => this.handleAction('dockerd', 'start', ev) }, _('启动'))
			];
			mainContainer.appendChild(E('div', { 'class': 'cbi-section' }, [
				E('div', { 'style': 'display: flex; gap: 5px; flex-wrap: wrap;' }, ctrlBtns)
			]));
		}

		/* 自定义容器：自由添加 docker 命令并执行 */
		const cliInput = E('textarea', {
			'id': 'docker-cli-input',
			'rows': 6,
			'style': 'width:100%; box-sizing:border-box; font-family:monospace; font-size:12px;'
		}, []);
		const cliOutput = E('pre', {
			'id': 'docker-cli-output',
			'style': 'white-space:pre-wrap; word-break:break-all; background:#f5f5f5; padding:8px; min-height:40px; margin-top:8px; border:1px solid #ddd;'
		}, [ _('输出显示在这里。') ]);

		mainContainer.appendChild(E('div', { 'class': 'cbi-section' }, [
			E('h3', {}, [ _('自定义容器') ]),
			E('p', { 'class': 'cbi-map-descr' }, [
				_('在这里自由添加 docker 命令，一行一条，点击运行即可执行。只接受 docker / dockerd 命令。')
			]),
			cliInput,
			E('div', { 'style': 'margin-top:8px; display:flex; gap:5px; flex-wrap:wrap;' }, [
				E('button', {
					'class': 'btn cbi-button-action positive',
					'click': () => this.runDockerCli()
					}, _('运行')),
			]),
			cliOutput,
		]));

		/* Disk usage card - independent of daemon state */
		mainContainer.appendChild(E('div', { 'class': 'cbi-section' }, [
			E('h3', {}, [_('Disk Usage')]),
			E('div', { 'id': 'docker-disk-monitor' }),
		]));
		this.refreshDiskUsage();

		if (!running) {
			mainContainer.appendChild(E('div', { 'class': 'cbi-section' }, [
				E('p', {}, [ _('Docker daemon is not running. Click Start to launch it.') ]),
			]));
			return mainContainer;
		}

		this.parseHeaders(version_response.headers, version_headers);
		this.parseBody(version_response.body, version_body);
		this.parseBody(info_response.body, info_body);

		const view = this;
		this.concount = info?.Containers || 0;
		this.conactivecount = info?.ContainersRunning || 0;

		this.imgcount = image_list.length;
		this.imgactivecount = getImagesInUseByContainers(container_list)?.size || 0;

		this.netcount = network_list.length;
		this.netactivecount = getNetworksInUseByContainers(container_list)?.size || 0;

		this.volcount = volume_list?.Volumes?.length;
		this.volactivecount = getVolumesInUseByContainers(container_list)?.size || 0;

		this.freespace = isLocal ? mounts.find(m => m.mount === info?.DockerRootDir)?.avail || 0 : 0;
		if (isLocal && this.freespace !== 0)
			this.freespace = '(' + '%1024.2m'.format(this.freespace) + ' ' + _('Available') + ')';

		const summaryTable = new L.ui.Table(
			[_('Info'), ''],
			{ id: 'containers-table', style: 'width: 100%; table-layout: auto;' },
			[]
		);

		summaryTable.update([
			[ _('Docker Version'), version_response.body.Version ],
			[ _('Api Version'), version_response.body.ApiVersion ],
			[ _('CPUs'), info_response.body.NCPU ],
			[ _('Total Memory'), '%1024.2m'.format(info_response.body.MemTotal) ],
			[ _('Docker Root Dir'), `${info_response.body.DockerRootDir} ${ (isLocal && this.freespace) ? this.freespace : '' }` ],
			[ _('Index Server Address'), info_response.body.IndexServerAddress ],
			[ _('Registry Mirrors'), info_response.body.RegistryConfig?.Mirrors || '-' ],
		]);

		mainContainer.appendChild(E('div', { 'class': 'cbi-section' }, [
			summaryTable.render()
		]));

		const statusContainer = E('div', { style: 'display: grid; grid-template-columns: repeat(auto-fit, minmax(300px, 1fr)); gap: 15px; margin-bottom: 20px;' }, [
			this.overviewBadge(`${this.dockerman_url}/containers`,
				E('img', { src: L.resource('dockerman/containers.svg'), style: 'width: 80px; height: 80px;' }, []),
				_('Containers'), _('Total: '), view.concount, _('Running: '), view.conactivecount),
			this.overviewBadge(`${this.dockerman_url}/images`,
				E('img', { src: L.resource('dockerman/images.svg'), style: 'width: 80px; height: 80px;' }, []),
				_('Images'), _('Total: '), view.imgcount,
				view.imgactivecount ? _('In Use: ') : '', view.imgactivecount ? view.imgactivecount : ''),
			this.overviewBadge(`${this.dockerman_url}/networks`,
				E('img', { src: L.resource('dockerman/networks.svg'), style: 'width: 80px; height: 80px;' }, []),
				_('Networks'), _('Total: '), view.netcount,
				view.netactivecount ? _('In Use: ') : '', view.netactivecount ? view.netactivecount : ''),
			this.overviewBadge(`${this.dockerman_url}/volumes`,
				E('img', { src: L.resource('dockerman/volumes.svg'), style: 'width: 80px; height: 80px;' }, []),
				_('Volumes'), _('Total: '), view.volcount,
				view.volactivecount ? _('In Use: ') : '', view.volactivecount ? view.volactivecount : ''),
		]);

		mainContainer.appendChild(statusContainer);

		const m = new form.JSONMap({
			vb: version_body,
			ib: info_body
		});
		m.readonly = true;
		m.tabbed = false;

		let s;

		s = m.section(form.TableSection, 'vb', _('Version'));
		s.anonymous = true;
		s.option(form.DummyValue, 'entry', _('Name'));
		s.option(form.DummyValue, 'value', _('Value'));

		s = m.section(form.TableSection, 'ib', _('Environment'));
		s.anonymous = true;
		s.filterrow = true;
		s.option(form.DummyValue, 'entry', _('Entry'));
		s.option(form.DummyValue, 'value', _('Value'));

		return m.render()
			.then(fe => {
				mainContainer.appendChild(fe);
				return mainContainer;
			});
	},

	overviewBadge(url, resource_div, caption, total_caption, total_count, active_caption, active_count) {
		return E('a', { href: url, style: 'text-decoration: none; cursor: pointer;', title: _('Go to relevant configuration page') }, [
			E('div', { style: 'border: 1px solid #ddd; border-radius: 5px; padding: 15px; min-height: 120px; display: flex; align-items: center;' }, [
				E('div', { style: 'flex: 0 0 auto; margin-right: 15px;' }, [ resource_div ]),
				E('div', { style: 'flex: 1;' }, [
					E('div', { style: 'font-size: 20px; font-weight: bold; color: #333; margin-bottom: 8px;' }, caption),
					E('div', { style: 'font-size: 16px; margin: 4px 0;' }, [
						E('span', { style: 'color: #666; margin-right: 10px;' }, [total_caption, E('strong', { style: 'color: #0066cc;' }, total_count)])
					]),
					E('div', { style: 'font-size: 16px; margin: 4px 0;' }, [
						E('span', { style: 'color: #666;' }, [active_caption, E('strong', { style: 'color: #28a745;' }, active_count)])
					])
				])
			])
		]);
	}
});
