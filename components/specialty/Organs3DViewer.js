import { useEffect, useRef, useState } from 'react';
import { Alert } from '@mui/material';
import { ORGANS_3D_HTML } from './organs3dHtml';
import { organDetail } from '@/lib/organs';

/** Interactive 3D body. `problems` = [{organ,type,severity,note}] are painted on the organs. */
export default function Organs3DViewer({ problems, selected, onSelect, isArabic = true, height = 420 }) {
  const frame = useRef(null);
  const [ready, setReady] = useState(false);
  const [error, setError] = useState(false);

  useEffect(() => {
    const receive = (e) => {
      if (e.source !== frame.current?.contentWindow) return;
      const m = e.data || {};
      if (m.type === 'ready') setReady(true);
      if (m.type === 'error') setError(true);
      if (m.type === 'select') onSelect?.(m.organ || '');
    };
    window.addEventListener('message', receive);
    return () => window.removeEventListener('message', receive);
  }, [onSelect]);

  useEffect(() => {
    if (!ready) return;
    const payload = (problems || []).map((p) => ({ organ: p.organ, severity: p.severity, label: organDetail(p, isArabic) }));
    frame.current.contentWindow.postMessage(JSON.stringify({ type: 'state', problems: payload, selected }), '*');
  }, [ready, problems, selected, isArabic]);

  return (
    <>
      {error && <Alert severity="warning">{isArabic ? 'تعذر تشغيل المجسم ثلاثي الأبعاد. تحقق من الاتصال ودعم WebGL.' : 'Could not start the 3D model. Check your connection and WebGL support.'}</Alert>}
      <iframe sandbox="allow-scripts" ref={frame} srcDoc={ORGANS_3D_HTML} title={isArabic ? 'مجسم الجسم ثلاثي الأبعاد' : '3D body model'}
        style={{ width: '100%', height, background: '#0b0a1c', border: 0, borderRadius: 12 }} />
    </>
  );
}
