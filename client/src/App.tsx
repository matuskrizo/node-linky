import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState, type FormEvent } from 'react';
import { api, ApiError, type Link } from './api';

export function App() {
  const [selected, setSelected] = useState<string | null>(null);

  return (
    <div className="page">
      <header>
        <h1>🔗 Linky</h1>
        <p className="muted">Skracovač odkazov s analytikou · Node.js + Express + SQLite</p>
      </header>

      <CreateLinkForm onCreated={setSelected} />

      <div className="grid">
        <LinksTable selected={selected} onSelect={setSelected} />
        {selected ? <StatsPanel code={selected} onClose={() => setSelected(null)} /> : <EmptyStats />}
      </div>
    </div>
  );
}

function CreateLinkForm({ onCreated }: { onCreated: (code: string) => void }) {
  const queryClient = useQueryClient();
  const [url, setUrl] = useState('');
  const [alias, setAlias] = useState('');

  const create = useMutation({
    mutationFn: api.createLink,
    onSuccess: (link) => {
      queryClient.invalidateQueries({ queryKey: ['links'] });
      setUrl('');
      setAlias('');
      onCreated(link.code);
    },
  });

  const onSubmit = (e: FormEvent) => {
    e.preventDefault();
    create.mutate({ url: url.trim(), ...(alias.trim() && { alias: alias.trim() }) });
  };

  const error = create.error instanceof ApiError ? create.error : null;
  const fieldError = (field: string) => error?.details.find((d) => d.field === field)?.message;

  return (
    <form className="card create" onSubmit={onSubmit}>
      <div className="field grow">
        <label htmlFor="url">Dlhá adresa</label>
        <input
          id="url"
          placeholder="https://nodejs.org/en/learn/getting-started/introduction-to-nodejs"
          value={url}
          onChange={(e) => setUrl(e.target.value)}
          required
        />
        {fieldError('url') && <small className="error">{fieldError('url')}</small>}
      </div>
      <div className="field">
        <label htmlFor="alias">Vlastný alias (nepovinné)</label>
        <input id="alias" placeholder="napr. node-kurz" value={alias} onChange={(e) => setAlias(e.target.value)} />
        {fieldError('alias') && <small className="error">{fieldError('alias')}</small>}
      </div>
      <button disabled={create.isPending}>{create.isPending ? 'Skracujem…' : 'Skrátiť'}</button>
      {error && !error.details.length && <p className="error full">{error.message}</p>}
    </form>
  );
}

function LinksTable({ selected, onSelect }: { selected: string | null; onSelect: (code: string) => void }) {
  // refetchInterval: počty klikov sa obnovujú samé – klikni na krátky odkaz v inom okne a sleduj.
  const { data: links, isLoading, error } = useQuery({
    queryKey: ['links'],
    queryFn: api.listLinks,
    refetchInterval: 5000,
  });

  if (isLoading) return <div className="card">Načítavam…</div>;
  if (error) return <div className="card error">Server neodpovedá: {error.message}. Beží `npm run dev`?</div>;
  if (!links?.length) return <div className="card muted">Zatiaľ žiadne odkazy. Skráť prvý hore ☝️</div>;

  return (
    <div className="card list">
      <h2>Tvoje odkazy</h2>
      <ul>
        {links.map((link) => (
          <LinkRow key={link.code} link={link} active={link.code === selected} onSelect={onSelect} />
        ))}
      </ul>
    </div>
  );
}

function LinkRow({ link, active, onSelect }: { link: Link; active: boolean; onSelect: (code: string) => void }) {
  const [copied, setCopied] = useState(false);

  const copy = async () => {
    await navigator.clipboard.writeText(link.shortUrl);
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  };

  return (
    <li className={active ? 'active' : ''} onClick={() => onSelect(link.code)}>
      <div className="link-main">
        <a href={link.shortUrl} target="_blank" rel="noreferrer" onClick={(e) => e.stopPropagation()}>
          {link.shortUrl.replace(/^https?:\/\//, '')}
        </a>
        <span className="muted truncate">{link.url}</span>
      </div>
      <span className="badge">{link.clicks} klik.</span>
      <button
        className="ghost"
        onClick={(e) => {
          e.stopPropagation();
          copy();
        }}
      >
        {copied ? '✓' : 'Kopírovať'}
      </button>
    </li>
  );
}

function StatsPanel({ code, onClose }: { code: string; onClose: () => void }) {
  const queryClient = useQueryClient();
  const { data, error } = useQuery({
    queryKey: ['links', code],
    queryFn: () => api.getLink(code),
    refetchInterval: 5000,
  });

  const remove = useMutation({
    mutationFn: () => api.deleteLink(code),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['links'] });
      onClose();
    },
  });

  if (error) return <div className="card error">{error.message}</div>;
  if (!data) return <div className="card">Načítavam štatistiky…</div>;

  const { stats } = data;
  const max = Math.max(1, ...stats.daily.map((d) => d.clicks));

  return (
    <div className="card stats">
      <div className="stats-head">
        <h2>/{data.code}</h2>
        <button className="ghost danger" onClick={() => confirm('Naozaj zmazať?') && remove.mutate()}>
          Zmazať
        </button>
      </div>
      <p className="muted truncate">→ {data.url}</p>

      <div className="kpi">
        <strong>{stats.total}</strong>
        <span>kliknutí celkovo</span>
      </div>

      <h3>Posledných 7 dní</h3>
      <div className="bars">
        {stats.daily.map((d) => (
          <div key={d.day} className="bar-col" title={`${d.day}: ${d.clicks}`}>
            <span className="bar-value">{d.clicks || ''}</span>
            <div className="bar" style={{ height: `${(d.clicks / max) * 100}%` }} />
            <span className="bar-label">
              {new Date(d.day).toLocaleDateString('sk-SK', { weekday: 'short' })}
            </span>
          </div>
        ))}
      </div>

      <div className="two-col">
        <Breakdown title="Odkiaľ prišli" rows={stats.referrers.map((r) => [r.referrer, r.clicks])} />
        <Breakdown title="Prehliadače" rows={stats.browsers.map((b) => [b.browser, b.clicks])} />
      </div>
    </div>
  );
}

function Breakdown({ title, rows }: { title: string; rows: [string, number][] }) {
  return (
    <div>
      <h3>{title}</h3>
      {rows.length ? (
        <ul className="breakdown">
          {rows.map(([label, n]) => (
            <li key={label}>
              <span className="truncate">{label}</span>
              <strong>{n}</strong>
            </li>
          ))}
        </ul>
      ) : (
        <p className="muted">Zatiaľ nič</p>
      )}
    </div>
  );
}

function EmptyStats() {
  return (
    <div className="card muted center">
      Vyber odkaz zo zoznamu a uvidíš jeho štatistiky.
      <br />
      Tip: otvor krátky odkaz v novom okne – počítadlo sa samo obnoví.
    </div>
  );
}
