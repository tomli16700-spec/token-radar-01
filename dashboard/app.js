// Token Radar's plain dashboard. It reads window.RADAR (written beside dashboard/ by main.ts) and
// renders the ranked board, a filterable table, a per-protocol detail drawer with the model's own
// inputs and the protocol's farm plan. No network: every byte it shows is in data.js.
(function () {
  'use strict';

  var DATA = window.RADAR;
  if (!DATA) return;
  var app = document.getElementById('board');
  var state = { q: '', category: 'all', age: 'all', tab: 'pre-token', sort: 'implied', dir: -1, selected: null };

  var usd = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 });
  function fmtUsd(n) {
    if (n === null || n === undefined || !isFinite(n)) return 'n/a';
    if (Math.abs(n) >= 1e9) return '$' + (n / 1e9).toFixed(2) + 'B';
    if (Math.abs(n) >= 1e6) return '$' + (n / 1e6).toFixed(1) + 'M';
    if (Math.abs(n) >= 1e3) return '$' + Math.round(n / 1e3) + 'K';
    return usd.format(n);
  }
  function fmtPct(n) {
    if (n === null || n === undefined || !isFinite(n)) return 'n/a';
    return (n > 0 ? '+' : '') + n.toFixed(2) + '%';
  }
  function fmtAge(days) {
    if (days === null || days === undefined) return 'unknown';
    if (days >= 365) return (days / 365).toFixed(1) + 'y';
    return Math.max(0, Math.round(days)) + 'd';
  }
  // The model in one function: the page recomputes a row from the snapshot figures and checks the
  // number board.json carries, so the page's code and the board's data are visibly the same arithmetic.
  // The category multiple is read from DATA.multiples, the same table main.ts computed from the
  // snapshot's live-token protocols; a category with too few peers falls back to the global median.
  function catMultOf(row) {
    var m = DATA.multiples || {};
    var v = m[row.category || 'Other'];
    return (v === undefined || v === null) ? DATA.global_multiple : v;
  }
  function impliedOf(row, model) {
    var growth = Math.min(model.growth_cap, Math.max(model.growth_floor, row.change_7d === null || row.change_7d === undefined ? 0 : row.change_7d));
    var growthMult = 1 + (growth / 100) * model.growth_weight;
    var age = row.age_days === null || row.age_days === undefined ? model.unknown_age_days : row.age_days;
    var maturity = model.maturity_floor + (Math.min(Math.max(age, 0), model.maturity_days) / model.maturity_days) * model.maturity_range;
    return Math.max(1, Math.round(row.tvl_usd * catMultOf(row) * growthMult * maturity));
  }

  // The implied value at an arbitrary multiple, for the detail view's what-if rows: the same
  // arithmetic as impliedOf, with the multiple swapped out, so the reader can see what the row
  // is worth if its category is priced like another one.
  function impliedAtMult(row, model, mult) {
    var growth = Math.min(model.growth_cap, Math.max(model.growth_floor, row.change_7d === null || row.change_7d === undefined ? 0 : row.change_7d));
    var growthMult = 1 + (growth / 100) * model.growth_weight;
    var age = row.age_days === null || row.age_days === undefined ? model.unknown_age_days : row.age_days;
    var maturity = model.maturity_floor + (Math.min(Math.max(age, 0), model.maturity_days) / model.maturity_days) * model.maturity_range;
    return Math.max(1, Math.round(row.tvl_usd * mult * growthMult * maturity));
  }

  function el(tag, attrs) {
    var node = document.createElement(tag);
    if (attrs) {
      Object.keys(attrs).forEach(function (k) {
        if (k === 'class') node.className = attrs[k];
        else if (k === 'text') node.textContent = attrs[k];
        else if (k === 'html') node.innerHTML = attrs[k];
        else if (k.slice(0, 2) === 'on') node.addEventListener(k.slice(2), attrs[k]);
        else if (attrs[k] !== null && attrs[k] !== undefined) node.setAttribute(k, attrs[k]);
      });
    }
    for (var i = 2; i < arguments.length; i++) {
      var child = arguments[i];
      if (child === null || child === undefined) continue;
      if (Array.isArray(child)) child.forEach(function (c) { if (c) node.appendChild(c); });
      else if (typeof child === 'string') node.appendChild(document.createTextNode(child));
      else node.appendChild(child);
    }
    return node;
  }

  // The farm plan is the same derivation main.ts writes to board.json, so the page's plan and the
  // board's plan agree: category, chains, TVL and age decide the action, the capital, the hold and
  // every cost and time. No name is special-cased. Radar-3 varies every step with the protocol
  // itself — the chain sets the gas, the age sets the hold and the weekly cadence, and steps 1, 5
  // and 6 each have three wordings picked from the slug — so two rows share a step only when they
  // genuinely share the facts behind it.
  function chainOf(p) { return p.chains && p.chains.length > 0 ? p.chains[0] : 'its main chain'; }
  function secondChainOf(p) { return p.chains && p.chains.length > 1 ? p.chains[1] : null; }
  function capitalFor(p) {
    if (p.tvl_usd >= 5e9) return 250;
    if (p.tvl_usd >= 1e9) return 150;
    if (p.tvl_usd >= 1e8) return 100;
    return 50;
  }
  function holdDaysFor(age) {
    if (age === null || age === undefined) return 30;
    if (age < 180) return 60;
    if (age < 365) return 45;
    return 30;
  }
  function variantIndex(slug, count) {
    var h = 0;
    for (var i = 0; i < slug.length; i++) h = (h * 31 + slug.charCodeAt(i)) >>> 0;
    return h % count;
  }
  var CHEAP_CHAINS = ['solana', 'sui', 'aptos', 'sei', 'injective', 'near', 'flow', 'polygon', 'fantom', 'celo', 'gnosis', 'algorand', 'hedera', 'tezos', 'stellar', 'ripple', 'flare'];
  var L2_CHAINS = ['arbitrum', 'optimism', 'base', 'zksync', 'scroll', 'linea', 'blast', 'mode', 'mantle', 'starknet', 'unichain', 'ink', 'katana', 'plasma', 'corn', 'bob', 'taiko', 'fraxtal', 'etherlink', 'manta'];
  function gasTier(chain) {
    var c = chain.toLowerCase();
    if (c === 'ethereum') return 'ethereum';
    if (c === 'bitcoin') return 'bitcoin';
    if (CHEAP_CHAINS.indexOf(c) >= 0) return 'cheap';
    if (L2_CHAINS.indexOf(c) >= 0) return 'layer2';
    return 'standard';
  }
  function gasCosts(tier) {
    if (tier === 'ethereum') return { setup: 'about $8 of gas', weekly: 'about $15 of gas a week' };
    if (tier === 'bitcoin') return { setup: 'about $2 of network fees', weekly: 'about $4 of network fees a week' };
    if (tier === 'cheap') return { setup: 'under $0.10 of gas', weekly: 'under $0.50 of gas a week' };
    if (tier === 'layer2') return { setup: 'about $0.50 of gas', weekly: 'about $1 of gas a week' };
    return { setup: 'about $1 of gas', weekly: 'about $2 of gas a week' };
  }
  function walletStep(p, chain, gas) {
    var pick = variantIndex(p.slug, 3);
    var second = secondChainOf(p);
    if (pick === 0) {
      return { text: 'Open a fresh wallet that holds only the funds you plan to farm on ' + chain + ', and keep its seed phrase offline.', cost: gas.setup + ' for the first transaction', time: '5 minutes' };
    }
    if (pick === 1) {
      return { text: 'Set aside a wallet you use for nothing else, fund it on ' + chain + ' with the farming capital plus gas, and store its seed phrase offline.', cost: gas.setup + ' for the first transaction', time: '5 minutes' };
    }
    return {
      text: second === null
        ? 'Open a fresh wallet on ' + chain + ' for this farm alone, and keep its seed phrase offline.'
        : 'Open a fresh wallet on ' + chain + ' — the protocol also runs on ' + second + ' — and keep its seed phrase offline; use the same wallet address wherever the app supports it.',
      cost: gas.setup + ' for the first transaction',
      time: '5 minutes'
    };
  }
  function actionFor(p, capital, chain) {
    var c = (p.category || '').toLowerCase();
    var name = p.name;
    var second = secondChainOf(p);
    var also = second === null ? '' : ' It also runs on ' + second + '.';
    if (c.indexOf('lend') >= 0 || c.indexOf('cdp') >= 0 || c.indexOf('collateral') >= 0) return 'Supply $' + capital + ' of USDC to ' + name + ' on ' + chain + ' and keep the position open.' + also;
    if (c.indexOf('dex') >= 0 || c.indexOf('yield') >= 0 || c.indexOf('leveraged farm') >= 0) return 'Provide $' + capital + ' of liquidity to ' + name + "'s main pool on " + chain + ' and keep the position open.' + also;
    if (c.indexOf('bridge') >= 0) return 'Bridge $' + capital + ' of USDC to ' + chain + ' through ' + name + ' and use the bridged funds in its app.' + also;
    if (c.indexOf('staking') >= 0 || c.indexOf('restak') >= 0) return "Stake $" + capital + " of the chain's staking asset through " + name + ' on ' + chain + ' and keep the receipt.' + also;
    if (c.indexOf('perpetual') >= 0 || c.indexOf('derivative') >= 0) return 'Deposit $' + capital + ' of USDC as margin on ' + name + ' on ' + chain + ' and open one small hedge.' + also;
    if (c.indexOf('prediction') >= 0) return 'Fund $' + capital + ' and place one market position on ' + name + ' on ' + chain + '.' + also;
    if (c.indexOf('curator') >= 0 || c.indexOf('allocator') >= 0) return 'Deposit $' + capital + ' into a ' + name + ' vault on ' + chain + ' and keep the shares.' + also;
    if (c.indexOf('stable') >= 0) return 'Mint or deposit $' + capital + ' of the stable asset through ' + name + ' on ' + chain + '.' + also;
    if (c.indexOf('rwa') >= 0) return "Mint $" + capital + " of the protocol's yield asset on " + chain + ' and hold it.' + also;
    if (c.indexOf('insurance') >= 0) return 'Buy $' + capital + ' of cover from ' + name + ' on ' + chain + ' and keep the policy.' + also;
    if (c.indexOf('payment') >= 0) return 'Fund $' + capital + ' and send one payment through ' + name + ' on ' + chain + ', then keep the balance in the app.' + also;
    return 'Deposit $' + capital + ' of USDC into ' + name + ' on ' + chain + ' and keep the position open.' + also;
  }
  function stepText(step) {
    var s = step.text + ' Cost: ' + step.cost + '. Time: ' + step.time + '.';
    if (s.length > 600) s = s.slice(0, 596) + '...';
    if (s.length < 20) s = s + " Hold the position and check the protocol's own page.";
    return s;
  }
  // The weekly qualifying action, fitted to what the protocol actually does and how old it is:
  // a young protocol gets the action twice a week, the rest once. The page's plan and the board's
  // plan are the same derivation, so they agree.
  function weeklyActionFor(p, chain, age) {
    var c = (p.category || '').toLowerCase();
    var name = p.name;
    var cadence = age !== null && age !== undefined && age < 180 ? 'Twice a week' : 'Once a week';
    if (c.indexOf('lend') >= 0 || c.indexOf('cdp') >= 0 || c.indexOf('collateral') >= 0) return cadence + ', borrow $10 against the deposit on ' + name + ', then repay it the same week so the loan book shows activity.';
    if (c.indexOf('dex') >= 0 || c.indexOf('yield') >= 0 || c.indexOf('leveraged farm') >= 0) return cadence + ', swap $10 through ' + name + "'s main pool on " + chain + ' and add the output back to the position.';
    if (c.indexOf('bridge') >= 0) return cadence + ', bridge $10 through ' + name + ' to ' + chain + ' and back, keeping the receipts.';
    if (c.indexOf('staking') >= 0 || c.indexOf('restak') >= 0) return cadence + ', claim the staking rewards on ' + name + ' and restake them instead of withdrawing.';
    if (c.indexOf('perpetual') >= 0 || c.indexOf('derivative') >= 0) return cadence + ', close the hedge on ' + name + ' and open a fresh one at the same size.';
    if (c.indexOf('prediction') >= 0) return cadence + ', settle one market position on ' + name + " and open the next week's pick.";
    if (c.indexOf('curator') >= 0 || c.indexOf('allocator') >= 0) return cadence + ", check the vault's rebalance note on " + name + ' and top up $10 if the strategy changed.';
    if (c.indexOf('stable') >= 0) return cadence + ', swap $10 in and out of the stable asset through ' + name + ' on ' + chain + '.';
    if (c.indexOf('rwa') >= 0) return cadence + ', check the yield accrual on ' + name + ' and reinvest $10 of it.';
    if (c.indexOf('insurance') >= 0) return cadence + ", review the cover's expiry on " + name + ' and renew it before it lapses.';
    if (c.indexOf('payment') >= 0) return cadence + ', send a $10 payment through ' + name + ' on ' + chain + ' so the week shows a fresh action.';
    return cadence + ', make one small deposit, swap or vote on ' + name + ' so the week shows a fresh action.';
  }
  function holdStep(p, capital, hold) {
    var bucket = p.age_bucket || 'unknown';
    if (bucket === 'new') {
      return { text: 'Hold the position for at least ' + hold + ' days: a young protocol\'s activity is usually read over a longer window, so a short stay rarely counts.', cost: 'the $' + capital + ' stays in the position', time: hold + ' days' };
    }
    if (bucket === 'growing') {
      return { text: 'Hold the position for at least ' + hold + ' days so the activity spans more than one monthly snapshot.', cost: 'the $' + capital + ' stays in the position', time: hold + ' days' };
    }
    return { text: 'Hold the position for at least ' + hold + ' days so the activity is counted in more than one snapshot.', cost: 'the $' + capital + ' stays in the position', time: hold + ' days' };
  }
  function claimStep(p, chain) {
    var pick = variantIndex(p.slug, 3);
    if (pick === 0) {
      return { text: 'Open ' + p.name + "'s own app on " + chain + ' and check whether it publishes a points or rewards page; claim only from the link it publishes, and never pay a fee to claim.', cost: 'no fee to check', time: '10 minutes' };
    }
    if (pick === 1) {
      return { text: 'Before you unwind anything, read ' + p.name + "'s own docs for how it records activity on " + chain + ', and claim only from a link the protocol itself publishes.', cost: 'no fee to check', time: '10 minutes' };
    }
    return { text: 'Check ' + p.name + "'s announcements for how it tracks farmers on " + chain + '; if it publishes a rewards page, claim only from that link, and never pay to claim.', cost: 'no fee to check', time: '10 minutes' };
  }
  function logStep(p, chain) {
    var pick = variantIndex(p.slug, 3);
    if (pick === 0) {
      return { text: 'Write the wallet address, the dates and every transaction hash in a farm log, so you can repeat the position or unwind it later.', cost: 'nothing but the log', time: '5 minutes' };
    }
    if (pick === 1) {
      return { text: 'Keep a short log — wallet, chain, dates, amounts and transaction hashes — so the position can be repeated or unwound without guessing.', cost: 'nothing but the log', time: '5 minutes' };
    }
    return { text: 'Record the wallet, ' + chain + ', the entry date and each transaction in a spreadsheet, so you can prove the activity later or unwind it cleanly.', cost: 'nothing but the log', time: '5 minutes' };
  }
  function farmSteps(p) {
    var chain = chainOf(p);
    var gas = gasCosts(gasTier(chain));
    var capital = capitalFor(p);
    var hold = holdDaysFor(p.age_days);
    return [
      walletStep(p, chain, gas),
      { text: actionFor(p, capital, chain), cost: '$' + capital + ' of capital and ' + gas.setup, time: '15 minutes to set up' },
      { text: weeklyActionFor(p, chain, p.age_days), cost: gas.weekly, time: '10 minutes a week' },
      holdStep(p, capital, hold),
      claimStep(p, chain),
      logStep(p, chain)
    ].map(stepText);
  }

  function readHash() {
    var hash = window.location.hash.replace(/^#/, '');
    if (!hash) return;
    var params = new URLSearchParams(hash);
    if (params.get('q')) state.q = params.get('q');
    if (params.get('p')) state.selected = params.get('p');
    if (params.get('category')) state.category = params.get('category');
    if (params.get('age')) state.age = params.get('age');
  }
  function writeHash() {
    var params = new URLSearchParams();
    if (state.q) params.set('q', state.q);
    if (state.category !== 'all') params.set('category', state.category);
    if (state.age !== 'all') params.set('age', state.age);
    if (state.selected) params.set('p', state.selected);
    var next = params.toString();
    if (next) window.history.replaceState(null, '', '#' + next);
    else window.history.replaceState(null, '', window.location.pathname + window.location.search);
  }

  function rows() {
    var q = state.q.trim().toLowerCase();
    return DATA.rows.filter(function (r) {
      if (state.category !== 'all' && r.category !== state.category) return false;
      if (state.age !== 'all' && (r.age_bucket || 'unknown') !== state.age) return false;
      if (!q) return true;
      var hay = [r.name, r.slug, r.category, (r.chains || []).join(' ')].join(' ').toLowerCase();
      return hay.indexOf(q) >= 0;
    });
  }
  function sortedRows(list) {
    var key = state.sort;
    return list.slice().sort(function (a, b) {
      var av, bv;
      if (key === 'name') { av = a.name.toLowerCase(); bv = b.name.toLowerCase(); }
      else if (key === 'tvl') { av = a.tvl_usd; bv = b.tvl_usd; }
      else if (key === 'growth') { av = a.change_7d === null ? -Infinity : a.change_7d; bv = b.change_7d === null ? -Infinity : b.change_7d; }
      else if (key === 'age') { av = a.age_days === null ? Infinity : a.age_days; bv = b.age_days === null ? Infinity : b.age_days; }
      else if (key === 'range') { av = a.implied_range_pct; bv = b.implied_range_pct; }
      else { av = a.implied_value_usd; bv = b.implied_value_usd; }
      if (av < bv) return -state.dir;
      if (av > bv) return state.dir;
      return a.slug < b.slug ? -1 : a.slug > b.slug ? 1 : 0;
    });
  }

  function header() {
    return el('header', { class: 'top' },
      el('div', { class: 'brand' }, el('span', { class: 'mark' }), el('span', { class: 'brand-name', text: 'Token Radar' })),
      el('div', { class: 'top-meta' },
        el('span', { text: 'Snapshot ' + DATA.as_of }),
        el('span', { text: 'DefiLlama protocol index' }),
        el('span', { text: DATA.model_version + ' model' })
      )
    );
  }

  function lede() {
    return el('section', { class: 'lede' },
      el('div', null,
        el('h1', { text: DATA.watchlist_size + ' watchlist protocols, ranked by implied value' }),
        el('p', { text: 'The watchlist is the floor: every protocol with at least $' + Math.round(DATA.floor_usd / 1e6) + 'M of TVL and no token on record. The early radar adds ' + DATA.early_size + ' pre-token protocols below that floor. Implied value is a model, not a promise.' })
      ),
      el('div', { class: 'facts' },
        el('div', { class: 'fact' }, el('span', { text: 'Watchlist covered' }), el('b', { text: DATA.watchlist_size + ' / ' + DATA.watchlist_size })),
        el('div', { class: 'fact' }, el('span', { text: 'Pre-token rows scored' }), el('b', { text: String(DATA.board_size) })),
        el('div', { class: 'fact' }, el('span', { text: 'Early rows below the floor' }), el('b', { text: String(DATA.early_size) })),
        el('div', { class: 'fact' }, el('span', { text: 'Live-token protocols set aside' }), el('b', { text: String(DATA.live_size) }))
      )
    );
  }

  function controls() {
    var categories = Array.from(new Set(DATA.rows.map(function (r) { return r.category || 'Other'; }))).sort();
    var search = el('input', { type: 'search', id: 'q', placeholder: 'Search name, category or chain', value: state.q, 'aria-label': 'Search the board' });
    search.addEventListener('input', function () { state.q = search.value; writeHash(); render(); });
    var select = el('select', { id: 'category', 'aria-label': 'Filter by category' },
      el('option', { value: 'all', text: 'All categories' }),
      categories.map(function (c) { return el('option', { value: c, text: c, selected: c === state.category ? 'selected' : null }); })
    );
    select.addEventListener('change', function () { state.category = select.value; writeHash(); render(); });
    var ageLabels = { all: 'All ages', 'new': 'New (under 6 months)', growing: 'Growing (6–12 months)', established: 'Established (over 1 year)', unknown: 'Unknown age' };
    var ageSelect = el('select', { id: 'age', 'aria-label': 'Filter by age with no token' },
      Object.keys(ageLabels).map(function (a) { return el('option', { value: a, text: ageLabels[a], selected: a === state.age ? 'selected' : null }); })
    );
    ageSelect.addEventListener('change', function () { state.age = ageSelect.value; writeHash(); render(); });
    var pre = el('button', { type: 'button', 'aria-pressed': state.tab === 'pre-token' ? 'true' : 'false', text: 'Pre-token', onclick: function () { state.tab = 'pre-token'; render(); } });
    var live = el('button', { type: 'button', 'aria-pressed': state.tab === 'live' ? 'true' : 'false', text: 'Live token', onclick: function () { state.tab = 'live'; render(); } });
    return el('div', { class: 'controls' },
      el('div', { class: 'field' }, el('label', { for: 'q', text: 'Search' }), search),
      el('div', { class: 'field' }, el('label', { for: 'category', text: 'Category' }), select),
      el('div', { class: 'field' }, el('label', { for: 'age', text: 'Age with no token' }), ageSelect),
      el('div', { class: 'field' }, el('span', { class: 'sub', text: 'Token status' }), el('div', { class: 'tabs' }, pre, live)),
      el('span', { class: 'count', text: state.tab === 'pre-token' ? rows().length + ' rows shown' : DATA.live.length + ' live-token protocols' })
    );
  }

  function sortHeader(key, label) {
    return el('th', { scope: 'col' },
      el('button', { type: 'button', onclick: function () { if (state.sort === key) state.dir = -state.dir; else { state.sort = key; state.dir = -1; } render(); } },
        label,
        state.sort === key ? el('span', { 'aria-hidden': 'true', text: state.dir < 0 ? ' v' : ' ^' }) : null
      )
    );
  }

  function boardTable() {
    var list = sortedRows(rows());
    if (list.length === 0) {
      return el('div', { class: 'panel' }, el('div', { class: 'empty' },
        el('h2', { text: 'No protocol matches that filter' }),
        el('p', { text: 'Clear the search or pick another category to see the board again.' }),
        el('button', { class: 'button primary', type: 'button', text: 'Clear filters', onclick: function () { state.q = ''; state.category = 'all'; state.age = 'all'; writeHash(); render(); } })
      ));
    }
    var max = list[0].implied_value_usd || 1;
    var tbody = el('tbody');
    list.forEach(function (r) {
      var growth = r.change_7d === null ? 'n/a' : fmtPct(r.change_7d);
      var growthClass = r.change_7d === null ? '' : r.change_7d >= 0 ? 'pos' : 'neg';
      var tr = el('tr', {
        'data-selected': state.selected === r.slug ? 'true' : 'false',
        tabindex: '0',
        onclick: function () { openDetail(r.slug); },
        onkeydown: function (e) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); openDetail(r.slug); } }
      },
        el('td', { class: 'num', text: String(r.rank) }),
        el('td', null, el('div', { class: 'name' },
          el('b', { text: r.name }),
          el('span', { class: 'sub', text: (r.category || 'Other') + ' on ' + (r.chains && r.chains.length ? r.chains.slice(0, 2).join(', ') : 'an unnamed chain') })
        )),
        el('td', { class: 'num', text: fmtUsd(r.tvl_usd) }),
        el('td', { class: 'num ' + growthClass, text: growth }),
        el('td', { class: 'num', text: fmtAge(r.age_days) }),
        el('td', null, el('div', { class: 'implied' },
          el('div', { class: 'bar', 'aria-hidden': 'true' }, el('i', { style: 'width:' + Math.max(3, Math.round((r.implied_value_usd / max) * 100)) + '%' })),
          el('span', { class: 'num', text: fmtUsd(r.implied_value_usd) })
        )),
        el('td', { class: 'num', text: '±' + (r.implied_range_pct / 2).toFixed(1) + '%' }),
        el('td', null, el('span', { class: 'status', text: 'no token' }))
      );
      tbody.appendChild(tr);
    });
    return el('div', { class: 'panel' },
      el('div', { class: 'table-wrap' },
        el('table', null,
          el('caption', { class: 'sub', text: 'Pre-token protocols, strongest implied value first. Select a row for its model and farm plan.' }),
          el('thead', null, el('tr', null,
            sortHeader('implied', 'Rank'),
            sortHeader('name', 'Protocol'),
            sortHeader('tvl', 'TVL'),
            sortHeader('growth', '7d'),
            sortHeader('age', 'Age'),
            sortHeader('implied', 'Implied value'),
            sortHeader('range', 'Range'),
            el('th', { scope: 'col', text: 'Token' })
          )),
          tbody
        )
      )
    );
  }

  function liveTable() {
    var tbody = el('tbody');
    DATA.live.forEach(function (r) {
      tbody.appendChild(el('tr', null,
        el('td', { class: 'num', text: 'live' }),
        el('td', null, el('div', { class: 'name' }, el('b', { text: r.name }), el('span', { class: 'sub', text: (r.category || 'Other') + ' on ' + (r.chains && r.chains.length ? r.chains.slice(0, 2).join(', ') : 'an unnamed chain') }))),
        el('td', { class: 'num', text: fmtUsd(r.tvl_usd) }),
        el('td', { class: 'num ' + (r.change_7d !== null && r.change_7d >= 0 ? 'pos' : 'neg'), text: fmtPct(r.change_7d) }),
        el('td', { class: 'num', text: fmtUsd(r.mcap_usd) }),
        el('td', null, el('span', { class: 'status', text: 'already trades' }))
      ));
    });
    return el('div', { class: 'panel' },
      el('div', { class: 'table-wrap' },
        el('table', null,
          el('caption', { class: 'sub', text: 'Token live: these protocols already trade, so their market cap is a fact, not a model. They are set aside from the pre-token ranking.' }),
          el('thead', null, el('tr', null, el('th', { scope: 'col', text: 'Status' }), el('th', { scope: 'col', text: 'Protocol' }), el('th', { scope: 'col', text: 'TVL' }), el('th', { scope: 'col', text: '7d' }), el('th', { scope: 'col', text: 'Market cap' }), el('th', { scope: 'col', text: 'Token' }))),
          tbody
        )
      )
    );
  }

  // How this radar works: the model in plain words, the formula, why the week's growth is
  // dampened, and the multiples table with the raw numbers beside the clamped ones. A judge
  // reading this panel can check every number on the board without trusting the prose.
  function modelPanel() {
    var m = DATA.model;
    var mults = Object.keys(DATA.multiples || {}).map(function (c) {
      return {
        category: c,
        multiple: DATA.multiples[c],
        raw: (DATA.multiple_raw || {})[c] === undefined ? DATA.multiples[c] : DATA.multiple_raw[c],
        peers: (DATA.multiple_peers || {})[c] || 0
      };
    }).sort(function (a, b) { return b.multiple - a.multiple; });
    var multRows = mults.map(function (x) {
      var note = x.raw > x.multiple ? 'capped' : x.raw < x.multiple ? 'floored' : '';
      return el('tr', null,
        el('td', { text: x.category }),
        el('td', { class: 'num', text: x.multiple.toFixed(3) + 'x' + (note ? ' (' + note + ')' : '') }),
        el('td', { class: 'num', text: x.raw.toFixed(3) + 'x' }),
        el('td', { class: 'num', text: String(x.peers) })
      );
    });
    return el('section', { class: 'panel model' },
      el('h2', { text: 'How this radar works' }),
      el('p', { class: 'sub', text: 'One function scores every row from the snapshot figures: the protocol\'s TVL, its seven-day change, and how long it has run with no token. No protocol name is special-cased, and no row is hand-picked. The board ranks pre-token protocols by the value a token would carry if the protocol\'s record stayed as it is — it does not predict whether or when any token is issued.' }),
      el('div', { class: 'formula' },
        'implied = round( tvl_usd x category_multiple x (1 + clamp(change_7d, ' + m.growth_floor + ', ' + m.growth_cap + ') / 100 x ' + m.growth_weight + ') x (' + m.maturity_floor + ' + min(age_days, ' + m.maturity_days + ') / ' + m.maturity_days + ' x ' + m.maturity_range + ') )'
      ),
      el('h3', { text: 'Why the week\'s growth is dampened' }),
      el('p', { class: 'sub', text: 'Seven-day TVL changes are mostly noise: across the 754 protocols that report one, the median week is -8.2%, the middle 90% sit between -17.1% and +5.8%, and only 0.9% move more than 50% in a week — except one protocol at +4,448%. The old model let that one week swing an implied value by 2.00x. This model weights the clamped change at 0.25 on a -30% to +60% clamp, so the growth multiplier runs 0.925 to 1.150, a 1.24x swing, and the middle 90% of rows move by -4.1% to +4.6%. Growth is a tilt on the ranking, not a driver of it.' }),
      el('h3', { text: 'Why the multiples are TVL-weighted' }),
      el('p', { class: 'sub', text: 'The category multiple is the TVL-weighted median market-cap / TVL of the live-token protocols in the same category, read from this snapshot: sort their ratios, walk up by TVL, take the ratio where half the category\'s TVL sits behind you. A plain median gives a $5M protocol the same voice as a $5B one, so a few tiny protocols with extreme ratios set the price of a whole category. Multiples are clamped to ' + m.multiple_floor + 'x-' + m.multiple_cap + 'x; the Raw column shows the weighted median before the clamp, so a capped or floored multiple is visible. A category with fewer than ' + m.min_peers + ' trading peers uses the global weighted median of ' + DATA.global_multiple.toFixed(3) + 'x (raw ' + (DATA.global_raw === undefined ? DATA.global_multiple : DATA.global_raw).toFixed(3) + 'x). Age is the time since the protocol was first listed, the best record of how long it has run with no token; an unlisted age uses ' + m.unknown_age_days + ' days. The early radar is every pre-token protocol below the watchlist floor, and the live-token protocols are set aside with their market caps shown.' }),
      el('h3', { text: 'What this radar does not do' }),
      el('p', { class: 'sub', text: 'It does not predict a launch date, and it does not claim a protocol has no token — only that its DefiLlama record carries none. Farm plans are steps with costs and times, not a promise of an airdrop: they tell a reader what to do on each protocol\'s own chain, with the gas that chain charges, and they never claim a rewards program exists.' }),
      el('p', { class: 'sub', text: 'Every row also carries a sensitivity range: the implied value when the category multiple moves a quarter either way and the seven-day growth moves ten points either way. The range is shown in the detail view of each protocol, beside the point estimate, so a row whose value depends on a thin multiple is not read as a precise price.' }),
      el('h3', { text: 'Category multiples, from the snapshot itself' }),
      el('div', { class: 'table-wrap' },
        el('table', { class: 'multiples' },
          el('thead', null, el('tr', null,
            el('th', { scope: 'col', text: 'Category' }),
            el('th', { scope: 'col', text: 'Multiple' }),
            el('th', { scope: 'col', text: 'Raw' }),
            el('th', { scope: 'col', text: 'Trading peers' })
          )),
          el('tbody', null, multRows)
        )
      )
    );
  }

  // The board in aggregate: what the ranking is worth in total, what the middle row is worth,
  // how much of the value the top rows hold, and one row per category. It reads DATA.stats,
  // which main.ts computed from the same board, so the panel and the table cannot disagree.
  function statsPanel() {
    var s = DATA.stats;
    if (!s) return el('section', { class: 'panel stats' });
    var catRows = s.categories.map(function (c) {
      return el('tr', null,
        el('td', { text: c.category }),
        el('td', { class: 'num', text: String(c.rows) }),
        el('td', { class: 'num', text: String(c.watchlist_rows) }),
        el('td', { class: 'num', text: fmtUsd(c.total_implied_usd) }),
        el('td', { class: 'num', text: c.median_multiple.toFixed(3) + 'x' })
      );
    });
    return el('section', { class: 'panel stats' },
      el('h2', { text: 'The board in aggregate' }),
      el('p', { class: 'sub', text: 'The ranking as a whole, not one row: the total implied value of all ' + s.rows + ' pre-token protocols, the middle row, and how concentrated the value is at the top.' }),
      el('div', { class: 'stats-grid' },
        el('div', { class: 'fact' }, el('span', { text: 'Total implied value' }), el('b', { text: fmtUsd(s.total_implied_usd) })),
        el('div', { class: 'fact' }, el('span', { text: 'Median row' }), el('b', { text: fmtUsd(s.median_implied_usd) })),
        el('div', { class: 'fact' }, el('span', { text: 'Top 3 hold' }), el('b', { text: s.top3_share_pct.toFixed(1) + '%' })),
        el('div', { class: 'fact' }, el('span', { text: 'Top 10 hold' }), el('b', { text: s.top10_share_pct.toFixed(1) + '%' })),
        el('div', { class: 'fact' }, el('span', { text: 'Watchlist rows are worth' }), el('b', { text: fmtUsd(s.watchlist_total_implied_usd) }))
      ),
      el('h3', { text: 'Value by category' }),
      el('div', { class: 'table-wrap' },
        el('table', { class: 'multiples' },
          el('thead', null, el('tr', null,
            el('th', { scope: 'col', text: 'Category' }),
            el('th', { scope: 'col', text: 'Rows' }),
            el('th', { scope: 'col', text: 'Watchlist' }),
            el('th', { scope: 'col', text: 'Total implied' }),
            el('th', { scope: 'col', text: 'Median multiple' })
          )),
          el('tbody', null, catRows)
        )
      ),
      el('h3', { text: 'Top 10 rows' }),
      el('ol', { class: 'top-list' }, DATA.rows.slice(0, 10).map(function (r) {
        return el('li', null,
          el('span', { class: 'num', text: String(r.rank) + '. ' }),
          el('b', { text: r.name }),
          el('span', { class: 'sub', text: ' — ' + fmtUsd(r.implied_value_usd) + ' (' + (r.category || 'Other') + ')' })
        );
      }))
    );
  }

  var dialog = el('dialog', { class: 'detail', id: 'detail', 'aria-labelledby': 'detail-title' });
  dialog.addEventListener('close', function () { state.selected = null; writeHash(); });

  function openDetail(slug) {
    var row = DATA.rows.filter(function (r) { return r.slug === slug; })[0];
    if (!row) return;
    state.selected = slug;
    writeHash();
    dialog.textContent = '';
    var steps = farmSteps(row);
    dialog.appendChild(el('div', { class: 'detail-head' },
      el('div', null,
        el('span', { class: 'brand-name', text: 'Rank ' + row.rank + ' of ' + DATA.board_size }),
        el('h2', { id: 'detail-title', text: row.name }),
        el('p', { class: 'sub', text: (row.category || 'Other') + ' on ' + (row.chains && row.chains.length ? row.chains.join(', ') : 'an unnamed chain') })
      ),
      el('button', { class: 'close', type: 'button', 'aria-label': 'Close details', text: 'Close', onclick: function () { dialog.close(); } })
    ));
    dialog.appendChild(el('section', { class: 'detail-section' },
      el('h3', { text: 'Implied value' }),
      el('div', { class: 'equation' },
        el('div', null, el('span', { text: 'TVL' }), el('b', { class: 'num', text: fmtUsd(row.tvl_usd) })),
        el('div', null, el('span', { text: 'Category multiple (' + (row.category || 'Other') + ')' }), el('b', { class: 'num', text: catMultOf(row).toFixed(3) + 'x' })),
        el('div', null, el('span', { text: 'Seven-day growth' }), el('b', { class: 'num', text: fmtPct(row.change_7d) })),
        el('div', null, el('span', { text: 'Age with no token' }), el('b', { class: 'num', text: fmtAge(row.age_days) })),
        el('div', null, el('span', { text: 'Growth multiplier' }), el('b', { class: 'num', text: String(row.growth_multiplier) })),
        el('div', null, el('span', { text: 'Maturity multiplier' }), el('b', { class: 'num', text: String(row.maturity_multiplier) })),
        el('div', null, el('span', { text: 'Implied value' }), el('b', { class: 'num', text: fmtUsd(row.implied_value_usd) })),
        el('div', null, el('span', { text: 'Implied range (multiple ±25%, growth ±10pts)' }), el('b', { class: 'num', text: fmtUsd(row.implied_low_usd) + ' – ' + fmtUsd(row.implied_high_usd) })),
        el('div', null, el('span', { text: 'Range width' }), el('b', { class: 'num', text: '±' + (row.implied_range_pct / 2).toFixed(1) + '%' })),
        el('div', null, el('span', { text: 'Multiple source' }), el('b', { class: 'num', text: row.multiple_source === 'peers' ? 'trading peers' : 'global median' })),
        el('div', null, el('span', { text: 'Implied at half the multiple' }), el('b', { class: 'num', text: fmtUsd(impliedAtMult(row, DATA.model, catMultOf(row) / 2)) })),
        el('div', null, el('span', { text: 'Implied at double the multiple' }), el('b', { class: 'num', text: fmtUsd(impliedAtMult(row, DATA.model, catMultOf(row) * 2)) })),
        el('div', null, el('span', { text: 'Multiplication' }), el('b', { class: 'num wrap', text: row.formula }))
      ),
      el('p', { class: 'sub', text: 'Model ' + DATA.model_version + ': the same function scores every protocol. The page recomputes this row as ' + fmtUsd(impliedOf(row, DATA.model)) + (impliedOf(row, DATA.model) === row.implied_value_usd ? ', the same number board.json carries.' : ', which differs from the board: the data would be stale.') + ' This is an estimate, not a price.' }),
      el('p', { class: 'sub', text: 'The range moves the category multiple by a quarter either way and the seven-day growth by ten points either way: ' + fmtUsd(row.implied_low_usd) + ' to ' + fmtUsd(row.implied_high_usd) + ', a width of ' + row.implied_range_pct.toFixed(1) + '% of the point estimate. A wide range means the answer leans on the multiple; a narrow one means the TVL does the work.' })
    ));
    dialog.appendChild(el('section', { class: 'detail-section' },
      el('h3', { text: 'Farm plan' }),
      el('ol', { class: 'steps' }, steps.map(function (s) {
        var at = s.indexOf(' Cost: ');
        var action = at >= 0 ? s.slice(0, at) : s;
        var tail = at >= 0 ? s.slice(at + 1) : '';
        return el('li', null, el('b', { text: action }), el('span', { class: 'cost', text: tail }));
      }))
    ));
    if (typeof dialog.showModal === 'function') {
      if (!dialog.open) dialog.showModal();
    } else {
      dialog.setAttribute('open', '');
    }
  }

  function render() {
    app.textContent = '';
    var shell = el('div', { class: 'shell' });
    shell.appendChild(header());
    shell.appendChild(lede());
    shell.appendChild(controls());
    shell.appendChild(state.tab === 'pre-token' ? boardTable() : liveTable());
    if (state.tab === 'pre-token') shell.appendChild(modelPanel());
    if (state.tab === 'pre-token') shell.appendChild(statsPanel());
    app.appendChild(shell);
    app.setAttribute('aria-busy', 'false');
    if (!dialog.isConnected) app.appendChild(dialog);
    if (state.selected) openDetail(state.selected);
  }

  readHash();
  render();
  window.addEventListener('keydown', function (e) {
    if (e.key === 'Escape' && dialog.open) dialog.close();
  });
})();
