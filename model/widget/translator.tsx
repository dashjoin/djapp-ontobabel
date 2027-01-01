export default ({ React, sdk, ui }) => {
  const list = (x) => (Array.isArray(x) ? x : x ? [x] : []);

  /** records to start with. The data is made up */
  const EXAMPLES = [
    { text: 'Address: Stripe to PayPal', from: 'stripe:address', to: 'paypal-orders:address_portable', record: { line1: 'Unter den Linden 1', line2: '3rd floor', city: 'Berlin', state: 'BE', postal_code: '10117', country: 'DE' } },
    { text: 'Customer: Stripe to Square', from: 'stripe:customer', to: 'square:Customer', record: { id: 'cus_example', name: 'Jo Doe', email: 'jo@example.com', phone: '+49 30 1234567', created: 1767225600, address: { line1: 'Unter den Linden 1', city: 'Berlin', postal_code: '10117', country: 'DE' } } },
    { text: 'Invoice: Stripe to Xero', from: 'stripe:invoice', to: 'xero-accounting:Invoice', record: { id: 'in_example', number: 'A-0001', status: 'open', currency: 'eur', amount_due: 11900, due_date: 1767225600 } },
  ];

  const STATUS = {
    copied: ['Copied', 'var(--chart-3, var(--primary))'],
    converted: ['Converted', 'var(--chart-3, var(--primary))'],
    check: ['Please check', 'var(--chart-2)'],
    open: ['Left out', 'var(--destructive)'],
    missing: ['Required, missing', 'var(--destructive)'],
    gap: ['No match', 'var(--muted-foreground)'],
  };
  const ORDER = ['missing', 'open', 'check', 'converted', 'copied', 'gap'];
  const box = { width: '100%', height: 320, resize: 'vertical', fontFamily: 'ui-monospace, Menlo, monospace', fontSize: 13, lineHeight: 1.5, whiteSpace: 'pre', overflow: 'auto', padding: 12, margin: 0, border: '1px solid var(--border)', borderRadius: 'var(--radius)', background: 'var(--background)', color: 'var(--foreground)' };
  const select = { width: '100%', padding: '8px 10px', border: '1px solid var(--input)', borderRadius: 'var(--radius)', background: 'var(--background)', color: 'var(--foreground)', fontSize: 14 };
  const href = (id) => '/resource/postgres/class/' + encodeURIComponent(id);

  return function Translator() {
    const classes = sdk.useDjQuery({ database: 'postgres', query: 'translate-classes' });
    const run = sdk.useRunExpression();
    const [from, setFrom] = React.useState(EXAMPLES[0].from);
    const [to, setTo] = React.useState(EXAMPLES[0].to);
    const [text, setText] = React.useState(JSON.stringify(EXAMPLES[0].record, null, 2));
    const [answer, setAnswer] = React.useState(null);
    const [error, setError] = React.useState(null);
    const [view, setView] = React.useState('result');
    const all = list(classes.data);
    const ready = all.length > 0;

    /* translates while typing. Only the answer to the newest question counts */
    const turn = React.useRef(0);
    React.useEffect(() => {
      if (!ready || !from || !to) return;
      const mine = ++turn.current;
      const timer = setTimeout(async () => {
        let record;
        try { record = JSON.parse(text); } catch (e) { setError('This is not valid JSON yet: ' + e.message); return; }
        try {
          const r = await run("$call('translate', {'from': from, 'to': to, 'record': record})", { from, to, record });
          if (mine !== turn.current) return;
          if (!r || !r.rows) throw new Error('No answer from the server');
          setAnswer(r); setError(null);
        } catch (e) { if (mine === turn.current) setError(e.message || String(e)); }
      }, 400);
      return () => clearTimeout(timer);
    }, [from, to, text, ready]);

    if (classes.error) return <ui.ErrorBox error={classes.error} />;
    if (classes.isLoading) return <ui.Loading />;
    const byId = new Map(all.map((c) => [c.id, c]));
    const hub = (byId.get(from) || byId.get(to) || all[0] || {}).hub;
    const members = all.filter((c) => c.hub === hub);
    const groups = all.filter((c) => c.id === c.hub);
    const name = (id) => { const c = byId.get(id); return c ? `${c.source}: ${c.name}` : id; };
    const skeleton = '{\n  \n}';
    const chooseGroup = (h) => {
      const m = all.filter((c) => c.hub === h);
      setFrom(h); setTo((m.find((c) => c.source !== byId.get(h).source) || m.find((c) => c.id !== h) || {}).id); setText(skeleton); setAnswer(null);
    };
    const start = (e) => { setFrom(e.from); setTo(e.to); setText(JSON.stringify(e.record, null, 2)); setAnswer(null); setError(null); };
    /* the translation becomes the input, to go back */
    const swap = () => { setFrom(to); setTo(from); if (answer && answer.result && Object.keys(answer.result).length) setText(JSON.stringify(answer.result, null, 2)); setAnswer(null); };
    const rows = answer ? [...list(answer.rows)].sort((a, b) => ORDER.indexOf(a.status) - ORDER.indexOf(b.status)) : [];
    const used = rows.filter((r) => r.approved !== undefined && ['copied', 'converted', 'check'].includes(r.status));
    const drafts = used.filter((r) => !r.approved).length;
    const output = answer ? (view === 'result' ? JSON.stringify(answer.result || {}, null, 2) : answer.mapping) : '';
    const count = (s) => rows.filter((r) => s.includes(r.status)).length;
    const copy = async () => { await navigator.clipboard.writeText(output); sdk.notify('Copied', 'success'); };

    return (
      <div className="flex flex-col gap-4">
        <ui.Card className="py-4">
          <ui.CardContent className="px-4">
            <div className="flex flex-wrap items-center gap-2" style={{ marginBottom: 16 }}>
              <span className="text-sm text-muted-foreground">Try</span>
              {EXAMPLES.filter((e) => byId.has(e.from) && byId.has(e.to)).map((e) => <ui.Button key={e.text} variant="outline" size="sm" onClick={() => start(e)}>{e.text}</ui.Button>)}
            </div>
            <label className="text-sm">What
              <select aria-label="What" style={{ ...select, marginBottom: 16 }} value={hub} onChange={(e) => chooseGroup(e.target.value)}>
                {groups.map((g) => <option key={g.hub} value={g.hub}>{`${g.name} (${g.publishers} publishers)`}</option>)}
              </select>
            </label>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 340px), 1fr))', gap: 16 }}>
              <div>
                <label className="text-sm">From
                  <select aria-label="From" style={select} value={from} onChange={(e) => { if (e.target.value === to) setTo(from); setFrom(e.target.value); setText(skeleton); setAnswer(null); }}>
                    {members.map((c) => <option key={c.id} value={c.id}>{name(c.id)}</option>)}
                  </select>
                </label>
                <div className="flex items-center" style={{ height: 40 }}><ui.AppLink href={href(from)}>Show fields</ui.AppLink></div>
                <textarea aria-label="Record" spellCheck={false} style={box} value={text} onChange={(e) => setText(e.target.value)} />
              </div>
              <div>
                <label className="text-sm">To
                  <select aria-label="To" style={select} value={to} onChange={(e) => { if (e.target.value === from) setFrom(to); setTo(e.target.value); setAnswer(null); }}>
                    {members.map((c) => <option key={c.id} value={c.id}>{name(c.id)}</option>)}
                  </select>
                </label>
                <div className="flex items-center gap-2" style={{ height: 40 }}>
                  <ui.Button size="sm" variant={view === 'result' ? 'default' : 'outline'} aria-pressed={view === 'result'} onClick={() => setView('result')}>Result</ui.Button>
                  <ui.Button size="sm" variant={view === 'mapping' ? 'default' : 'outline'} aria-pressed={view === 'mapping'} onClick={() => setView('mapping')}>JSONata mapping</ui.Button>
                  <span style={{ flex: 1 }} />
                  <ui.Button size="sm" variant="ghost" onClick={swap}>Swap</ui.Button>
                  <ui.Button size="sm" variant="ghost" onClick={copy} disabled={!output}>Copy</ui.Button>
                </div>
                <pre data-testid="output" tabIndex={0} aria-label="Translation" style={{ ...box, opacity: error ? 0.5 : 1 }}>{output}</pre>
              </div>
            </div>
            {error && <div role="status" className="text-sm" style={{ marginTop: 12, color: 'var(--destructive)' }}>{error}</div>}
          </ui.CardContent>
        </ui.Card>
        {answer && rows.length > 0 && (
          <ui.Card className="py-4">
            <ui.CardContent className="px-4">
              <div data-testid="summary" className="font-semibold">
                {count(['copied', 'converted', 'check'])} fields translated, {count(['open'])} left out, {count(['gap'])} without a match{count(['missing']) ? `, ${count(['missing'])} required but missing` : ''}
              </div>
              {drafts > 0 && <div className="text-sm text-muted-foreground" style={{ marginTop: 4 }}>Draft: {drafts} of the {used.length} links used are suggestions that nobody has approved yet. They are marked with a question mark.</div>}
              <div style={{ overflowX: 'auto', marginTop: 12 }}>
                <table data-testid="fields" className="text-sm" style={{ width: '100%', borderCollapse: 'collapse' }}>
                  <thead><tr>{['Field', 'Becomes', '', 'Note'].map((h, i) => <th key={i} style={{ textAlign: 'left', padding: '6px 12px 6px 0', borderBottom: '1px solid var(--border)' }}>{h}</th>)}</tr></thead>
                  <tbody>
                    {rows.map((r, i) => (
                      <tr key={i}>
                        {[<code>{r.field || '–'}</code>, r.to ? <code>{r.to}{r.approved === false ? ' ?' : ''}</code> : '–', <span style={{ color: STATUS[r.status][1], fontWeight: 600, whiteSpace: 'nowrap' }}>{STATUS[r.status][0]}</span>, r.note || ''].map((c, j) => (
                          <td key={j} style={{ padding: '6px 12px 6px 0', borderBottom: '1px solid var(--border)', verticalAlign: 'top' }}>{c}</td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </ui.CardContent>
          </ui.Card>
        )}
      </div>
    );
  };
};
