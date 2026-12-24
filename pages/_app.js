// /pages/_app.js
import * as React from 'react';
import Head from 'next/head';
import Router from 'next/router';
import dynamic from 'next/dynamic';
import PropTypes from 'prop-types';
import { AppCacheProvider } from '@mui/material-nextjs/v14-pagesRouter';
import { ThemeProvider, CssBaseline } from '@mui/material';
import localFont from 'next/font/local';
import theme from '@/theme';
import AuthProvider from '@/providers/AuthProvider';
import '@/styles/globals.css';

// The font files live in styles/fonts, so a build never depends on what Google Fonts answers.
// One file per script: the browser picks by unicode-range. Only the last file of each family
// carries the fallback fonts, otherwise they would be used before the next script's file.
const cairoArabic = localFont({
  src: '../styles/fonts/cairo-arabic.woff2',
  weight: '400 900',
  display: 'swap',
  preload: true,
  adjustFontFallback: false,
  declarations: [{ prop: 'unicode-range', value: 'u+06??,u+0750-077f,u+0870-0891,u+0897-08e1,u+08e3-08ff,u+200c-200e,u+2010-2011,u+204f,u+2e41,u+fb50-fdff,u+fe70-fe74,u+fe76-fefc,u+102e0-102fb,u+10e60-10e7e,u+10ec2-10ec7,u+10ec9-10eee,u+10ef?,u+1ee00-1ee03,u+1ee05-1ee1f,u+1ee21-1ee22,u+1ee24,u+1ee27,u+1ee29-1ee32,u+1ee34-1ee37,u+1ee39,u+1ee3b,u+1ee42,u+1ee47,u+1ee49,u+1ee4b,u+1ee4d-1ee4f,u+1ee51-1ee52,u+1ee54,u+1ee57,u+1ee59,u+1ee5b,u+1ee5d,u+1ee5f,u+1ee61-1ee62,u+1ee64,u+1ee67-1ee6a,u+1ee6c-1ee72,u+1ee74-1ee77,u+1ee79-1ee7c,u+1ee7e,u+1ee80-1ee89,u+1ee8b-1ee9b,u+1eea1-1eea3,u+1eea5-1eea9,u+1eeab-1eebb,u+1eef0-1eef1' }],
});
const cairoLatinExt = localFont({
  src: '../styles/fonts/cairo-latin-ext.woff2',
  weight: '400 900',
  display: 'swap',
  preload: false,
  adjustFontFallback: false,
  declarations: [{ prop: 'unicode-range', value: 'u+0100-02ba,u+02bd-02c5,u+02c7-02cc,u+02ce-02d7,u+02dd-02ff,u+0304,u+0308,u+0329,u+1d00-1dbf,u+1e00-1e9f,u+1ef2-1eff,u+2020,u+20a0-20ab,u+20ad-20c4,u+2113,u+2c60-2c7f,u+a720-a7ff' }],
});
const cairoLatin = localFont({
  src: '../styles/fonts/cairo-latin.woff2',
  weight: '400 900',
  display: 'swap',
  preload: true,
  adjustFontFallback: 'Arial',
  fallback: ['system-ui', 'sans-serif'],
  declarations: [{ prop: 'unicode-range', value: 'u+00??,u+0131,u+0152-0153,u+02bb-02bc,u+02c6,u+02da,u+02dc,u+0304,u+0308,u+0329,u+2000-206f,u+20ac,u+2122,u+2191,u+2193,u+2212,u+2215,u+feff,u+fffd' }],
});
const jakartaLatinExt = localFont({
  src: '../styles/fonts/jakarta-latin-ext.woff2',
  weight: '400 800',
  display: 'swap',
  preload: false,
  adjustFontFallback: false,
  declarations: [{ prop: 'unicode-range', value: 'u+0100-02ba,u+02bd-02c5,u+02c7-02cc,u+02ce-02d7,u+02dd-02ff,u+0304,u+0308,u+0329,u+1d00-1dbf,u+1e00-1e9f,u+1ef2-1eff,u+2020,u+20a0-20ab,u+20ad-20c4,u+2113,u+2c60-2c7f,u+a720-a7ff' }],
});
const jakartaLatin = localFont({
  src: '../styles/fonts/jakarta-latin.woff2',
  weight: '400 800',
  display: 'swap',
  preload: true,
  adjustFontFallback: 'Arial',
  fallback: ['system-ui', 'sans-serif'],
  declarations: [{ prop: 'unicode-range', value: 'u+00??,u+0131,u+0152-0153,u+02bb-02bc,u+02c6,u+02da,u+02dc,u+0304,u+0308,u+0329,u+2000-206f,u+20ac,u+2122,u+2191,u+2193,u+2212,u+2215,u+feff,u+fffd' }],
});
const stack = (...fonts) => fonts.map((font) => font.style.fontFamily).join(', ');
const cairoStack = stack(cairoArabic, cairoLatinExt, cairoLatin);
const jakartaStack = stack(jakartaLatinExt, jakartaLatin);

// Desktop-only badge: not needed for first paint, and it pulls in extra MUI
// components + offline helpers. Load it after hydration.
const DesktopSyncStatus = dynamic(() => import('@/components/DesktopSyncStatus'), {
  ssr: false,
});

function RouteProgressBar() {
  const [progress, setProgress] = React.useState(0);
  const [visible, setVisible] = React.useState(false);

  React.useEffect(() => {
    let timer = null;
    const handleStart = () => {
      clearTimeout(timer);
      setVisible(true);
      setProgress(35);
      timer = setTimeout(() => setProgress(75), 140);
    };
    const handleDone = () => {
      clearTimeout(timer);
      setProgress(100);
      timer = setTimeout(() => {
        setVisible(false);
        setProgress(0);
      }, 220);
    };

    Router.events.on('routeChangeStart', handleStart);
    Router.events.on('routeChangeComplete', handleDone);
    Router.events.on('routeChangeError', handleDone);

    return () => {
      clearTimeout(timer);
      Router.events.off('routeChangeStart', handleStart);
      Router.events.off('routeChangeComplete', handleDone);
      Router.events.off('routeChangeError', handleDone);
    };
  }, []);

  if (!visible) return null;

  return (
    <div
      style={{
        position: 'fixed',
        top: 0,
        left: 0,
        right: 0,
        height: '3px',
        zIndex: 9999,
        pointerEvents: 'none',
        background: 'transparent',
      }}
    >
      <div
        style={{
          height: '100%',
          width: `${progress}%`,
          background: 'linear-gradient(90deg, #38bdf8 0%, #2563eb 50%, #4f46e5 100%)',
          boxShadow: '0 0 12px rgba(37, 99, 235, 0.75)',
          transition: 'width 0.22s cubic-bezier(0.22, 1, 0.36, 1)',
        }}
      />
    </div>
  );
}

export default function MyApp(props) {
  const { Component, pageProps } = props;

  return (
    <AppCacheProvider>
      <Head>
        <meta name="viewport" content="initial-scale=1, width=device-width" />
        <title>Shafy Doctor | بوابة الطبيب الذكية</title>

        {/* Favicon / tab icon */}
        <link rel="icon" href="/logo.ico" />
        <link rel="shortcut icon" href="/logo.ico" />

        {/* Better OS integration */}
        <link rel="apple-touch-icon" href="/logo.ico" />
        <meta name="theme-color" content="#1d4ed8" />
        <meta name="application-name" content="Shafy Doctor" />
        <meta name="msapplication-TileImage" content="/logo.ico" />
        <meta name="msapplication-TileColor" content="#1d4ed8" />

        <style
          dangerouslySetInnerHTML={{
            __html: `:root{--font-cairo:${cairoStack};--font-jakarta:${jakartaStack};}`,
          }}
        />
      </Head>

      <ThemeProvider theme={theme}>
        <CssBaseline />
        <RouteProgressBar />
        <AuthProvider>
          <Component {...pageProps} />
          <DesktopSyncStatus />
        </AuthProvider>
      </ThemeProvider>
    </AppCacheProvider>
  );
}

MyApp.propTypes = {
  Component: PropTypes.elementType.isRequired,
  pageProps: PropTypes.object.isRequired,
};
