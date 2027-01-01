export default ({ React, sdk, ui }) => {
  const W = 900, H = 640;

  /** places the sources: connected ones attract each other, all others keep their distance. Always the same result for the same data */
  function place(nodes, edges) {
    const at = nodes.map((n, i) => {
      const t = (2 * Math.PI * i) / nodes.length;
      return { x: W / 2 + 180 * Math.cos(t), y: H / 2 + 150 * Math.sin(t) };
    });
    const index = new Map(nodes.map((n, i) => [n.id, i]));
    const rest = Math.max(90, 420 / Math.sqrt(nodes.length || 1));
    for (let step = 0; step < 400; step++) {
      const heat = 12 * (1 - step / 400) + 0.2;
      const move = at.map((p) => ({ x: (W / 2 - p.x) * 0.02, y: (H / 2 - p.y) * 0.04 }));
      for (let i = 0; i < at.length; i++)
        for (let j = i + 1; j < at.length; j++) {
          const dx = at[i].x - at[j].x, dy = at[i].y - at[j].y, d2 = Math.max(dx * dx + dy * dy, 1);
          const f = (rest * rest) / d2;
          move[i].x += dx * f * 0.12; move[i].y += dy * f * 0.12; move[j].x -= dx * f * 0.12; move[j].y -= dy * f * 0.12;
        }
      for (const e of edges) {
        const i = index.get(e.source1), j = index.get(e.source2);
        if (i === undefined || j === undefined) continue;
        const dx = at[j].x - at[i].x, dy = at[j].y - at[i].y, d = Math.max(Math.hypot(dx, dy), 1), f = ((d - rest) / d) * 0.06;
        move[i].x += dx * f; move[i].y += dy * f; move[j].x -= dx * f; move[j].y -= dy * f;
      }
      at.forEach((p, i) => {
        const d = Math.max(Math.hypot(move[i].x, move[i].y), 0.001), s = Math.min(d, heat) / d;
        p.x = Math.min(W - 80, Math.max(80, p.x + move[i].x * s));
        p.y = Math.min(H - 45, Math.max(35, p.y + move[i].y * s));
      });
    }
    /* the names must not overlap: push circles with their labels apart */
    const half = nodes.map((n) => Math.max(30, String(n.title).length * 4.2 + 8));
    for (let step = 0; step < 300; step++)
      for (let i = 0; i < at.length; i++)
        for (let j = i + 1; j < at.length; j++) {
          const dx = at[j].x - at[i].x, dy = at[j].y - at[i].y, ox = half[i] + half[j] - Math.abs(dx), oy = 80 - Math.abs(dy);
          if (ox <= 0 || oy <= 0) continue;
          const sx = ox < oy ? (Math.sign(dx) || 1) * ox / 4 : 0, sy = ox < oy ? 0 : (Math.sign(dy) || 1) * oy / 4;
          at[i].x -= sx; at[j].x += sx; at[i].y -= sy; at[j].y += sy;
          for (const k of [i, j]) { at[k].x = Math.min(W - half[k], Math.max(half[k], at[k].x)); at[k].y = Math.min(H - 45, Math.max(35, at[k].y)); }
        }
    at.forEach((p, i) => { p.x = Math.min(W - half[i], Math.max(half[i], p.x)); }); // room for the whole name
    return new Map(nodes.map((n, i) => [n.id, at[i]]));
  }

  return function SourceNetwork() {
    const sources = sdk.useDjQuery({ database: 'postgres', query: 'source-stats' });
    const links = sdk.useDjQuery({ database: 'postgres', query: 'source-links' });
    const classes = sdk.useDjQuery({ database: 'postgres', query: 'class-links' });
    const [edge, setEdge] = React.useState(null);
    const navigate = sdk.useDjNavigate();
    const list = (x) => (Array.isArray(x) ? x : x ? [x] : []);
    const nodes = list(sources.data), edges = list(links.data);
    const at = React.useMemo(() => place(nodes, edges), [sources.data, links.data]);
    const error = sources.error || links.error || classes.error;
    if (error) return <ui.ErrorBox error={error} />;
    if (sources.isLoading || links.isLoading) return <ui.Loading />;

    const open = (path) => (e) => { if (e.type === 'click' || e.key === 'Enter') path(); };
    const shown = edge && list(classes.data).filter((l) => l.status !== 'rejected' &&
      ((l.id1.startsWith(edge.source1 + ':') && l.id2.startsWith(edge.source2 + ':')) || (l.id1.startsWith(edge.source2 + ':') && l.id2.startsWith(edge.source1 + ':'))));
    const href = (id) => '/resource/postgres/class/' + encodeURIComponent(id);
    return (
      <ui.Card className="py-4">
        <ui.CardContent className="px-4">
          <svg viewBox={`0 0 ${W} ${H}`} role="group" aria-label="Network of sources" style={{ width: '100%', height: 'auto' }}>
            {edges.map((e) => {
              const a = at.get(e.source1), b = at.get(e.source2), ok = e.approved + e.declared, n = ok + e.suggested, on = edge && edge.source1 === e.source1 && edge.source2 === e.source2;
              if (!a || !b) return null;
              const label = `${e.title1} and ${e.title2}: ${e.declared} declared, ${e.approved} approved, ${e.suggested} suggested`;
              const show = open(() => setEdge(e));
              return (
                <g key={e.source1 + ' ' + e.source2} role="button" tabIndex={0} aria-label={label} onClick={show} onKeyDown={show} style={{ cursor: 'pointer' }}>
                  <title>{label}</title>
                  <line x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke="transparent" strokeWidth={18} />
                  <line x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke={on ? 'var(--chart-2)' : 'var(--primary)'} strokeOpacity={on ? 1 : ok ? 0.75 : 0.35}
                    strokeWidth={1.5 + 2 * Math.sqrt(n)} strokeDasharray={ok ? undefined : '7 6'} />
                </g>
              );
            })}
            {nodes.map((n) => {
              const p = at.get(n.id), r = 9 + 2.2 * Math.sqrt(n.linked), go = open(() => navigate('/resource/postgres/source/' + encodeURIComponent(n.id)));
              return (
                <g key={n.id} role="link" tabIndex={0} aria-label={n.title} onClick={go} onKeyDown={go} style={{ cursor: 'pointer' }}>
                  <title>{`${n.title}: ${n.linked} of ${n.classes} classes linked`}</title>
                  <circle cx={p.x} cy={p.y} r={r} fill="var(--primary)" stroke="var(--card)" strokeWidth={3} />
                  <text x={p.x} y={p.y + r + 16} textAnchor="middle" fontSize={14} fontWeight={600} fill="var(--foreground)" stroke="var(--card)" strokeWidth={4} paintOrder="stroke">{n.title}</text>
                </g>
              );
            })}
          </svg>
          {edge && (
            <div data-testid="links">
              <div className="font-semibold">{edge.title1} and {edge.title2}</div>
              <ul style={{ columns: '18rem', marginTop: 8 }}>
                {shown.map((l) => (
                  <li key={l.link} style={{ breakInside: 'avoid', padding: '2px 0' }}>
                    <ui.AppLink href={href(l.id1)}>{l.name1}</ui.AppLink> = <ui.AppLink href={href(l.id2)}>{l.name2}</ui.AppLink>{l.status === 'suggested' ? ' ?' : ''}
                  </li>
                ))}
              </ul>
            </div>
          )}
        </ui.CardContent>
      </ui.Card>
    );
  };
};
