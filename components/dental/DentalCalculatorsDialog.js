import { useState } from 'react';
import { Button, Dialog, DialogActions, DialogContent, DialogTitle, MenuItem, Stack, TextField, Typography } from '@mui/material';

export default function DentalCalculatorsDialog({ open, onClose, onInsertToReport, isArabic, weight }) {
  const t = (ar,en) => isArabic ? ar : en;
  const [tab,setTab] = useState('dmft');
  const [values,setValues] = useState({});
  const v = { weight, ...values };
  const field = (key,label,choices) => <TextField key={key} label={label} value={v[key] ?? ''} select={!!choices}
    type={choices ? undefined : 'number'} inputProps={{min:0,step:'any'}} onChange={e => setValues({...values,[key]:e.target.value})}>
    {choices?.map(x=><MenuItem key={x} value={x}>{x}</MenuItem>)}
  </TextField>;
  const valid = (keys, integers=false) => keys.every(k=>v[k] != null && String(v[k]).trim() !== '' && Number.isFinite(+v[k]) && +v[k]>=0 && (!integers || Number.isInteger(+v[k])));
  let result = '';
  const labels = {dmft:'DMFT', plaque:"O’Leary plaque index", perio:t('تصنيف دواعم السن','Periodontitis classification'), la:t('حساب جرعة المخدر','Anesthetic dose calculation')};
  if (tab==='dmft' && valid(['d','m','f'],true)) {
    const total = +v.d + +v.m + +v.f;
    if (total <= 32) result = 'DMFT '+total+' (D '+v.d+', M '+v.m+', F '+v.f+')';
  }
  if (tab==='plaque' && valid(['teeth','surfaces'],true) && +v.teeth>0 && +v.teeth<=32 && +v.surfaces<=4*v.teeth) {
    result = labels.plaque+' '+(100*v.surfaces/(4*v.teeth)).toFixed(1)+'%';
  }
  if (tab==='perio' && v.stage && v.grade) result = 'Periodontitis · Stage '+v.stage+' / Grade '+v.grade;
  if (tab==='la' && valid(['weight','mgkg','limit','concentration','volume','count']) &&
      ['weight','mgkg','limit','concentration','volume'].every(k=>+v[k]>0)) {
    const limit = Math.min(v.weight*v.mgkg, +v.limit);
    const dose = v.count*v.volume*v.concentration;
    if (Number.isFinite(dose) && Number.isFinite(limit)) result = t('الجرعة المسجلة','Recorded dose')+' '+dose.toFixed(2)+' mg / '+t('الحد المدخل','Entered limit')+' '+limit.toFixed(2)+' mg'+(dose>limit?' · '+t('تجاوز الحد','Limit exceeded'):'');
  }
  return <Dialog open={open} onClose={onClose} fullWidth maxWidth="sm" dir={isArabic?'rtl':'ltr'}>
    <DialogTitle>{t('حاسبات الأسنان','Dental calculators')}</DialogTitle>
    <DialogContent><Stack spacing={2} sx={{pt:1}}>
      <TextField select label={t('الحاسبة','Calculator')} value={tab} onChange={e=>setTab(e.target.value)}>{Object.entries(labels).map(([k,l])=><MenuItem key={k} value={k}>{l}</MenuItem>)}</TextField>
      {tab==='dmft' && <>{field('d',t('أسنان دائمة مصابة بالتسوس','Decayed permanent teeth'))}{field('m',t('أسنان مفقودة بسبب التسوس','Missing due to caries'))}{field('f',t('أسنان محشوة خالية من التسوس','Filled without current decay'))}</>}
      {tab==='plaque' && <>{field('teeth',t('أسنان مفحوصة (٤ أسطح لكل سن)','Teeth examined (four surfaces each)'))}{field('surfaces',t('أسطح بها بلاك','Plaque-positive surfaces'))}</>}
      {tab==='perio' && <><Button href="https://sites.perio.org/wp-content/uploads/2019/08/Staging-and-Grading-Periodontitis.pdf" target="_blank" rel="noopener noreferrer">{t('معايير التصنيف AAP','AAP staging and grading criteria')}</Button>{field('stage',t('المرحلة حسب تقييم الطبيب','Clinician-assessed stage'),['I','II','III','IV'])}{field('grade',t('الدرجة حسب تقييم الطبيب','Clinician-assessed grade'),['A','B','C'])}</>}
      {tab==='la' && <><Typography>{t('أدخل حدود الجرعة الخاصة بالمريض والتركيز وحجم الخرطوشة من نشرة المنتج المستخدم.','Enter the patient-specific limits, concentration and cartridge volume for the product used.')}</Typography>
        {field('weight',t('الوزن (كجم)','Weight (kg)'))}{field('mgkg',t('حد الجرعة (مجم/كجم)','Dose limit (mg/kg)'))}{field('limit',t('الحد المطلق (مجم)','Absolute limit (mg)'))}{field('concentration',t('التركيز (مجم/مل)','Concentration (mg/mL)'))}{field('volume',t('حجم الخرطوشة (مل)','Cartridge volume (mL)'))}{field('count',t('الخراطيش المستخدمة','Cartridges administered'))}</>}
      {result && <Typography role="status">{result}</Typography>}
    </Stack></DialogContent><DialogActions><Button onClick={onClose}>{t('إغلاق','Close')}</Button>
      <Button disabled={!result} onClick={()=>{onInsertToReport({id:tab,name:labels[tab],scoreText:result,levelAr:'',reportLine:result});onClose();}}>{t('إدراج بالتقرير','Insert into report')}</Button>
    </DialogActions>
  </Dialog>;
}
