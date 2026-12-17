'use client';
import SectionCard from '@/components/ui/SectionCard';
import ProblemsEditor from '@/components/specialty/ProblemsEditor';
import { MODEL_BY_SPECIALTY } from '@/components/specialty/problemModels';
import { useProblemStore } from '@/components/specialty/useProblemStore';

/** Patient file: the persistent 3D problem list. Problems stay until the doctor marks them as treated. */
export default function PatientProblemsCard({ spec, patientId, patientName, doctorUid, isArabic = true }) {
  const model = MODEL_BY_SPECIALTY[spec.key];
  const store = useProblemStore({ doctorUid: model ? doctorUid : null, patientId, patientName, system: model?.system });
  if (!model) return null;
  return (
    <SectionCard
      title={isArabic ? 'مشاكل المريض على المجسم' : 'Patient problems on the 3D model'}
      subtitle={isArabic ? 'القائمة محفوظة في ملف المريض وتظهر في كل زيارة حتى يتم تسجيل علاجها' : 'Saved in the patient file and shown at every visit until marked as treated'}
      sx={{ borderColor: spec.color }}
    >
      <ProblemsEditor cfg={model} store={store} isArabic={isArabic} />
    </SectionCard>
  );
}
