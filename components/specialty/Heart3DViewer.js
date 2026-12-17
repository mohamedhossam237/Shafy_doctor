import { useEffect, useRef, useState } from 'react';
import { Alert } from '@mui/material';
import { HEART_3D_HTML } from './heart3dHtml';
import { problemDetail } from '@/lib/heart';

/** Interactive 3D heart. `problems` = [{region,type,severity,note}] are painted on the model. */
export default function Heart3DViewer({ problems, selected, onSelect, isArabic = true, height = 380 }) {
  const frame = useRef(null);
  const [ready, setReady] = useState(false);
  const [error, setError] = useState(false);

  useEffect(() => {
    const receive = (e) => {
      if (e.source !== frame.current?.contentWindow) return;
      const m = e.data || {};
      if (m.type === 'ready') setReady(true);
      if (m.type === 'error') setError(true);
      if (m.type === 'select') onSelect?.(m.region || '');
    };
    window.addEventListener('message', receive);
    return () => window.removeEventListener('message', receive);
  }, [onSelect]);

  useEffect(() => {
    if (!ready) return;
    const payload = (problems || []).map((p) => ({ region: p.region, severity: p.severity, label: problemDetail(p, isArabic) }));
    frame.current.contentWindow.postMessage(JSON.stringify({ type: 'state', problems: payload, selected }), '*');
  }, [ready, problems, selected, isArabic]);

  return (
    <>
      {error && <Alert severity="warning">{isArabic ? 'تعذر تشغيل المجسم ثلاثي الأبعاد. تحقق من الاتصال ودعم WebGL.' : 'Could not start the 3D model. Check your connection and WebGL support.'}</Alert>}
      <iframe sandbox="allow-scripts" ref={frame} srcDoc={HEART_3D_HTML} title={isArabic ? 'مجسم القلب ثلاثي الأبعاد' : '3D heart model'}
        style={{ width: '100%', height, background: '#0f0a14', border: 0, borderRadius: 12 }} />
    </>
  );
}
