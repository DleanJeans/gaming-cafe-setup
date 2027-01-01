// Ability Numbers: shows each ability's live numbers (damage, healing, range...) above its HUD icon.
//
// The game does not expose ability values to scripts, so they are read from the game's own ability tooltip:
// now and then the tooltip is opened invisibly for one ability, its numbers are copied, and it is closed.
// Upgrades, spirit power and items are therefore already included.
//
// AN_HEROES (hero class name -> [hero id, ability 1..4]) is put in front of this file by tools/build.py.
(function () {
	'use strict';

	// ---------- settings ----------
	var MAX_MAIN = 3;          // highlighted tooltip boxes to show (e.g. 40 and 62)
	var MAX_EXTRA = 2;         // smaller tooltip lines to show below them (e.g. 8m close range)
	var REFRESH_SECONDS = 1.5; // one ability is re-read every this many seconds
	var DEBUG = true;          // log to the console (launch option -condebug writes game/citadel/console.log)

	var COLORS = [ // class on the tooltip's property panel -> colour; first match wins
		['prop_tech_damage', '#c98bff'], ['prop_tech_power', '#c98bff'],
		['prop_melee_damage', '#f0a030'], ['prop_bullet_damage', '#f0a030'],
		['prop_healing', '#7ce08a'], ['prop_health', '#7ce08a'], ['prop_combat_barrier', '#7ce08a']
	];
	var DEFAULT_COLOR = '#ffefd7';

	// Icon slots grow to fit their contents, so anything wider than the icon pushes the other abilities away.
	var STRIP_WIDTH = '108px'; // an icon slot is 110px wide
	var LINE_CHARS = 7;        // two numbers share a line only if they are this short together

	var TICK = 0.05;
	var PROBE_TIMEOUT = 12;    // ticks to wait for the tooltip to fill in
	var MAX_FAILURES = 20;     // consecutive failed reads before slowing down
	var BACKOFF_SECONDS = 15;
	var STRIP_ID = 'AbilityNumbersStrip';

	var ctx = $.GetContextPanel();
	var hud = null, hero = '', cache = [null, null, null, null], next = 0, failures = 0, logged = {};

	function ok(p) { return !!p && (!p.IsValid || p.IsValid()); }
	function log(msg) { if (DEBUG) $.Msg('[AbilityNumbers] ' + msg + '\n'); }
	function logOnce(msg) { if (!logged[msg]) { logged[msg] = true; log(msg); } }
	function byId(p, id) { var c = ok(p) ? p.FindChildTraverse(id) : null; return ok(c) ? c : null; }
	function byClass(p, cls) { return ok(p) ? (p.FindChildrenWithClassTraverse(cls) || []).filter(ok) : []; }
	function has(p, cls) { return ok(p) && p.BHasClass(cls); }

	// Labels can hold markup such as 8<span class="PostfixValue">m</span>.
	function plain(s) {
		return String(s === undefined || s === null ? '' : s).replace(/<[^>]*>/g, '')
			.replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim();
	}

	function findHud() {
		if (ok(hud)) return hud;
		for (var p = ctx, i = 0; ok(p) && i < 50; p = p.GetParent(), i++) if (p.id === 'Hud') return (hud = p);
		return null;
	}

	// CUtlStringToken: MurmurHash2 of the lowercased name, seed 0x31415926. Tooltip events take this number.
	function token(str) {
		str = str.toLowerCase();
		var m = 0x5bd1e995, len = str.length, h = 0x31415926 ^ len, i = 0, k;
		for (; len >= 4; i += 4, len -= 4) {
			k = str.charCodeAt(i) | (str.charCodeAt(i + 1) << 8) | (str.charCodeAt(i + 2) << 16) | (str.charCodeAt(i + 3) << 24);
			k = Math.imul(k, m); k ^= k >>> 24; k = Math.imul(k, m);
			h = Math.imul(h, m) ^ k;
		}
		if (len === 3) h ^= str.charCodeAt(i + 2) << 16;
		if (len >= 2) h ^= str.charCodeAt(i + 1) << 8;
		if (len >= 1) { h ^= str.charCodeAt(i); h = Math.imul(h, m); }
		h ^= h >>> 13; h = Math.imul(h, m); h ^= h >>> 15;
		return h >>> 0;
	}

	// ---------- who is being played ----------
	// Top bar first (gives the player slot too); the crosshair carries a hero class where there is no top bar.
	function localPlayer() {
		var found = null;
		byClass(byId(hud, 'TopBar') || hud, 'LocalPlayer').forEach(function (p) {
			var m = /^TopBarPlayer(\d+)$/.exec(String(p.id || ''));
			var badge = m && !found ? byId(p, 'HeroBadge') : null;
			if (!badge) return;
			for (var name in AN_HEROES) {
				if (AN_HEROES[name][0] === Number(badge.heroid)) found = { hero: name, slot: parseInt(m[1], 10) };
			}
		});
		if (found) return found;
		var crosshair = byId(hud, 'crosshair');
		for (var name in AN_HEROES) if (has(crosshair, name)) return { hero: name, slot: 0 };
		return null;
	}

	// ---------- reading the tooltip ----------
	function colorOf(panel) {
		for (var i = 0; i < COLORS.length; i++) if (has(panel, COLORS[i][0]) || byClass(panel, COLORS[i][0]).length) return COLORS[i][1];
		return DEFAULT_COLOR;
	}

	function readValues(container, max, out, extra) {
		var panels = ok(container) ? container.Children() || [] : [];
		for (var i = 0, n = 0; i < panels.length && n < max; i++) {
			if (!ok(panels[i]) || panels[i].visible === false) continue;
			var labels = byClass(panels[i], 'CurrentValue');
			var text = labels.length ? plain(labels[0].text).replace(/(\d)\.0+(?!\d)/, '$1') : ''; // 15.0m -> 15m
			if (!/[1-9]/.test(text)) continue; // empty, or 0 until an upgrade is bought
			out.push({ text: text, color: colorOf(panels[i]), extra: extra });
			n++;
		}
		return max - (n || 0);
	}

	function readDetails(details) {
		var main = [], extra = [];
		byClass(details, 'AbilityPropertiesBlock').forEach(function (block) {
			if (block.visible === false) return;
			readValues(byId(block, 'PromotedPropertiesContainer'), MAX_MAIN - main.length, main, false);
			readValues(byId(block, 'BasicPropertiesContainer'), MAX_EXTRA - extra.length, extra, true);
		});
		return main.concat(extra);
	}

	function norm(s) { return plain(s).toLowerCase(); }

	// Is a tooltip the player opened on screen?
	function tooltipOpen(manager) { return byClass(manager, 'TooltipVisible').length > 0; }

	// Opens the tooltip invisibly, calls done(values or null) once it has been read and closed.
	function probe(icon, ability, slot, done) {
		var manager = byId(hud, 'TooltipManager');
		if (!manager) { logOnce('no TooltipManager'); return done(null); }
		var want = norm($.Localize('#' + ability)), ticks = 0, last = '';
		if (want === norm('#' + ability) || want === norm(ability)) want = ''; // no translation: cannot check the name

		function finish(values) {
			try { $.DispatchEvent('CitadelHideAbilityDetailsTooltip', icon); } catch (e) { logOnce('hide failed: ' + e); }
			// Stay invisible until the tooltip's 0.1 s fade-out is over.
			$.Schedule(0.2, function () { if (ok(manager)) manager.style.opacity = '1'; done(values); });
		}
		function poll() {
			if (!ok(manager) || !ok(icon)) return finish(null);
			try {
				var all = byClass(manager, 'abilityDetailsTooltip');
				for (var i = 0; i < all.length; i++) {
					var names = byClass(all[i], 'AbilityName');
					var shown = names.length ? norm(names[0].text) : '';
					if (!shown || (want && shown !== want) || (!want && !has(all[i], 'TooltipVisible'))) continue;
					var values = readDetails(all[i]), now = JSON.stringify(values);
					if (now === last) return finish(values); // the same twice in a row: filled in
					last = now;
				}
			} catch (e) { logOnce('read failed: ' + e); return finish(null); }
			if (++ticks >= PROBE_TIMEOUT) { logOnce('no tooltip numbers for ' + ability); return finish(null); }
			$.Schedule(TICK, poll);
		}

		manager.style.opacity = '0';
		try { $.DispatchEvent('CitadelShowAbilityDetailsTooltip', icon, token(ability), slot); }
		catch (e) { logOnce('show failed: ' + e); return finish(null); }
		$.Schedule(TICK, poll);
	}

	// ---------- drawing ----------
	function row(strip) {
		var r = $.CreatePanel('Panel', strip, '');
		r.hittest = false;
		r.style.flowChildren = 'right';
		r.style.horizontalAlign = 'center';
		return r;
	}

	function label(r) {
		var l = $.CreatePanel('Label', r, '');
		l.hittest = false;
		l.style.fontWeight = 'bold';
		l.style.margin = '0px 3px';
		l.style.textShadow = '0px 0px 4px 4.0 #000000';
		return l;
	}

	// Splits the values into lines of one or two; main and extra values never share a line.
	function linesOf(values) {
		var lines = [];
		values.forEach(function (v) {
			var line = lines[lines.length - 1];
			if (line && line.length === 1 && line[0].extra === v.extra && line[0].text.length + v.text.length <= LINE_CHARS) line.push(v);
			else lines.push([v]);
		});
		return lines;
	}

	function stripFor(icon, index) {
		var strip = icon.FindChild(STRIP_ID);
		if (ok(strip)) return strip;
		strip = $.CreatePanel('Panel', icon, STRIP_ID);
		strip.hittest = false;
		strip.hittestchildren = false;
		strip.style.ignoreParentFlow = 'true';
		strip.style.width = STRIP_WIDTH;
		strip.style.flowChildren = 'down';
		strip.style.horizontalAlign = 'center';
		strip.style.verticalAlign = 'bottom';
		strip.style.marginBottom = index === 1 || index === 2 ? '142px' : '122px'; // the game raises icons 2 and 3 by 20px
		strip.style.zIndex = '5';
		return strip;
	}

	function draw(icon, index, values) {
		var strip = stripFor(icon, index), key = JSON.stringify(values);
		if (strip.GetAttributeString('an_key', '') === key) return;
		strip.SetAttributeString('an_key', key);
		var lines = linesOf(values);
		while (strip.GetChildCount() < lines.length) row(strip);
		for (var i = 0; i < strip.GetChildCount(); i++) {
			var r = strip.GetChild(i), line = lines[i] || [];
			r.style.visibility = line.length ? 'visible' : 'collapse';
			while (r.GetChildCount() < line.length) label(r);
			for (var j = 0; j < r.GetChildCount(); j++) {
				var l = r.GetChild(j), v = line[j];
				l.style.visibility = v ? 'visible' : 'collapse';
				if (!v) continue;
				l.text = v.text;
				l.style.color = v.color;
				l.style.fontSize = v.extra ? '15px' : '18px';
			}
		}
	}

	// Upgrade pips and costs use the same space while Alt, the scoreboard or the shop is open.
	function busy(container) {
		return ['gDetailView', 'gScoreboardOpen', 'gShopOpen', 'gItemDraftOpen'].some(function (c) { return has(container, c); });
	}

	// ---------- main loop ----------
	function step(again) {
		if (!findHud()) return again(2);
		var container = byId(hud, 'AbilitiesContainer'), signature = byId(container, 'hud_signature');
		var me = signature ? localPlayer() : null;
		if (!me) { logOnce('waiting for a hero'); return again(2); }
		if (me.hero !== hero) {
			hero = me.hero; cache = [null, null, null, null]; next = 0; failures = 0;
			log('hero ' + hero + ', slot ' + me.slot);
		}
		var hide = busy(container), icons = [0, 1, 2, 3].map(function (i) { return byId(signature, 'slot_signature_' + (i + 1)); });
		icons.forEach(function (icon, i) {
			if (!icon) return;
			draw(icon, i, cache[i] || []);
			icon.FindChild(STRIP_ID).style.visibility = hide ? 'collapse' : 'visible';
		});
		if (hide || tooltipOpen(byId(hud, 'TooltipManager'))) return again(0.25);

		var index = next, icon = icons[index];
		next = (next + 1) % 4;
		if (!icon) { logOnce('no icon ' + (index + 1)); return again(1); }
		var filling = cache.indexOf(null) >= 0;
		probe(icon, AN_HEROES[hero][index + 1], me.slot, function (values) {
			if (values) {
				failures = 0;
				cache[index] = values;
				logOnce(AN_HEROES[hero][index + 1] + ': ' + values.map(function (v) { return v.text; }).join(' | '));
				if (ok(icon)) draw(icon, index, values);
			} else failures++;
			again(failures >= MAX_FAILURES ? BACKOFF_SECONDS : filling ? 0.1 : REFRESH_SECONDS);
		});
	}

	function loop() {
		if (!ok(ctx)) return;
		var queued = false;
		function again(delay) { if (!queued) { queued = true; $.Schedule(delay, loop); } }
		try { step(again); } catch (e) { logOnce('error: ' + e); again(2); }
	}

	log('loaded');
	$.Schedule(3, loop); // creating panels while the HUD is still loading can crash the game
})();
