// /pages/ask-shafy.js
'use client';
import * as React from 'react';
import { useRouter } from 'next/router';
import AppLayout from '@/components/AppLayout';
import AskShafyChat from '@/components/AskShafy/AskShafyChat';

export default function AskShafyPage() {
  const router = useRouter();
  const lang = router.query?.lang;
  const isArabic = lang ? String(lang).toLowerCase().startsWith('ar') : true;
  const initialQuestion = typeof router.query?.q === 'string' ? router.query.q : '';

  return (
    <AppLayout
      title={isArabic ? 'شافي AI' : 'Shafy AI'}
      subtitle={isArabic ? 'بيجهّز شغل العيادة، وإنت بتراجع وتأكّد' : 'Prepares your clinic work; you review and confirm'}
    >
      <AskShafyChat lang={isArabic ? 'ar' : 'en'} initialQuestion={initialQuestion} />
    </AppLayout>
  );
}
