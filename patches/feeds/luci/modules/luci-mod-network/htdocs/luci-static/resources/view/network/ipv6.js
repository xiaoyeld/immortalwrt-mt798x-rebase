'use strict';
'require view';
'require form';
'require uci';
'require ui';

/*
 * Standalone IPv6 settings page.
 * Groups the global ULA prefix and per-interface IPv6 assignment options
 * that used to live inside the Interfaces page into one Network > IPv6 page.
 * Save & Apply behaviour is the standard LuCI form.Map one.
 */

return view.extend({
	load() {
		return uci.load('network');
	},

	render() {
		let m, s, o;

		m = new form.Map('network', _('IPv6'),
			_('Global IPv6 settings and per-interface IPv6 prefix assignment.'));

		/* ---- Global ULA prefix ---- */
		s = m.section(form.TypedSection, 'globals', _('Global network options'));
		s.addremove = false;
		s.anonymous = true;

		o = s.option(form.Value, 'ula_prefix', _('IPv6 ULA-Prefix'),
			_('Unique Local Address (%s) - prefix <code>fd00::/8</code>. ULA for IPv6 is analogous to IPv4 private addressing.').format(
				'<a href="https://datatracker.ietf.org/doc/html/rfc4193#section-3" target="_blank">RFC4193</a>'));
		o.datatype = 'cidr6';

		/* ---- Per-interface IPv6 assignment ---- */
		s = m.section(form.TypedSection, 'interface', _('IPv6 assignment'),
			_('Assign a part of every public IPv6 prefix to each interface.'));
		s.anonymous = true;
		s.addremove = false;

		o = s.option(form.Flag, 'delegate', _('Delegate IPv6 prefixes'),
			_('Enable downstream delegation of IPv6 prefixes available on this interface'));
		o.default = o.enabled;

		o = s.option(form.Value, 'ip6assign', _('IPv6 assignment length'),
			_('Assign a part of given length of every public IPv6-prefix to this interface'));
		o.value('', _('disabled'));
		o.value('64');
		o.datatype = 'max(128)';

		o = s.option(form.Value, 'ip6hint', _('IPv6 assignment hint'),
			_('Assign prefix parts using this hexadecimal subprefix ID for this interface.'));
		o.placeholder = '0';
		o.validate = function(section_id, value) {
			if (value == null || value == '')
				return true;
			const n = parseInt(value, 16);
			if (!/^(0x)?[0-9a-fA-F]+$/.test(value) || isNaN(n) || n >= 0xffffffff)
				return _('Expecting a hexadecimal assignment hint');
			return true;
		};
		for (let i = 33; i <= 64; i++)
			o.depends('ip6assign', String(i));

		o = s.option(form.DynamicList, 'ip6class', _('IPv6 prefix filter'),
			_('If set, downstream subnets are only allocated from the given IPv6 prefix classes.'));
		o.value('local', 'local (%s)'.format(_('Local ULA')));

		return m.render();
	}
});
