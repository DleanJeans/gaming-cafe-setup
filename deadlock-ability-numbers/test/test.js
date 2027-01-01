// Runs the mod script against a small stand-in for the HUD. It is not the game: it checks the mod's own logic.
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm'), assert = require('assert');
const src = f => fs.readFileSync(path.join(__dirname, '../src', f), 'utf8');

function world({ topBar = true, tooltips = true } = {}) {
	let now = 0, jobs = [];
	const events = [], msgs = [];
	class P {
		constructor(parent, id = '', cls = '', text = '') {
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
	}
	const hud = new P(null, 'Hud'), ctx = new P(hud, 'ability_interrupt_panel');
	const bar = new P(hud, 'TopBar');
	if (topBar) new P(new P(bar, 'TopBarPlayer7', 'LocalPlayer'), 'HeroBadge').heroid = 64;
	new P(hud, 'crosshair', topBar ? '' : 'hero_drifter');
	const container = new P(hud, 'AbilitiesContainer');
	const abilities = new P(new P(container, 'hud_signature'), 'abilities');
	const icons = [1, 2, 3, 4].map(i => new P(abilities, 'slot_signature_' + i));
	const manager = new P(hud, 'TooltipManager');

	const state = { melee: '62' };
	const at = (d, f) => jobs.push({ t: now + d, f });
	const prop = (box, cls, value, shown = true) => {
		const p = new P(box, '', cls); p.visible = shown;
		new P(p, '', 'BaseValue', '0'); new P(p, '', 'CurrentValue', value);
	};
	let tip = null;
	const show = (icon, token, slot) => {
		events.push({ token, slot, hidden: manager.style.opacity === '0' });
		if (!tooltips) return;
		tip = tip || new P(manager, '', 'abilityDetailsTooltip');
		tip.cls.add('TooltipVisible');
		at(0.08, () => { // the numbers arrive a little later than the tooltip
			tip.kids = [];
			const n = icons.indexOf(icon) + 1;
			new P(tip, '', 'AbilityName', n === 1 ? 'Rend' : 'Ability ' + n);
			const block = new P(tip, '', 'AbilityPropertiesBlock');
			const main = new P(block, 'PromotedPropertiesContainer'), basic = new P(block, 'BasicPropertiesContainer');
			if (n === 3) return ['15%', '20m', '+3%'].forEach(v => prop(main, '', v));
			if (n === 4) return ['15.0m', '+2m', '1200.5'].forEach(v => prop(main, '', v));
			if (n !== 1) return prop(main, '', String(n * 100));
			prop(main, 'prop_tech_damage', '40');
			prop(main, 'prop_melee_damage', state.melee);
			prop(main, 'prop_healing', '999', false); // left over from another ability
			prop(basic, 'prop_distance', '8<span class="PostfixValue">m</span>');
		});
	};
	const names = { drifter_blood_blast: 'Rend', drifter_shadow_mark: 'Ability 2', ability_drifter_hunger: 'Ability 3', drifter_darkness: 'Ability 4' };
	const $ = {
		GetContextPanel: () => ctx, Msg: m => msgs.push(m), Schedule: at, Localize: k => names[k.slice(1)] || k,
		CreatePanel: (type, parent, id) => new P(parent, id),
		DispatchEvent: (e, icon, token, slot) => {
			if (e === 'CitadelShowAbilityDetailsTooltip') show(icon, token, slot);
			else if (e === 'CitadelHideAbilityDetailsTooltip') { if (tip) tip.cls.delete('TooltipVisible'); }
			else throw new Error('unknown event ' + e);
		}
	};
	vm.runInNewContext(`var AN_HEROES = ${src('heroes.json')};\n` + src('ability_numbers.js'), { $ });
	const run = seconds => {
		const end = now + seconds;
		for (;;) {
			jobs.sort((a, b) => a.t - b.t);
			if (!jobs.length || jobs[0].t > end) break;
			const j = jobs.shift(); now = j.t; j.f();
		}
		now = end;
	};
	const shown = i => icons[i].FindChild('AbilityNumbersStrip').kids
		.filter(r => r.style.visibility !== 'collapse').map(r => r.kids.filter(l => l.style.visibility !== 'collapse').map(l => l.text + ' ' + l.style.color));
	return { run, shown, icons, events, msgs, manager, container, state, P };
}

const tests = {
	'Rend shows 40 purple, 62 orange and 8m'() {
		const w = world(); w.run(8);
		assert.deepEqual(w.shown(0), [['40 #c98bff', '62 #f0a030'], ['8m #ffefd7']]);
		assert.deepEqual(w.shown(1), [['200 #ffefd7']]);
		assert.ok(!w.msgs.some(m => /failed|error/.test(m)), w.msgs.join(''));
	},
	'tooltips are only opened invisibly, for the local player, and visibility is restored'() {
		const w = world(); w.run(8);
		assert.ok(w.events.length >= 4 && w.events.every(e => e.hidden && e.slot === 7));
		w.container.cls.add('gShopOpen'); w.run(2);
		assert.equal(w.manager.style.opacity, '1');
	},
	'numbers follow changes, and a 0 is hidden'() {
		const w = world(); w.run(8);
		w.state.melee = '70'; w.run(12);
		assert.deepEqual(w.shown(0)[0], ['40 #c98bff', '70 #f0a030']);
		w.state.melee = '0'; w.run(12);
		assert.deepEqual(w.shown(0)[0], ['40 #c98bff']);
	},
	'hidden and idle while the shop is open'() {
		const w = world(); w.run(8);
		w.container.cls.add('gShopOpen'); w.run(2);
		const n = w.events.length; w.run(10);
		assert.equal(w.events.length, n);
		assert.equal(w.icons[0].FindChild('AbilityNumbersStrip').style.visibility, 'collapse');
		w.container.cls.delete('gShopOpen'); w.run(1);
		assert.equal(w.icons[0].FindChild('AbilityNumbersStrip').style.visibility, 'visible');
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
	'long sets wrap and the strip never outgrows the icon slot'() {
		const w = world(), c = ' #ffefd7'; w.run(8);
		assert.deepEqual(w.shown(2), [['15%' + c, '20m' + c], ['+3%' + c]]);
		assert.deepEqual(w.shown(3), [['15m' + c, '+2m' + c], ['1200.5' + c]]);
		w.icons.forEach(i => assert.ok(parseInt(i.FindChild('AbilityNumbersStrip').style.width, 10) <= 110));
	},
	'slows down when no tooltip ever appears'() {
		const w = world({ tooltips: false }); w.run(60);
		const n = w.events.length; w.run(60);
		assert.ok(w.events.length - n <= 5, String(w.events.length - n));
		assert.equal(w.shown(0).length, 0);
	}
};
let failed = 0;
for (const [name, f] of Object.entries(tests)) {
	try { f(); console.log('ok   ' + name); } catch (e) { failed++; console.log('FAIL ' + name + '\n' + e.stack); }
}
process.exit(failed ? 1 : 0);
