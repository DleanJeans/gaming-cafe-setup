// Ability Numbers: shows each ability's live numbers (damage, healing, range...) above its HUD icon.
//
// The game does not expose ability values to scripts, so they are read from the game's own ability tooltip:
// now and then the tooltip is opened invisibly for one ability, its numbers are copied, and it is closed.
// Upgrades, spirit power and items are therefore already included.
//
// AN_HEROES (hero class name -> [hero id, ability 1..4]), AN_CONSTANTS (see tools/gen_constants.py) and
// AN_LIVE (0, or the hot-reload number) are put in front of this file by tools/build.py.
(function () {
	'use strict';

	// ---------- settings ----------
	var MAX_MAIN = 6;          // highlighted tooltip boxes to show (e.g. 40 and 62)
	var MAX_EXTRA = 4;         // smaller tooltip lines to show below them (e.g. 8m close range)
	var HIDE_CONSTANT = true;  // leave out numbers that no item, stat or upgrade can change
	var REFRESH_SECONDS = 1.5; // with nothing happening, one ability is re-read every this many seconds
	var DEBUG = true;          // log to the console (launch option -condebug writes game/citadel/console.log)

	var PURPLE = '#7b3fb5', ORANGE = '#b8690f', GRAY = '#4a4a4a', GREEN = '#25805a'; // box colours
	var BOXES = { // first matching class on the tooltip's property panel -> box colour; anything else is gray
		ScalingStat_ELevelUpBoons: GREEN, ScalingStat_LevelUpBoons: GREEN, // grows with boons (levels)
		prop_tech_damage: PURPLE, prop_tech_power: PURPLE,
		prop_melee_damage: ORANGE, prop_bullet_damage: ORANGE,
		ScalingStat_ETechPower: PURPLE, ScalingStat_TechPower: PURPLE // anything else that grows with spirit, such as barriers
	};

	// Abilities whose green small number is the maximum of their green main number: shown as one, e.g. 12.7/51.
	var VALUE_AND_MAX = ['ability_baba_bubbling_brew'];

	// The game's own tooltip icons (styles/ability_property_icons.css), in their white versions where there is one.
	// The first class found on the property panel decides; anything else has no icon.
	var SHOW_ICONS = true;
	var ICONS = {
		StatusEffectSilence: 'icons/properties/condition_silence', StatusEffectEMP: 'icons/properties/condition_silence',
		StatusEffectStun: 'icons/properties/condition_stun', StatusEffectFreeze: 'icons/properties/condition_freeze',
		StatusEffectBurn: 'icons/properties/condition_burn', StatusEffectSleep: 'icons/properties/condition_sleep',
		StatusEffectDisarmed: 'icons/properties/condition_disarm', StatusEffectCurse: 'icons/properties/condition_curse',
		StatusEffectImmobilize: 'icons/properties/condition_immobilize', StatusEffectTether: 'icons/properties/condition_chain',
		StatusEffectDisplacement: 'icons/properties/condition_knockdown',
		prop_tech_damage: 'icons/properties/damage_magic', prop_tech_power: 'icons/properties/spirit', prop_spirit: 'icons/properties/spirit',
		prop_melee_damage: 'icons/properties/melee', prop_bullet_damage: 'icons/properties/damage_bullet',
		prop_damage: 'icons/properties/damage_crit', prop_healing: 'icons/properties/heal',
		prop_health: 'icons/properties/health', prop_combat_barrier: 'icons/properties/armor_alt',
		prop_duration: 'icons/properties/duration', prop_cooldown: 'icons/properties/cooldown',
		prop_charge_cooldown: 'icons/properties/recharge', prop_distance: 'icons/properties/range',
		prop_range: 'upgrades/property_range', prop_radius: 'upgrades/property_range',
		prop_slow: 'icons/properties/condition_slow', prop_stun: 'icons/properties/condition_stun',
		prop_silence: 'icons/properties/condition_silence', prop_curse: 'icons/properties/condition_curse',
		prop_move_speed: 'icons/properties/move_speed', prop_stamina_recovery: 'icons/properties/move_stamina_recharge',
		prop_fire_rate: 'icons/properties/fire_rate', prop_clipsize: 'icons/properties/ammo_clip_size',
		prop_reload_speed: 'icons/properties/ammo_reload',
		prop_bullet_armor_up: 'icons/properties/armor_bullet', prop_bullet_armor_down: 'icons/properties/armor_bullet',
		prop_tech_armor_up: 'icons/properties/armor_spirit', prop_tech_armor_down: 'icons/properties/armor_spirit',
		prop_melee_resist: 'icons/properties/armor_melee', prop_invisible: 'hud/modifiers/icon_invisible'
	};
	// The tooltip's icon colours. An icon that would vanish in a box of its own colour (see iconOf) is white instead.
	// 'own' means the game has a multi-coloured version of the picture. Anything not listed is white there too.
	var MINT = '#00ff99', VIOLET = '#ce90ff', AMBER = '#ec9719', RED = '#ff410d';
	var TINTS = {
		StatusEffectSilence: VIOLET, StatusEffectEMP: VIOLET, StatusEffectFreeze: VIOLET, StatusEffectSleep: VIOLET,
		StatusEffectImmobilize: VIOLET, StatusEffectTether: VIOLET, StatusEffectStun: '#ffff00', StatusEffectBurn: '#ffa500',
		StatusEffectDisarmed: RED, StatusEffectCurse: RED,
		prop_tech_damage: 'own', prop_tech_power: VIOLET, prop_spirit: VIOLET, prop_slow: VIOLET, prop_silence: VIOLET,
		prop_damage: RED, prop_curse: RED,
		prop_healing: MINT, prop_health: MINT, prop_combat_barrier: MINT, prop_move_speed: MINT, prop_stamina_recovery: MINT,
		prop_fire_rate: AMBER, prop_clipsize: AMBER, prop_reload_speed: AMBER,
		prop_bullet_armor_up: 'own', prop_bullet_armor_down: 'own', prop_tech_armor_up: 'own', prop_tech_armor_down: 'own',
		prop_melee_resist: 'own'
	};

	// Sizes in HUD units. Icons are 99 apart. The strip is wider so that a long value is not squeezed.
	var STRIP_WIDTH = 159, STRIP_HEIGHT = 200, GAP = 4;
	var ICON_HEIGHT = [120, 140, 140, 120]; // the game raises icons 2 and 3 by 20
	var CHARGES_HEIGHT = 12;   // how far the charges bar sticks out above the icon, at its highest (upgrades lift it by 5)
	var MAIN_BOX = { font: '14px', height: '23px', icon: '11px', lift: '2px' }, EXTRA_BOX = { font: '12px', height: '20px', icon: '10px', lift: '3px' };
	var ROW_WIDTH = 100;       // boxes share a row while they are estimated to fit in this
	var CHAR_WIDTH = { '1': 0.5, '.': 0.3, ' ': 0.3, '%': 1.17, 'm': 1.05, '+': 0.45, '-': 0.45, '/': 0.5, 's': 0.6 }; // x font size
	var DIGIT_WIDTH = 0.68;    // any other character

	var TICK = 0.05;
	var PROBE_TIMEOUT = 12;    // ticks to wait for the tooltip to fill in
	var STABLE_READS = 3;      // the tooltip must read the same this many times in a row
	var PLACE_SECONDS = 0.25;  // how often positions and visibility are checked
	var STATS_PAUSE = 8;       // checks to skip after a stat change, so stacking buffs do not cause constant reading
	var STATS = ['bulletDamageContainer', 'fireRateContainer', 'abilityDurationContainer', 'abilityRangeContainer',
		'cooldownReductionContainer', 'bonusChargesContainer', 'healingOutputContainer', 'weaponPowerContainer',
		'spiritContainer', 'maxHealthContainer'];
	var MAX_FAILURES = 20;     // consecutive failed reads before slowing down
	var BACKOFF_SECONDS = 15;
	var LAYER_ID = 'AbilityNumbersLayer', ANCHOR_ID = 'AbilityNumbersAnchor';

	var ctx = $.GetContextPanel();
	var hud = null, hero = '', cache = [null, null, null, null], pending = ['', '', '', ''], next = 0, failures = 0, logged = {};
	var probing = false;
	var dirty = [], idle = 0, seen = [], seenStats = null, statsPause = 0;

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
	function hasProp(panel, cls) { return has(panel, cls) || byClass(panel, cls).length > 0; }

	function boxOf(panel) {
		for (var cls in BOXES) if (hasProp(panel, cls)) return BOXES[cls];
		return GRAY;
	}

	// 15.0m -> 15m, and long English units made short.
	function shorten(text) {
		return text.replace(/(\d)\.0+(?!\d)/, '$1').replace(/\s*\/\s*meter/i, '/m')
			.replace(/max health/i, 'HP').replace(/of the boss' health/i, 'boss HP');
	}

	function iconOf(panel, box) {
		for (var cls in SHOW_ICONS ? ICONS : {}) {
			if (!hasProp(panel, cls)) continue;
			var tint = TINTS[cls] || '#ffffff';
			if (box === ORANGE || (box === GREEN && tint === MINT) || (box === PURPLE && tint === VIOLET)) tint = '#ffffff';
			return tint === 'own' ? { file: ICONS[cls] + '_color', tint: 'none' } : { file: ICONS[cls], tint: tint };
		}
		return null;
	}

	// Hidden only while it shows exactly the known fixed value, so a number that does change after all appears.
	function isConstant(ability, panel, text) {
		var known = HIDE_CONSTANT && AN_CONSTANTS[ability], value = parseFloat(text.replace(/[^\d.]/g, ''));
		for (var cls in known || {}) {
			if (!hasProp(panel, 'prop_' + cls)) continue;
			for (var i = 0; i < known[cls].length; i++) {
				if (known[cls][i].indexOf(value) < 1) continue;
				logOnce(ability + ': hiding fixed ' + known[cls][i][0] + ' ' + text);
				return true;
			}
		}
		return false;
	}

	function readValues(ability, container, max, out, extra) {
		var panels = ok(container) ? container.Children() || [] : [];
		for (var i = 0, n = 0; i < panels.length && n < max; i++) {
			if (!ok(panels[i]) || panels[i].visible === false) continue;
			var labels = byClass(panels[i], 'CurrentValue');
			var text = labels.length ? shorten(plain(labels[0].text)) : '';
			if (!/[1-9]/.test(text)) continue; // empty, or 0 until an upgrade is bought
			if (isConstant(ability, panels[i], text)) continue;
			var box = boxOf(panels[i]);
			out.push({ id: String(panels[i].id || ''), text: text, box: box, icon: iconOf(panels[i], box), extra: extra });
			n++;
		}
	}

	function readDetails(ability, details) {
		var main = [], extra = [];
		byClass(details, 'AbilityPropertiesBlock').forEach(function (block) {
			if (block.visible === false) return;
			readValues(ability, byId(block, 'PromotedPropertiesContainer'), MAX_MAIN - main.length, main, false);
			readValues(ability, byId(block, 'BasicPropertiesContainer'), MAX_EXTRA - extra.length, extra, true);
		});
		if (VALUE_AND_MAX.indexOf(ability) >= 0) {
			var green = function (v) { return v.box === GREEN; };
			var value = main.filter(green)[0], max = extra.filter(green)[0];
			if (value && max) {
				value.text += '/' + max.text;
				extra.splice(extra.indexOf(max), 1);
			}
		}
		return main.concat(extra);
	}

	function norm(s) { return plain(s).toLowerCase(); }

	// Is a tooltip the player opened on screen?
	function tooltipOpen(manager) { return byClass(manager, 'TooltipVisible').length > 0; }

	// The mod opens tooltips from its own anchor panel, which tells them apart from the player's.
	function isMine(tooltip) {
		var target = null;
		try { target = tooltip.GetTooltipTarget(); } catch (e) { logOnce('no tooltip target: ' + e); }
		return ok(target) ? target.id === ANCHOR_ID : probing;
	}

	// Ability tooltips stay transparent unless the player opened them, however late the game closes one of ours.
	function guard() {
		byClass(byId(hud, 'TooltipManager'), 'abilityDetailsTooltip').forEach(function (t) {
			var want = has(t, 'TooltipVisible') && !isMine(t) ? 'shown' : 'hidden';
			if (t.GetAttributeString('an_guard', '') === want) return;
			t.SetAttributeString('an_guard', want);
			t.style.opacity = want === 'shown' ? null : '0'; // null: back to the game's own style
		});
	}

	// The ability tooltip the player has open, if any.
	function playerTooltip() {
		return byClass(byId(hud, 'TooltipManager'), 'abilityDetailsTooltip').filter(function (t) {
			return has(t, 'TooltipVisible') && !isMine(t);
		})[0] || null;
	}

	// While the player looks at one of their own abilities, its numbers can be copied without opening anything.
	function readPlayerTooltip() {
		var t = playerTooltip(), p = null;
		try { p = t && t.GetTooltipTarget(); } catch (e) { return; }
		while (ok(p) && p.id !== 'hud_signature') p = p.GetParent();
		if (!ok(p)) return;
		var names = byClass(t, 'AbilityName'), shown = names.length ? norm(names[0].text) : '';
		for (var i = 0; i < 4; i++) {
			var ability = AN_HEROES[hero][i + 1];
			if (!shown || norm($.Localize('#' + ability)) !== shown) continue;
			var values = readDetails(ability, t);
			if (values.length) accept(i, values);
		}
	}

	// Opens the tooltip invisibly, calls done(values or null) once it has been read and closed.
	function probe(anchor, ability, slot, done) {
		var manager = byId(hud, 'TooltipManager');
		if (!manager) { logOnce('no TooltipManager'); return done(null); }
		var want = norm($.Localize('#' + ability)), ticks = 0, last = '', same = 0;
		if (want === norm('#' + ability) || want === norm(ability)) want = ''; // no translation: cannot check the name

		function finish(values) {
			try { if (!playerTooltip()) $.DispatchEvent('CitadelHideAbilityDetailsTooltip', anchor); } catch (e) { logOnce('hide failed: ' + e); }
			// guard() hides the tooltip itself. Hiding the manager too covers a tooltip the game has only just
			// created, so after a failed read wait longer in case one still turns up.
			$.Schedule(values ? 0.2 : 1, function () {
				try { guard(); } catch (e) { logOnce('hiding failed: ' + e); }
				probing = false;
				if (ok(manager)) manager.style.opacity = '1';
				done(values);
			});
		}
		function poll() {
			if (!ok(manager) || !ok(anchor)) return finish(null);
			try {
				guard();
				var all = byClass(manager, 'abilityDetailsTooltip');
				for (var i = 0; i < all.length; i++) {
					var names = byClass(all[i], 'AbilityName');
					var shown = names.length ? norm(names[0].text) : '';
					if (!shown || (want && shown !== want) || (!want && !has(all[i], 'TooltipVisible'))) continue;
					var values = readDetails(ability, all[i]), now = JSON.stringify(values);
					same = now === last ? same + 1 : 1;
					last = now;
					if (same >= STABLE_READS) return finish(values);
					break;
				}
			} catch (e) { logOnce('read failed: ' + e); return finish(null); }
			if (++ticks >= PROBE_TIMEOUT) { logOnce('no tooltip numbers for ' + ability); return finish(null); }
			$.Schedule(TICK, poll);
		}

		probing = true;
		manager.style.opacity = '0';
		try { $.DispatchEvent('CitadelShowAbilityDetailsTooltip', anchor, token(ability), slot); }
		catch (e) { logOnce('show failed: ' + e); return finish(null); }
		$.Schedule(TICK, poll);
	}

	// The tooltip can list the same numbers in another order, or briefly hold another ability's numbers.
	// Keep the order first shown, and take a change only when two separate reads agree on it.
	function accept(index, values) {
		var old = cache[index];
		var key = values.map(function (v) { return JSON.stringify(v); }).sort().join();
		if (old && old.map(function (v) { return JSON.stringify(v); }).sort().join() === key) { pending[index] = ''; return true; }
		if (old && pending[index] !== key) { pending[index] = key; return false; }
		pending[index] = '';
		var ids = (old || []).map(function (v) { return v.id; });
		var rank = function (v, i) { var at = v.id ? ids.indexOf(v.id) : -1; return at < 0 ? 100 + i : at; };
		cache[index] = values.map(function (v, i) { return { v: v, extra: v.extra ? 1 : 0, rank: rank(v, i) }; })
			.sort(function (a, b) { return a.extra - b.extra || a.rank - b.rank; }).map(function (x) { return x.v; });
		return true;
	}

	// ---------- drawing ----------
	// The numbers live on a layer of their own, outside the icon slots: a slot grows to fit its contents, so
	// anything inside one can push the other abilities away.
	function panel(type, parent, id) {
		var p = $.CreatePanel(type, parent, id || '');
		p.hittest = false;
		return p;
	}

	function layerIn(container) {
		var layer = container.FindChild(LAYER_ID);
		if (ok(layer)) return layer;
		layer = panel('Panel', container, LAYER_ID);
		layer.hittestchildren = false;
		layer.style.width = '100%';
		layer.style.height = '100%';
		layer.style.overflow = 'noclip';
		var anchor = panel('Panel', layer, ANCHOR_ID);
		anchor.style.width = '1px';
		anchor.style.height = '1px';
		for (var i = 0; i < 4; i++) {
			var strip = panel('Panel', layer, 'Numbers' + i);
			strip.style.width = STRIP_WIDTH + 'px';
			strip.style.height = STRIP_HEIGHT + 'px';
			strip.style.overflow = 'noclip';
			strip.style.visibility = 'collapse';
			var lines = panel('Panel', strip, 'Lines');
			lines.style.flowChildren = 'down';
			lines.style.horizontalAlign = 'center';
			lines.style.verticalAlign = 'bottom';
		}
		return layer;
	}

	// Padding, margins, icon and text of one box, measured from a screenshot.
	function widthOf(v) {
		var size = v.extra ? EXTRA_BOX : MAIN_BOX, em = 0;
		for (var i = 0; i < v.text.length; i++) em += CHAR_WIDTH[v.text[i]] || DIGIT_WIDTH;
		return 8 + (v.icon ? parseInt(size.icon, 10) + 2 : 0) + em * parseInt(size.font, 10);
	}

	// Puts each value in the latest row with room for it, which keeps the order close to the tooltip's. Main and extra values, which differ in size, never share one.
	function linesOf(values) {
		var rows = [];
		values.forEach(function (v) {
			var width = widthOf(v);
			for (var i = rows.length - 1; i >= 0; i--) {
				if (rows[i].extra !== v.extra || rows[i].width + width > ROW_WIDTH) continue;
				rows[i].width += width;
				rows[i].line.push(v);
				return;
			}
			rows.push({ extra: v.extra, width: width, line: [v] });
		});
		return rows.map(function (r) { return r.line; });
	}

	function draw(strip, values) {
		var key = JSON.stringify(values);
		if (strip.GetAttributeString('an_key', '') === key) return;
		strip.SetAttributeString('an_key', key);
		var rows = strip.FindChild('Lines'), lines = linesOf(values);
		while (rows.GetChildCount() < lines.length) {
			var added = panel('Panel', rows);
			added.style.flowChildren = 'right';
			added.style.horizontalAlign = 'center';
		}
		for (var i = 0; i < rows.GetChildCount(); i++) {
			var row = rows.GetChild(i), line = lines[i] || [];
			row.style.visibility = line.length ? 'visible' : 'collapse';
			while (row.GetChildCount() < line.length) {
				var made = panel('Panel', row);
				made.style.flowChildren = 'right';
				made.style.margin = '1px';
				made.style.padding = '0px 3px';
				made.style.borderRadius = '4px';
				var image = panel('Panel', made, 'Icon');
				image.style.verticalAlign = 'center';
				image.style.marginRight = '2px';
				image.style.backgroundSize = 'contain';
				image.style.backgroundPosition = 'center';
				image.style.backgroundRepeat = 'no-repeat';
				var l = panel('Label', made, 'Text');
				l.style.color = '#ffffff';
				l.style.fontWeight = 'bold';
				l.style.padding = '1px 0px';
				l.style.whiteSpace = 'nowrap';
				l.style.textOverflow = 'clip';
			}
			for (var j = 0; j < row.GetChildCount(); j++) {
				var box = row.GetChild(j), v = line[j];
				box.style.visibility = v ? 'visible' : 'collapse';
				if (!v) continue;
				var size = v.extra ? EXTRA_BOX : MAIN_BOX, icon = box.FindChild('Icon'), label = box.FindChild('Text');
				box.style.backgroundColor = v.box;
				icon.style.visibility = v.icon ? 'visible' : 'collapse';
				icon.style.width = size.icon;
				icon.style.height = size.icon;
				icon.style.marginBottom = size.lift; // digits sit above the middle of their line; half of this lifts the icon to match
				if (v.icon) {
					icon.style.backgroundImage = 'url("s2r://panorama/images/' + v.icon.file + '.vsvg")';
					icon.style.washColor = v.icon.tint;
				}
				label.text = v.text;
				// % and + make the game's text line taller, so the height is fixed instead of following the text.
				label.style.fontSize = size.font;
				label.style.height = size.height;
			}
		}
	}

	// Where an icon slot is inside the container, in HUD units; null until the game has laid it out.
	// With raised, the numbers go above the whole ability bar, clear of the upgrades shown over the icons.
	function placeOf(icon, container, index, raised) {
		var x = 0, y = 0, top = 0, p = icon;
		for (; ok(p) && p !== container; p = p.GetParent()) {
			x += p.actualxoffset; y += p.actualyoffset;
			top = p.id === 'hud_signature' ? p.actualyoffset : top + p.actualyoffset;
		}
		var unit = container.actualuiscale_y || 1, zoom = (icon.actualuiscale_y || unit) / unit;
		x = (x + icon.actuallayoutwidth / 2) / unit - STRIP_WIDTH / 2;
		var height = ICON_HEIGHT[index] + (hasProp(icon, 'has_stack_charges') ? CHARGES_HEIGHT : 0);
		y = raised ? top / unit : (y + icon.actuallayoutheight) / unit - height * zoom;
		y -= GAP + STRIP_HEIGHT;
		if (!(icon.actuallayoutwidth > 0) || !(Math.abs(x) < 10000) || !(Math.abs(y) < 10000)) return null;
		return Math.round(x) + 'px ' + Math.round(y) + 'px 0px';
	}

	function iconAt(container, index) { return byId(byId(container, 'hud_signature'), 'slot_signature_' + (index + 1)); }

	function place() {
		if (!findHud()) return;
		var container = byId(hud, 'AbilitiesContainer');
		if (!container || !hero) return;
		try { notice(container); } catch (e) { logOnce('watching for upgrades failed: ' + e); }
		var layer = layerIn(container), hide = anyOf(container, HIDE_WHEN), raised = anyOf(container, RAISE_WHEN);
		for (var i = 0; i < 4; i++) {
			var strip = layer.FindChild('Numbers' + i), icon = hide || !cache[i] ? null : iconAt(container, i);
			var at = icon ? placeOf(icon, container, i, raised) : null;
			if (at) draw(strip, cache[i]);
			if (at && strip.GetAttributeString('an_at', '') !== at) { strip.style.position = at; strip.SetAttributeString('an_at', at); }
			var vis = at ? 'visible' : 'collapse';
			if (strip.GetAttributeString('an_vis', '') !== vis) { strip.style.visibility = vis; strip.SetAttributeString('an_vis', vis); }
		}
	}

	// The scoreboard (Tab) and detail view (Alt) show upgrades over the icons. The shop needs the space itself.
	var RAISE_WHEN = ['gScoreboardOpen', 'gDetailView'], HIDE_WHEN = ['gShopOpen', 'gItemDraftOpen'];
	function anyOf(container, classes) { return classes.some(function (c) { return has(container, c); }); }



	// ---------- noticing upgrades, levels and items ----------
	function markDirty(index) { if (dirty.indexOf(index) < 0) dirty.push(index); }

	// An upgrade fills a pip on the ability's own icon.
	function upgradeState(icon) {
		return [byClass(icon, 'upgraded').length, has(icon, 'not_trained')].concat(
			['Tier0', 'Tier1', 'Tier2', 'Tier3'].map(function (c) { return has(icon, c); })).join();
	}

	// Player level, number of items and the stats that items change.
	function statState() {
		var stats = byId(hud, 'hudActivePlayerStats'), level = byId(hud, 'PlayerLevelNumber'), items = 0;
		['ModPurchasedPanelUniversal', 'ModPurchasedPanelUniversalLocked'].forEach(function (id) {
			byClass(byId(hud, id), 'ModIconColumn').forEach(function (c) { items += c.GetChildCount(); });
		});
		return [level ? level.text : '', items].concat(STATS.map(function (id) {
			var labels = byClass(byId(stats, id), 'statNumber');
			return labels.length ? labels[0].text : '';
		})).join('|');
	}

	// Runs while the shop is open too, so a purchase is read as soon as the shop closes.
	function notice(container) {
		for (var i = 0; i < 4; i++) {
			var state = upgradeState(iconAt(container, i));
			if (seen[i] !== undefined && seen[i] !== state) { markDirty(i); logOnce('noticed an upgrade'); }
			seen[i] = state;
		}
		if (statsPause > 0) { statsPause--; return; }
		var stats = statState();
		if (seenStats !== null && seenStats !== stats) {
			[0, 1, 2, 3].forEach(markDirty);
			statsPause = STATS_PAUSE;
			logOnce('noticed a level, item or stat change: ' + seenStats + ' -> ' + stats);
		}
		seenStats = stats;
	}

	// ---------- main loop ----------
	function step(again) {
		if (!findHud()) return again(2);
		var container = byId(hud, 'AbilitiesContainer'), signature = byId(container, 'hud_signature');
		var me = signature ? localPlayer() : null;
		if (!me) { logOnce('waiting for a hero'); return again(2); }
		if (me.hero !== hero) {
			hero = me.hero; cache = [null, null, null, null]; pending = ['', '', '', '']; next = 0; failures = 0;
			dirty = []; idle = 0; seen = []; seenStats = null; statsPause = 0;
			log('hero ' + hero + ', slot ' + me.slot);
		}
		if (anyOf(container, HIDE_WHEN)) return again(PLACE_SECONDS);
		if (tooltipOpen(byId(hud, 'TooltipManager'))) { readPlayerTooltip(); return again(PLACE_SECONDS); }
		// With Tab or Alt held the player may be about to open a tooltip, so read only what has just changed.
		if (anyOf(container, RAISE_WHEN) && !dirty.length) return again(PLACE_SECONDS);

		if (idle > 0 && !dirty.length) { idle--; return again(PLACE_SECONDS); }

		var index = dirty.length ? dirty.shift() : next, icon = iconAt(container, index);
		if (index === next) next = (next + 1) % 4;
		if (!icon) { logOnce('no icon ' + (index + 1)); return again(1); }
		var filling = cache.indexOf(null) >= 0;
		probe(layerIn(container).FindChild(ANCHOR_ID), AN_HEROES[hero][index + 1], me.slot, function (values) {
			if (values) {
				failures = 0;
				if (!accept(index, values)) { dirty.unshift(index); return again(0.1); } // read it again to confirm
				logOnce(AN_HEROES[hero][index + 1] + ': ' + values.map(function (v) { return v.text; }).join(' | '));
			} else failures++;
			if (failures >= MAX_FAILURES) return again(BACKOFF_SECONDS);
			idle = filling || dirty.length ? 0 : Math.round(REFRESH_SECONDS / PLACE_SECONDS);
			again(0.1);
		});
	}

	// ---------- hot reload ----------
	// install.sh --live drops a newer copy next to the game as an_live_1, an_live_2...; the newest one takes over.
	// Every copy needs a new name because the game never loads the same path twice in a session.
	function replaced() { return ok(findHud()) && hud.GetAttributeInt('an_live', 0) > AN_LIVE; }

	function watch() {
		if (!ok(ctx) || replaced()) return;
		try {
			var name = 'an_live_' + (AN_LIVE + 1);
			if ($.BImageFileExists('s2r://panorama/layout/' + name + '.vxml')) {
				log('loading ' + name);
				panel('Panel', ctx).BLoadLayout('file://{resources}/layout/' + name + '.xml', false, false);
			}
		} catch (e) { return logOnce('hot reload is off: ' + e); }
		$.Schedule(1, watch);
	}

	function takeOver() {
		if (!findHud()) return;
		hud.SetAttributeInt('an_live', AN_LIVE);
		var layer = byId(hud, LAYER_ID);
		if (layer) layer.DeleteAsync(0);
	}

	function loop() {
		if (!ok(ctx) || replaced()) return;
		var queued = false;
		function again(delay) { if (!queued) { queued = true; $.Schedule(delay, loop); } }
		try { step(again); } catch (e) { logOnce('error: ' + e); again(2); }
	}

	function placeLoop() {
		if (!ok(ctx) || replaced()) return;
		try { if (findHud()) guard(); } catch (e) { logOnce('hiding failed: ' + e); }
		try { place(); } catch (e) { logOnce('drawing failed: ' + e); }
		$.Schedule(PLACE_SECONDS, placeLoop);
	}

	log('loaded ' + (AN_LIVE ? 'live copy ' + AN_LIVE : ''));
	if (AN_LIVE) takeOver();
	// Creating panels while the HUD is still loading can crash the game.
	$.Schedule(AN_LIVE ? 0.5 : 3, function () {
		loop(); placeLoop(); watch();
		// Reveals a tooltip the player opens at once, instead of at the next check.
		try {
			$.RegisterForUnhandledEvent('TooltipVisible', function () {
				try { if (ok(ctx) && !replaced()) guard(); } catch (e) { logOnce('hiding failed: ' + e); }
			});
		} catch (e) { logOnce('no tooltip event: ' + e); }
		// Moves the numbers right after the key press: once the game has laid the bar out, and after its 0.1 s animation.
		try {
			$.RegisterForUnhandledEvent('GlobalClassChanged', function (name) {
				if (RAISE_WHEN.concat(HIDE_WHEN).indexOf(name) < 0) return;
				[0.03, 0.15].forEach(function (delay) {
					$.Schedule(delay, function () {
						try { if (ok(ctx) && !replaced()) place(); } catch (e) { logOnce('drawing failed: ' + e); }
					});
				});
			});
		} catch (e) { logOnce('no class event: ' + e); }
	});
})();
