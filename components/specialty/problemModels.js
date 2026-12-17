import dynamic from 'next/dynamic';
import { HEART_REGIONS, PROBLEM_TYPES, SEVERITY, TYPES_BY_GROUP, problemLabel, suggestHeartProblems } from '@/lib/heart';
import { ORGANS, ORGAN_PROBLEMS, ORGAN_SEVERITY, PROBLEMS_BY_ORGAN, organLabel, suggestOrganProblems } from '@/lib/organs';

const Heart3DViewer = dynamic(() => import('@/components/specialty/Heart3DViewer'), { ssr: false });
const Organs3DViewer = dynamic(() => import('@/components/specialty/Organs3DViewer'), { ssr: false });

const NOTE = (ar, en) => (isArabic) => (isArabic ? ar : en);

// The two 3D models share one editor; only this description differs.
export const HEART_MODEL = {
  system: 'heart', key: 'region', Viewer: Heart3DViewer,
  regions: HEART_REGIONS, types: PROBLEM_TYPES, severities: SEVERITY,
  defaultRegion: 'lv', defaultType: 'dysfunction',
  typesOf: (region) => TYPES_BY_GROUP[HEART_REGIONS[region]?.group || 'chamber'],
  label: problemLabel, suggest: suggestHeartProblems,
  disclaimer: NOTE('نموذج تشريحي توضيحي لشخص بالغ (BodyParts3D, CC BY 4.0) — للتوضيح والتوثيق فقط، وليس للتشخيص أو القياس. الحاجز بين البطينين شكل تقريبي.',
    'Illustrative adult anatomical model (BodyParts3D, CC BY 4.0) — for explanation and documentation only, not for diagnosis or measurement. The septum is approximate.'),
};

export const BODY_MODEL = {
  system: 'organ', key: 'organ', Viewer: Organs3DViewer,
  regions: ORGANS, types: ORGAN_PROBLEMS, severities: ORGAN_SEVERITY,
  defaultRegion: 'liver', defaultType: 'enlargement',
  typesOf: (organ) => PROBLEMS_BY_ORGAN[organ] || [],
  label: organLabel, suggest: suggestOrganProblems,
  disclaimer: NOTE('نموذج تشريحي توضيحي لشخص بالغ (BodyParts3D, CC BY 4.0) — للتوضيح والتوثيق فقط، وليس للتشخيص أو القياس. الطحال والغدة الدرقية أشكال تقريبية.',
    'Illustrative adult anatomical model (BodyParts3D, CC BY 4.0) — for explanation and documentation only, not for diagnosis or measurement. Spleen and thyroid are approximate shapes.'),
};

export const MODEL_BY_SPECIALTY = { cardiology: HEART_MODEL, internal: BODY_MODEL };
