import { useEffect, useRef, useState } from 'react';
import { Alert } from '@mui/material';
import { allTeeth, FINDINGS } from '@/lib/dental';
import { DENTAL_3D_HTML } from './dental3dHtml';

export default function Dental3DViewer({ states, selected, focus, onSelect }) {
  const frame = useRef(null);
  const [ready, setReady] = useState(false);
  const [error, setError] = useState(false);
  useEffect(() => {
    function receive(e) {
      if (e.source !== frame.current?.contentWindow) return;
      const m = e.data || {};
      if (m.type === 'ready') setReady(true);
      if (m.type === 'error') setError(true);
      if (m.type === 'select' && (!m.tooth || allTeeth.includes(m.tooth))) onSelect(m.tooth || '', m.surface);
    }
    window.addEventListener('message', receive);
    return () => window.removeEventListener('message', receive);
  }, [onSelect]);
  useEffect(() => {
    if (!ready) return;
    const teeth = Object.fromEntries(Object.entries(states).map(([key,r]) => [key, { finding: r.finding, color: FINDINGS[r.finding]?.color }]));
    frame.current.contentWindow.postMessage(JSON.stringify({ type: 'state', teeth, selected }), '*');
  }, [ready, states, selected]);
  useEffect(() => {
    if (ready && focus) frame.current.contentWindow.postMessage(JSON.stringify({ type: 'focus', tooth: focus }), '*');
  }, [ready, focus]);
  return <>{error && <Alert severity="warning">تعذر تشغيل العرض ثلاثي الأبعاد. تحقق من الاتصال ودعم WebGL.</Alert>}<iframe sandbox="allow-scripts" ref={frame} srcDoc={DENTAL_3D_HTML} title="مجسم الأسنان ثلاثي الأبعاد" style={{ width: '100%', height: 420, background: '#0f172a', border: 0, borderRadius: 12 }}/></>;
}
