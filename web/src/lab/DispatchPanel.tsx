// The Weekly Field Dispatch: a deterministic note assembled server-side from computed CoinGecko facts,
// with its four-post X thread ready to copy.

import type { FieldDispatchData } from '../../../shared/types.ts';
import type { Resource } from './useExtinctionLab.ts';
import { numberedThread, useCopy } from './share.ts';
import { Attribution } from '../components/Attribution.tsx';

/** The dispatch as it reads inside the Lab's drawer (the drawer carries the title). */
export function DispatchPanel({ dispatch }: { dispatch: Resource<FieldDispatchData> }) {
  const { copied, failed, copy } = useCopy();
  const d = dispatch.data;

  return (
    <section id="dispatch" className="lab-dispatch" aria-labelledby="lab-dispatch-title">
      {d && <p className="lab-kicker">{d.weekLabel}</p>}
      {!d ? (
        dispatch.loading ? (
          <p className="lab-muted" role="status">Writing this week’s dispatch…</p>
        ) : (
          <div className="lab-inline-error" role="alert">
            <p>{dispatch.error ?? 'The dispatch is not ready yet.'}</p>
            <button type="button" className="origins-pill origins-pill-sm" onClick={dispatch.retry}>
              Try again
            </button>
          </div>
        )
      ) : (
        <DispatchBody d={d} copied={copied} failed={failed} copy={copy} />
      )}
      <div className="lab-dispatch-downloads">
        <a className="origins-pill origins-pill-sm" href="/api/survival.csv" download>
          Survival CSV
        </a>
        <a className="origins-pill origins-pill-sm" href="/api/rwa.csv" download>
          RWA CSV
        </a>
        <a className="origins-pill origins-pill-sm" href="/api/world.json" download>
          World JSON
        </a>
      </div>
    </section>
  );
}

function DispatchBody({
  d,
  copied,
  failed,
  copy,
}: {
  d: FieldDispatchData;
  copied: string | null;
  failed: string | null;
  copy: (key: string, text: string) => void;
}) {
  const thread = numberedThread(d.xThread);
  return (
    <>
      <h2 id="lab-dispatch-title" className="lab-dispatch-headline">
        {d.headline}
      </h2>
      <p className="lab-dispatch-summary">{d.summaryParagraph}</p>
      <ul className="lab-dispatch-bullets">
        {d.bullets.map((b) => {
          const [lead, ...rest] = b.split(': ');
          return (
            <li key={b}>
              {rest.length ? (
                <>
                  <strong>{lead}:</strong> {rest.join(': ')}
                </>
              ) : (
                b
              )}
            </li>
          );
        })}
      </ul>

      <div className="lab-thread-head">
        <h3>X thread · {thread.length} posts</h3>
        <button
          type="button"
          className="origins-btn origins-btn-primary lab-btn"
          onClick={() => copy('thread', thread.join('\n\n'))}
        >
          {copied === 'thread' ? 'Copied!' : failed === 'thread' ? 'Copy blocked' : `Copy X thread (${thread.length} posts)`}
        </button>
      </div>
      <ol className="lab-thread">
        {thread.map((post, i) => (
          <li key={i}>
            <p>{post}</p>
            <span className="lab-thread-count">{post.length} / 280</span>
          </li>
        ))}
      </ol>
      <p className="lab-footnote">
        Every sentence is assembled from computed numbers, no model writes it. <Attribution variant="footer" />
      </p>
    </>
  );
}
