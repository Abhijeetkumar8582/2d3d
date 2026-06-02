'use client';

import { useCallback, useRef, useState } from 'react';
import dynamic from 'next/dynamic';

const Viewer3D = dynamic(() => import('@/components/Viewer3D.jsx'), { ssr: false });

const STEPS = [
  { key: 'upload', label: 'Add your plan' },
  { key: 'read', label: 'Reading your plan' },
  { key: 'shape', label: 'Shaping the model' },
  { key: 'ready', label: 'Ready to explore' },
];

export default function Page() {
  const [image, setImage] = useState(null);
  const [drag, setDrag] = useState(false);
  const [busy, setBusy] = useState(false);
  const [stepIdx, setStepIdx] = useState(-1);
  const [result, setResult] = useState(null);
  const [error, setError] = useState(null);
  const [show, setShow] = useState({ walls: true, rooms: true, openings: true });
  const [notes, setNotes] = useState('');
  const [activeFloor, setActiveFloor] = useState(null); // null = all floors
  const fileRef = useRef(null);

  const onFile = useCallback((file) => {
    if (!file) return;
    setError(null);
    const reader = new FileReader();
    reader.onload = () => {
      setImage(reader.result);
      setResult(null);
      setStepIdx(0);
    };
    reader.readAsDataURL(file);
  }, []);

  const convert = useCallback(async () => {
    setBusy(true);
    setError(null);
    setResult(null);
    try {
      setStepIdx(1);
      await new Promise((r) => setTimeout(r, 250));
      const res = await fetch('/api/convert', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ image: image || '', notes }),
      });
      setStepIdx(2);
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Something went wrong. Please try again.');
      setStepIdx(3);
      await new Promise((r) => setTimeout(r, 200));
      setActiveFloor(null);
      setResult(data);
      setStepIdx(4);
    } catch (e) {
      setError(e.message);
      setStepIdx(image ? 0 : -1);
    } finally {
      setBusy(false);
    }
  }, [image, notes]);

  const download = useCallback((content, filename, type) => {
    const blob = new Blob([content], { type });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
  }, []);

  const stats = result?.stats;

  return (
    <div className="app">
      <aside className="sidebar">
        <div className="brand">
          <span className="mark" />
          <h1>Epiplex</h1>
        </div>
        <p className="subtitle">
          Turn a flat plan into a 3D model you can explore. Add any plan and watch it come to life.
        </p>

        <div
          className={'dropzone' + (drag ? ' drag' : '')}
          onClick={() => fileRef.current?.click()}
          onDragOver={(e) => { e.preventDefault(); setDrag(true); }}
          onDragLeave={() => setDrag(false)}
          onDrop={(e) => { e.preventDefault(); setDrag(false); onFile(e.dataTransfer.files?.[0]); }}
        >
          <input ref={fileRef} type="file" accept="image/*" onChange={(e) => onFile(e.target.files?.[0])} />
          {image ? (
            <img src={image} alt="plan" className="preview" />
          ) : (
            <>
              <div className="lead">Drop a plan here, or click to choose one</div>
              <div className="hint">Any image of a plan</div>
            </>
          )}
        </div>

        <div className="field">
          <label className="section-label" htmlFor="notes">
            Instructions for AI <span className="optional">(optional)</span>
          </label>
          <textarea
            id="notes"
            className="notes"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder={'Tell the AI anything about your plan — for example the real scale, what the spaces are, or which parts to focus on or leave out.'}
            rows={3}
          />
        </div>

        <button className="btn primary" onClick={convert} disabled={busy}>
          {busy ? <span className="spinner" /> : null}
          {busy
            ? 'Working…'
            : result
            ? 'Update with these instructions'
            : image
            ? 'Create 3D model'
            : 'Try a sample'}
        </button>

        <div className="steps">
          {STEPS.map((s, i) => {
            const active = busy && stepIdx === i + 1;
            const isDone = result ? i <= 3 : stepIdx > i + 1 || (i === 0 && !!image);
            return (
              <div key={s.key} className={'step' + (active ? ' active' : '') + (isDone ? ' done' : '')}>
                <span className="dot">{active ? <span className="spinner" /> : isDone ? '✓' : i + 1}</span>
                {s.label}
              </div>
            );
          })}
        </div>

        {error && <div className="error">{error}</div>}

        {stats && (
          <>
            <div className="divider" />
            <div className="section-label">
              Your model
              {stats.buildingType && stats.buildingType !== 'unknown' && (
                <span className="type-pill">{stats.buildingType}</span>
              )}
            </div>
            <div className="stats">
              <div className="stat"><div className="v">{stats.rooms}</div><div className="k">Spaces</div></div>
              <div className="stat"><div className="v">{stats.walls}</div><div className="k">Walls</div></div>
              <div className="stat"><div className="v">{stats.doors + stats.windows}</div><div className="k">Openings</div></div>
              <div className="stat"><div className="v">{(stats.widthMm / 1000).toFixed(1)}m</div><div className="k">Width</div></div>
              <div className="stat"><div className="v">{(stats.depthMm / 1000).toFixed(1)}m</div><div className="k">Depth</div></div>
              <div className="stat"><div className="v">{stats.floors}</div><div className="k">{stats.floors === 1 ? 'Floor' : 'Floors'}</div></div>
            </div>
            {result.spec.summary && <p className="summary">{result.spec.summary}</p>}
            <button className="btn" onClick={() => download(result.dxf, 'epiplex-model.dxf', 'application/dxf')}>
              Download model
            </button>
          </>
        )}
      </aside>

      <main className="viewer">
        {result ? (
          <>
            <div className="overlay">
              {['walls', 'rooms', 'openings'].map((k) => (
                <label key={k} className="toggle">
                  <input
                    type="checkbox"
                    checked={show[k]}
                    onChange={(e) => setShow((s) => ({ ...s, [k]: e.target.checked }))}
                  />
                  {k}
                </label>
              ))}
            </div>

            {result.spec.levels.length > 1 && (
              <div className="floors">
                <button
                  className={'floor-btn' + (activeFloor === null ? ' on' : '')}
                  onClick={() => setActiveFloor(null)}
                >
                  All floors
                </button>
                {result.spec.levels.map((lvl, i) => (
                  <button
                    key={i}
                    className={'floor-btn' + (activeFloor === i ? ' on' : '')}
                    onClick={() => setActiveFloor(i)}
                  >
                    {lvl.name}
                  </button>
                ))}
              </div>
            )}

            <Viewer3D spec={result.spec} show={show} activeFloor={activeFloor} />
          </>
        ) : (
          <div className="empty">
            {busy ? 'Bringing your plan to life…' : 'Your 3D model will appear here.\nAdd a plan to begin.'}
          </div>
        )}
      </main>
    </div>
  );
}
