'use strict';
'require view';
'require ui';
'require dom';
'require network/routes as routesView';
'require network/dhcp as dhcpView';
'require network/dns as dnsView';

/*
 * Merged Routing + DHCP + DNS page.
 * Combines the stock "routes", "dhcp" and "dns" views into a single page
 * under Network, using three tabs. All stock views are reused unchanged,
 * so every original option and save/apply behaviour is kept.
 *
 * The stock view.handleSave() scans every .cbi-map in #maincontent and
 * saves them all, so all maps below are persisted with one Save & Apply.
 */

return view.extend({
	load() {
		return Promise.all([
			routesView.load(),
			dhcpView.load(),
			dnsView.load(),
		]);
	},

	render([routesData, dhcpData, dnsData]) {
		return Promise.all([
			routesView.render.call(routesView, routesData),
			dhcpView.render.call(dhcpView, dhcpData),
			dnsView.render.call(dnsView, dnsData),
		]).then(([routesEl, dhcpEl, dnsEl]) => new Promise((resolve) => {
			/* Let each stock view finish its own __init__ render first so
			 * that this merged view is the final content in #view. */
			setTimeout(() => {
				const tabRoutes = E('div', {
					'data-tab': 'routes',
					'data-tab-title': _('Routing'),
					'data-tab-active': 'true',
				}, [ routesEl ]);
				const tabDhcp = E('div', {
					'data-tab': 'dhcp',
					'data-tab-title': _('DHCP'),
				}, [ dhcpEl ]);
				const tabDns = E('div', {
					'data-tab': 'dns',
					'data-tab-title': _('DNS'),
				}, [ dnsEl ]);

				const container = E('div', {}, [ tabRoutes, tabDhcp, tabDns ]);
				ui.tabs.initTabGroup([ tabRoutes, tabDhcp, tabDns ]);

				resolve(container);
			}, 0);
		}));
	}
});
