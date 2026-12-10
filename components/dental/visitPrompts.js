const prompts = {
  exam: ['الفحص خارج الفم وداخله، المفصل، الأسنان واللثة', 'Extraoral and intraoral exam, TMJ, teeth and gingiva'],
  filling: ['رقم السن والأسطح، اختبارات الحيوية، المادة واللون', 'Tooth and surfaces, vitality testing, material and shade'],
  extraction: ['رقم السن، الأشعة، الموافقة، التخدير وإيقاف النزيف', 'Tooth, imaging, consent, anesthesia and hemostasis'],
  rct: ['رقم السن، اختبارات اللب، القنوات وطول العمل', 'Tooth, pulpal tests, canals and working lengths'],
  hygiene: ['البلاك والجير، النزف، أعماق الجيوب', 'Plaque, calculus, bleeding and probing depths'],
  crown: ['رقم السن، التحضير، الطبعة أو المسح، اللون والمؤقت', 'Tooth, preparation, impression or scan, shade and provisional'],
};

export function dentalNotePrompt(template, field, isArabic) {
  const pair = {
    complaint: ['سبب الحضور والأعراض حسب وصف المريض', 'Reason for visit and symptoms in the patient’s words'],
    findings: prompts[template],
    diagnosis: ['التشخيص بناء على الفحص', 'Diagnosis based on your examination'],
    plan: ['الإجراء الفعلي، التعليمات والمتابعة المتفق عليها', 'Procedure performed, instructions and agreed follow-up'],
  }[field];
  return pair?.[isArabic ? 0 : 1];
}
