// Runs the mod script against a small stand-in for the HUD. It is not the game: it checks the mod's own logic.
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm'), assert = require('assert');
const src = f => fs.readFileSync(path.join(__dirname, '../src', f), 'utf8');

function world({ topBar = true, tooltips = true, hero = 'hero_drifter' } = {}) {
	let now = 0, jobs = [];
	const events = [], msgs = [], loaded = [];
	class P {
		constructor(parent, id = '', cls = '', text = '') {
			Object.assign(this, { actualxoffset: 0, actualyoffset: 0, actuallayoutwidth: 0, actuallayoutheight: 0, actualuiscale_y: 2 });
			Object.assign(this, { parent, id, cls: new Set(cls.split(' ').filter(Boolean)), text, kids: [], style: {}, attrs: {}, visible: true });
			if (parent) parent.kids.push(this);
		}
		all() { return this.kids.flatMap(k => [k, ...k.all()]); }
		IsValid() { return true; }
		GetParent() { return this.parent; }
		Children() { return this.kids; }
		GetChildCount() { return this.kids.length; }
		GetChild(i) { return this.kids[i]; }
		FindChild(id) { return this.kids.find(k => k.id === id) || null; }
		FindChildTraverse(id) { return this.all().find(k => k.id === id) || null; }
		FindChildrenWithClassTraverse(c) { return this.all().filter(k => k.cls.has(c)); }
		BHasClass(c) { return this.cls.has(c); }
		GetAttributeString(k, d) { return k in this.attrs ? this.attrs[k] : d; }
		SetAttributeString(k, v) { this.attrs[k] = v; }
		GetAttributeInt(k, d) { return k in this.attrs ? this.attrs[k] : d; }
		SetAttributeInt(k, v) { this.attrs[k] = v; }
		DeleteAsync() { this.parent.kids.splice(this.parent.kids.indexOf(this), 1); }
		BLoadLayout(url) { loaded.push(url); start(this, loaded.length); }
	}
	const hud = new P(null, 'Hud'), ctx = new P(hud, 'ability_interrupt_panel');
	const bar = new P(hud, 'TopBar');
	if (topBar) new P(new P(bar, 'TopBarPlayer7', 'LocalPlayer'), 'HeroBadge').heroid = JSON.parse(src('heroes.json'))[hero][0];
	new P(hud, 'crosshair', topBar ? '' : 'hero_drifter');
	const container = new P(hud, 'AbilitiesContainer');
	const abilities = new P(Object.assign(new P(container, 'hud_signature'), { actualyoffset: 300 }), 'abilities');
	// HUD scale 2, icons drawn at 90%: each slot is 198 x 441 real pixels
	const icons = [1, 2, 3, 4].map(i => Object.assign(new P(abilities, 'slot_signature_' + i),
		{ actualxoffset: 198 * (i - 1), actuallayoutwidth: 198, actuallayoutheight: 441, actualuiscale_y: 1.8 }));
	const pips = icons.map(i => [1, 2, 3].map(n => new P(i, 'Pip' + n, 'readOnlyPip')));
	const spirit = new P(new P(new P(hud, 'hudActivePlayerStats'), 'spiritContainer'), '', 'statNumber', '10');
	const manager = new P(hud, 'TooltipManager');

	const state = { closeDelay: 0, flashes: 0, melee: '62', perKill: '+3%', flip: false, glitch: false, live: 0 };
	const at = (d, f) => jobs.push({ t: now + d, f });
	const prop = (box, cls, value, shown = true) => {
		const p = new P(box, cls && 'AbilityProperty_' + cls, cls); p.visible = shown;
		new P(p, '', 'BaseValue', '0'); new P(p, '', 'CurrentValue', value);
	};
	const token = vm.runInNewContext('(' + /function token\(str\) \{[\s\S]*?\n\t\}/.exec(src('ability_numbers.js'))[0] + ')');
	const order = JSON.parse(src('heroes.json'))[hero].slice(1).map(a => token(a));
	let tip = null, hear = () => {};
	const classes = [];
	const hold = (c, on) => { container.cls[on ? 'add' : 'delete'](c); classes.forEach(f => f(c, on)); };
	const look = () => { // would the player see a tooltip the mod opened?
		if (tip && tip.cls.has('TooltipVisible') && tip.target.id === 'AbilityNumbersAnchor' &&
			tip.style.opacity !== '0' && manager.style.opacity !== '0') state.flashes++;
	};
	const show = (icon, tok, slot) => {
		events.push({ token: tok, slot, hidden: manager.style.opacity === '0' });
		if (!tooltips) return;
		tip = tip || new P(manager, '', 'abilityDetailsTooltip');
		tip.target = icon;
		tip.GetTooltipTarget = () => tip.target;
		tip.cls.add('TooltipVisible');
		hear();
		at(0.08, () => { // the numbers arrive a little later than the tooltip
			tip.kids = [];
			const n = order.indexOf(tok) + 1;
			new P(tip, '', 'AbilityName', hero !== 'hero_drifter' ? $name(tok) : n === 1 ? 'Rend' : 'Ability ' + n);
			const block = new P(tip, '', 'AbilityPropertiesBlock');
			const main = new P(block, 'PromotedPropertiesContainer'), basic = new P(block, 'BasicPropertiesContainer');
			if (n === 3) return [['prop_damage', '15%'], ['prop_distance', '20m'], ['prop_bullet_damage', state.perKill], ['prop_healing', '24%'], ['', '+300']].forEach(b => prop(main, ...b));
			if (n === 4) return ['15.0m', '+2m', '1200.5'].forEach(v => prop(main, '', v));
			if (n === (hero === 'hero_drifter' ? 2 : 1) && state.many) {
				state.many.forEach(v => prop(v[2] ? basic : main, v[0], v[1]));
				return;
			}
			if (n !== 1) return prop(main, '', String(n * 100));
			if (state.glitch) { state.glitch = false; return prop(main, '', '777'); } // once: another ability's numbers
			const both = [['prop_tech_damage', '40'], ['prop_melee_damage', state.melee]];
			if (state.flip) both.reverse();
			both.forEach(b => prop(main, ...b));
			prop(main, 'prop_healing', '999', false); // left over from another ability
			prop(basic, 'prop_distance', '8<span class="PostfixValue">m</span>');
		});
	};
	const $name = tok => JSON.parse(src('heroes.json'))[hero][order.indexOf(tok) + 1] + ' name';
	const names = { drifter_blood_blast: 'Rend', drifter_shadow_mark: 'Ability 2', ability_drifter_hunger: 'Ability 3', drifter_darkness: 'Ability 4' };
	const api = self => ({
		GetContextPanel: () => self, BImageFileExists: f => f.endsWith(`an_live_${state.live}.vxml`), Msg: m => msgs.push(m), Schedule: at, Localize: k => names[k.slice(1)] || (hero !== 'hero_drifter' ? k.slice(1) + ' name' : k),
		CreatePanel: (type, parent, id) => new P(parent, id),
		RegisterForUnhandledEvent: (e, f) => {
			assert.ok(['TooltipVisible', 'GlobalClassChanged'].includes(e));
			if (e === 'TooltipVisible') hear = f; else classes.push(f);
		},
		DispatchEvent: (e, icon, token, slot) => {
			if (e === 'CitadelShowAbilityDetailsTooltip') show(icon, token, slot);
			else if (e === 'CitadelHideAbilityDetailsTooltip') { at(state.closeDelay, () => { if (tip) tip.cls.delete('TooltipVisible'); }); }
			else throw new Error('unknown event ' + e);
		}
	});
	const start = (self, live) => vm.runInNewContext(`var AN_HEROES = ${src('heroes.json')}; var AN_CONSTANTS = ${src('constants.json')}; var AN_LIVE = ${live};\n` + src('ability_numbers.js'), { $: api(self) });
	start(ctx, 0);
	const run = seconds => {
		const end = now + seconds;
		for (;;) {
			jobs.sort((a, b) => a.t - b.t);
			if (!jobs.length || jobs[0].t > end) break;
			const j = jobs.shift(); now = j.t; j.f(); look();
		}
		now = end;
	};
	const layer = () => container.FindChild('AbilityNumbersLayer');
	const strip = i => layer().FindChild('Numbers' + i);
	const on = p => p.style.visibility !== 'collapse';
	const shown = i => strip(i).FindChild('Lines').kids.filter(on).map(r => r.kids.filter(on).map(b => b.FindChild('Text').text + ' ' + b.style.backgroundColor));
	const icon = (i, r, n) => { const k = strip(i).FindChild('Lines').kids[r].kids[n].FindChild('Icon'); return on(k) ? k.style.backgroundImage : ''; };
	const tint = (i, r, n) => strip(i).FindChild('Lines').kids[r].kids[n].FindChild('Icon').style.washColor;
	return { run, shown, icon, tint, strip, layer, icons, events, msgs, manager, container, state, hud, loaded, pips, spirit, hold, hover: i => show(icons[i], order[i], 7), tip: () => tip, P };
}

const tests = {
	'Rend shows 40 in a purple box, 62 in orange and 8m in gray'() {
		const w = world(); w.run(8);
		assert.deepEqual(w.shown(0), [['40 #7b3fb5', '62 #b8690f'], ['8m #4a4a4a']]);
		assert.deepEqual(w.shown(1), [['200 #4a4a4a']]);
		assert.ok(!w.msgs.some(m => /failed|error/.test(m)), w.msgs.join(''));
	},
	'tooltips are only opened invisibly, for the local player, and visibility is restored'() {
		const w = world(); w.run(8);
		assert.ok(w.events.length >= 4 && w.events.every(e => e.hidden && e.slot === 7));
		w.container.cls.add('gShopOpen'); w.run(2);
		assert.equal(w.manager.style.opacity, '1');
	},
	'never flashes, even when the game closes the tooltip late'() {
		const w = world(); w.state.closeDelay = 0.6; w.run(60);
		assert.ok(w.events.length > 10);
		assert.equal(w.state.flashes, 0);
	},
	'a tooltip the player opens is shown at once, and hidden again for the mod'() {
		const w = world(); w.run(8);
		w.container.cls.add('gDetailView'); w.run(1); // holding Alt
		assert.equal(w.tip().style.opacity, '0');
		w.hover(0);
		assert.equal(w.tip().style.opacity, null);
		assert.equal(w.manager.style.opacity, '1');
		w.tip().cls.delete('TooltipVisible'); w.container.cls.delete('gDetailView'); w.run(20);
		assert.equal(w.tip().style.opacity, '0');
		assert.equal(w.state.flashes, 0);
	},
	'numbers follow changes, and a 0 is hidden'() {
		const w = world(); w.run(8);
		w.state.melee = '70'; w.run(12);
		assert.deepEqual(w.shown(0)[0], ['40 #7b3fb5', '70 #b8690f']);
		w.state.melee = '0'; w.run(12);
		assert.deepEqual(w.shown(0)[0], ['40 #7b3fb5']);
	},
	'hidden and idle while the shop is open'() {
		const w = world(); w.run(8);
		w.container.cls.add('gShopOpen'); w.run(2);
		const n = w.events.length; w.run(10);
		assert.equal(w.events.length, n);
		assert.equal(w.strip(0).style.visibility, 'collapse');
		w.container.cls.delete('gShopOpen'); w.run(1);
		assert.equal(w.strip(0).style.visibility, 'visible');
	},
	'leaves a tooltip the player opened alone'() {
		const w = world(); const mine = new w.P(w.manager, '', 'TooltipVisible'); w.run(10);
		assert.equal(w.events.length, 0);
		mine.cls.delete('TooltipVisible'); w.run(3);
		assert.ok(w.events.length > 0);
	},
	'works without a top bar (crosshair hero class, slot 0)'() {
		const w = world({ topBar: false }); w.run(8);
		assert.equal(w.shown(0)[0].length, 2);
		assert.ok(w.events.every(e => e.slot === 0));
	},
	'long sets wrap'() {
		const w = world(), c = ' #4a4a4a'; w.run(8);
		assert.deepEqual(w.shown(2), [['15%' + c], ['24%' + c, '+300' + c]]);
		assert.deepEqual(w.shown(3), [['15m' + c, '+2m' + c], ['1200.5' + c]]);
	},
	'fixed numbers are hidden, but appear if they ever change'() {
		const w = world(); w.run(8);
		assert.ok(!/20m|3%/.test(JSON.stringify(w.shown(2))));
		w.state.perKill = '+4%'; w.run(12);
		assert.ok(JSON.stringify(w.shown(2)).includes('+4% #b8690f'));
	},
	'numbers that scale with boons are green, and every small line is shown (Threadsap)'() {
		const w = world(), boon = ' ScalingStat_ELevelUpBoons';
		w.state.many = [['prop_spirit' + boon, '10'], ['', '175%'], ['prop_tech_damage', '28'],
			['prop_duration', '10s', 1], [boon, '45', 1], ['prop_tech_damage', '50', 1]];
		w.run(8);
		assert.deepEqual(w.shown(1), [['10 #25805a', '175% #4a4a4a'], ['28 #7b3fb5'], ['10s #4a4a4a', '45 #25805a'], ['50 #7b3fb5']]);
	},
	'Threadsap shows its stolen spirit and maximum as one number'() {
		const w = world({ hero: 'hero_baba' }), boon = ' ScalingStat_ELevelUpBoons';
		w.state.many = [['prop_spirit' + boon, '12.7'], ['', '175%'], ['prop_tech_damage', '27'],
			['prop_duration', '16s', 1], [boon, '51', 1], ['prop_tech_damage', '50', 1]];
		w.run(8);
		assert.deepEqual(w.shown(0), [['12.7/51 #25805a'], ['175% #4a4a4a', '27 #7b3fb5'], ['16s #4a4a4a', '50 #7b3fb5']]);
		assert.ok(w.icon(0, 0, 0).includes('/spirit.vsvg') && w.tint(0, 0, 0) === '#ce90ff'); // purple star
		for (const r of [1, 2]) assert.ok(w.icon(0, r, 1).includes('/damage_magic_color.vsvg') && w.tint(0, r, 1) === 'none'); // heart and star
	},
	'numbers that scale with spirit are purple, but weapon damage stays orange'() {
		const w = world(), spirit = ' ScalingStat_ETechPower';
		w.state.many = [['prop_combat_barrier' + spirit, '120'], ['prop_melee_damage' + spirit, '60'], ['prop_duration', '8s', 1]];
		w.run(8);
		assert.deepEqual(w.shown(1).flat(), ['120 #7b3fb5', '60 #b8690f', '8s #4a4a4a']);
		assert.equal(w.tint(1, 0, 0), '#00ff99');
	},
	'boxes carry the matching game icon, or none'() {
		const w = world(); w.run(8);
		const url = n => `url("s2r://panorama/images/icons/properties/${n}.vsvg")`;
		assert.deepEqual([w.icon(0, 0, 0), w.icon(0, 0, 1), w.icon(0, 1, 0)], [url('damage_magic_color'), url('melee'), url('range')]);
		assert.equal(w.icon(1, 0, 0), '');
	},
	'icons have the tooltip colours, or are white where those would vanish'() {
		const w = world();
		w.state.many = [['prop_move_speed', '+5m'], ['prop_bullet_armor_up', '+25%'], ['prop_melee_damage', '60'], ['prop_duration', '2s', 1]];
		w.run(8);
		const t = w.shown(1).flatMap((r, i) => r.map((x, j) => [x.split(' ')[0], w.tint(1, i, j)]));
		assert.deepEqual(t, [['+5m', '#00ff99'], ['60', '#ffffff'], ['+25%', 'none'], ['2s', '#ffffff']]);
		assert.ok(w.icon(1, 1, 0).includes('armor_bullet_color.vsvg'));
	},
	'every box of a kind has the same height'() {
		const w = world(); w.run(8);
		const h = new Set([0, 1, 2, 3].flatMap(i => w.strip(i).all().filter(l => l.text).map(l => l.style.fontSize + '/' + l.style.height)));
		assert.deepEqual([...h].sort(), ['12px/20px', '14px/23px']);
	},
	'rows are filled as far as the width allows (screenshot cases)'() {
		const rows = many => { const w = world(); w.state.many = many; w.run(8); return w.shown(1).map(r => r.map(t => t.split(' #')[0])); };
		const sp = 'prop_tech_damage', dur = 'prop_duration';
		assert.deepEqual(rows([[sp, '115'], [sp, '172'], [dur, '10s', 1], [dur, '1.5s', 1]]), [['115', '172'], ['10s', '1.5s']]);
		assert.deepEqual(rows([[sp, '222'], [sp, '16.5 / meter'], ['prop_charge_cooldown', '1s'], ['', '25%', 1], ['', '+55%', 1]]),
			[['222', '1s'], ['16.5/m'], ['25%', '+55%']]);
		assert.deepEqual(rows([['prop_cooldown', '14.2s'], [sp, '282'], ['prop_melee_damage', '70'], ['', '1.3s', 1], ['', '10% Max Health', 1]]),
			[['14.2s'], ['282', '70'], ['1.3s', '10% HP']]);
	},
	'nothing is added to the icon slots, and numbers sit centred above the icons'() {
		const w = world(); w.run(8);
		assert.ok(w.icons.every(i => i.kids.length === 3));
		// ability bar at 150, slot bottom 220.5 below that, icon 120 (140 when raised) at 90%, gap 4, strip 200
		assert.deepEqual([0, 1, 2, 3].map(i => w.strip(i).style.position), ['-30px 59px 0px', '69px 41px 0px', '168px 41px 0px', '267px 59px 0px']);
	},
	'numbers make room for the charges bar, only on that ability'() {
		const w = world(); w.icons[0].cls.add('has_stack_charges'); w.run(8);
		assert.equal(w.strip(0).style.position, '-30px 48px 0px'); // 12 at 90% higher
		assert.equal(w.strip(3).style.position, '267px 59px 0px');
		w.icons[0].cls.delete('has_stack_charges'); w.run(1);
		assert.equal(w.strip(0).style.position, '-30px 59px 0px');
	},
	'Tab and Alt move the numbers above the ability bar, and nothing is read meanwhile'() {
		for (const c of ['gScoreboardOpen', 'gDetailView']) {
			const w = world(); w.run(8);
			const down = [0, 1, 2, 3].map(i => w.strip(i).style.position);
			w.hold(c, true); w.run(0.05);
			assert.deepEqual([0, 1, 2, 3].map(i => w.strip(i).style.position), ['-30px -54px 0px', '69px -54px 0px', '168px -54px 0px', '267px -54px 0px']);
			assert.equal(w.strip(0).style.visibility, 'visible');
			w.run(2); const n = w.events.length; w.run(5);
			assert.equal(w.events.length, n);
			w.hold(c, false); w.run(0.05);
			assert.deepEqual([0, 1, 2, 3].map(i => w.strip(i).style.position), down);
		}
	},
	'keeps its order when the tooltip lists the numbers differently, even if one changes'() {
		const w = world(); w.run(8);
		w.state.flip = true; w.run(12);
		assert.deepEqual(w.shown(0)[0], ['40 #7b3fb5', '62 #b8690f']);
		w.state.melee = '70'; w.run(12);
		assert.deepEqual(w.shown(0)[0], ['40 #7b3fb5', '70 #b8690f']);
	},
	'an upgrade is shown within 1.5 seconds'() {
		for (let wait = 8; wait < 16; wait += 0.5) {
			const w = world(); w.run(wait);
			w.state.melee = '70'; w.pips[0][0].cls.add('upgraded'); w.run(1.5);
			assert.equal(w.shown(0)[0][1], '70 #b8690f', 'after ' + wait);
		}
	},
	'an upgrade bought with Tab or Alt held is shown without letting go'() {
		for (const c of ['gScoreboardOpen', 'gDetailView']) {
			const w = world(); w.run(8); w.hold(c, true); w.run(1);
			w.state.melee = '70'; w.pips[0][0].cls.add('upgraded'); w.run(1.5);
			assert.equal(w.shown(0)[0][1], '70 #b8690f');
			assert.equal(w.state.flashes, 0);
		}
	},
	'numbers follow the tooltip the player is looking at'() {
		const w = world(); w.run(8); w.hold('gDetailView', true); w.hover(0); w.run(1);
		const n = w.events.length;
		w.state.melee = '70'; w.hover(0); w.run(1); // the game refreshes its open tooltip
		assert.equal(w.events.length, n + 1); // only the hover itself
		assert.equal(w.shown(0)[0][1], '70 #b8690f');
		assert.ok(w.tip().cls.has('TooltipVisible'));
	},
	'an item bought in the shop is shown soon after the shop closes'() {
		const w = world(); w.run(8);
		w.container.cls.add('gShopOpen'); w.run(1);
		w.spirit.text = '25'; w.state.melee = '70'; w.run(3);
		w.container.cls.delete('gShopOpen'); w.run(1.5);
		assert.equal(w.shown(0)[0][1], '70 #b8690f');
	},
	'a constantly changing stat does not cause constant reading'() {
		const w = world(); w.run(8);
		const n = w.events.length;
		for (let i = 0; i < 100; i++) { w.spirit.text = String(i); w.run(0.2); }
		assert.ok(w.events.length - n <= 45, String(w.events.length - n));
	},
	'a single wrong read is never shown'() {
		const w = world(); w.run(8);
		w.state.glitch = true;
		for (let i = 0; i < 100; i++) { w.run(0.1); assert.equal(w.shown(0)[0][0], '40 #7b3fb5'); }
		assert.equal(w.state.glitch, false);
	},
	'hot reload hands over to the new copy'() {
		const w = world(); w.run(8);
		w.state.live = 1; w.run(10);
		assert.deepEqual(w.loaded, ['file://{resources}/layout/an_live_1.xml']);
		assert.equal(w.container.kids.filter(k => k.id === 'AbilityNumbersLayer').length, 1);
		assert.equal(w.shown(0)[0].length, 2);
		const n = w.events.length; w.run(20);
		assert.ok(w.events.length - n <= 12, 'two copies are running');
	},
	'slows down when no tooltip ever appears'() {
		const w = world({ tooltips: false }); w.run(60);
		const n = w.events.length; w.run(60);
		assert.ok(w.events.length - n <= 5, String(w.events.length - n));
		assert.equal(w.strip(0).style.visibility, 'collapse');
	}
};
let failed = 0;
for (const [name, f] of Object.entries(tests)) {
	try { f(); console.log('ok   ' + name); } catch (e) { failed++; console.log('FAIL ' + name + '\n' + e.stack); }
}
process.exit(failed ? 1 : 0);
