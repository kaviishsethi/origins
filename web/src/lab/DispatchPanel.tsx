// The Weekly Field Dispatch: a deterministic note assembled server-side from computed CoinGecko facts,
// with its four-post X thread ready to copy.

import { forwardRef } from 'react';
import type { FieldDispatchData } from '../../../shared/types.ts';
import type { Resource } from './useExtinctionLab.ts';
import { numberedThread, useCopy } from './share.ts';
import { Attribution } from '../components/Attribution.tsx';

export const DispatchPanel = forwardRef<HTMLElement, { dispatch: Resource<FieldDispatchData> }>(function DispatchPanel(
  { dispatch },
  ref,
) {
  const { copied, failed, copy } = useCopy();
  const d = dispatch.data;

  return (
    <section ref={ref} id="dispatch" className="lab-card lab-dispatch" aria-labelledby="lab-dispatch-title" tabIndex={-1}>
      <p className="lab-kicker">Weekly Field Dispatch{d ? ` · ${d.weekLabel}` : ''}</p>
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
    </section>
  );
});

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
