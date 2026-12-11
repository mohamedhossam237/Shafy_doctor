import React, { useEffect, useMemo, useState } from 'react';
import { FlatList, Pressable, RefreshControl, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { ActivityIndicator, Button, Chip, Menu, Surface, Text, TextInput } from 'react-native-paper';
import * as firestore from 'firebase/firestore';
import { db } from '../lib/firebase';
import { useAuth } from '../providers/AuthProvider';
import {
  buildFinanceReport, clinicOptions, financeAgingRows, financeCopy, financeCustomRange,
  financeDay, financeMoney, financeOperations,
  FINANCE_ENTRY_TYPES, FINANCE_PERIODS, FINANCE_SECTIONS, loadFinanceData,
} from '../lib/financeReport';

const collectionColor = '#0f9c87';
const expenseColor = '#e18361';

function Breakdown({ title, rows, color, money, textStyle, note }) {
  if (!rows.length) return null;
  const maximum = rows.reduce((max, [, amount]) => Math.max(max, amount), 1);
  return (
    <Surface elevation={0} style={styles.panel}>
      <Text variant="titleMedium" style={[styles.bold, textStyle]}>{title}</Text>
      {note && <Text variant="bodySmall" style={[styles.muted, textStyle]}>{note}</Text>}
      {rows.map(([label, amount]) => (
        <View key={label} style={styles.breakdownItem}>
          <Text style={[styles.breakdownLabel, textStyle]}>{label}</Text>
          <Text style={styles.bold}>{money(amount)}</Text>
          <View style={styles.track}>
            <View style={[styles.fill, { width: (amount / maximum * 100) + '%', backgroundColor: color }]} />
          </View>
        </View>
      ))}
    </Surface>
  );
}

function Summary({ title, rows, textStyle }) {
  if (!rows.length) return null;
  return (
    <Surface elevation={0} style={styles.panel}>
      <Text variant="titleMedium" style={[styles.bold, textStyle]}>{title}</Text>
      {rows.map(({ id, name, fields }) => (
        <View key={id} style={styles.summaryGroup}>
          {name && <Text style={[styles.bold, textStyle]}>{name}</Text>}
          {fields.map(([label, value]) => (
            <View key={label} style={styles.summaryLine}>
              <Text variant="bodySmall" style={[styles.summaryLabel, styles.muted, textStyle]}>{label}</Text>
              <Text variant="bodySmall" style={styles.bold}>{value}</Text>
            </View>
          ))}
        </View>
      ))}
    </Surface>
  );
}

function Trend({ report, expensesAvailable, copy, money, arabic, textStyle }) {
  const [selected, setSelected] = useState(report.trend.length - 1);
  const maximum = Math.max(1, ...report.trend.map((row) => Math.max(row.collected, row.spent)));
  const bucket = report.trend[selected] ?? report.trend.at(-1);
  const bucketLabel = (item) => financeDay(item.date, arabic)
    + (item.endDate !== item.date ? ' – ' + financeDay(item.endDate, arabic) : '');
  return (
    <Surface elevation={0} style={styles.panel}>
      <Text variant="titleMedium" style={[styles.bold, textStyle]}>{copy.trend}</Text>
      <Text variant="bodySmall" style={[styles.muted, textStyle]}>{copy.coverage}</Text>
      {report.hasRecords && <>
        <View style={styles.chart}>
          {report.trend.map((item, index) => (
            <Pressable accessibilityRole="button" accessibilityState={{ selected: bucket === item }}
              accessibilityLabel={[bucketLabel(item), copy.collected, money(item.collected),
                ...(expensesAvailable ? [copy.spent, money(item.spent)] : [])].join(' · ')}
              key={item.date} onPress={() => setSelected(index)} style={[styles.bucket, bucket === item && styles.activeBucket]}>
              <View style={[styles.bar, { height: (item.collected / maximum * 100) + '%', backgroundColor: collectionColor }]} />
              {expensesAvailable && <View style={[styles.bar, { height: (item.spent / maximum * 100) + '%', backgroundColor: expenseColor }]} />}
              {item.collected === 0 && item.spent === 0 && <View style={styles.zeroBar} />}
            </Pressable>
          ))}
        </View>
        <Text style={[styles.bold, textStyle]}>{bucketLabel(bucket)}</Text>
        <Text style={[styles.muted, textStyle]}>{copy.collected} · {money(bucket.collected)}</Text>
        {expensesAvailable && <Text style={[styles.muted, textStyle]}>{copy.spent} · {money(bucket.spent)}</Text>}
      </>}
    </Surface>
  );
}

export default function FinanceScreen({ navigation }) {
  const { user } = useAuth();
  const uid = user?.uid;
  const arabic = Intl.DateTimeFormat().resolvedOptions().locale.toLowerCase().startsWith('ar');
  const copy = financeCopy(arabic);
  const language = arabic ? 0 : 1;
  const textStyle = arabic ? styles.rtl : null;
  const money = (amount) => financeMoney(amount, arabic);
  const [period, setPeriod] = useState({ days: 30 });
  const [customOpen, setCustomOpen] = useState(false);
  const [from, setFrom] = useState('');
  const [through, setThrough] = useState('');
  const [invalidDates, setInvalidDates] = useState(false);
  const [section, setSection] = useState('overview');
  const [clinic, setClinic] = useState(null);
  const [menu, setMenu] = useState(false);
  const [kind, setKind] = useState('all');
  const [reload, setReload] = useState(0);
  const [windowDays, setWindowDays] = useState(730);
  const [state, setState] = useState(null);

  useEffect(() => {
    if (!uid) return;
    let active = true;
    loadFinanceData(db, uid, firestore, {
      serverFirst: reload > 0,
      lookbackDays: windowDays,
    }).then(
      (result) => { if (active) setState({ uid, reload, windowDays, ...result }); },
      () => { if (active) setState({ uid, reload, windowDays, error: true }); },
    );
    return () => { active = false; };
  }, [uid, reload, windowDays]);

  const current = state?.uid === uid && state?.windowDays === windowDays ? state : null;
  const refreshing = current != null && current.reload !== reload;
  const refresh = () => setReload((version) => version + 1);
  const clinics = useMemo(() => current?.data ? clinicOptions(current.data, arabic) : [], [current, arabic]);
  const clinicLabels = useMemo(() => new Map(clinics.map(({ id, label }) => [id, label])), [clinics]);
  const selectedClinic = clinicLabels.has(clinic) ? clinic : null;
  const report = useMemo(() => current?.data ? buildFinanceReport(current.data, {
    ...period, clinic: selectedClinic, arabic,
  }) : null, [current, period, selectedClinic, arabic]);
  const expensesAvailable = current?.expensesAvailable;
  const hasDental = Boolean(report?.dental.length);
  const visibleSection = section === 'dental' && !hasDental ? 'overview' : section;
  const activeKind = (!expensesAvailable && kind === 'expense') || (!hasDental && kind === 'dental') ? 'all' : kind;
  const entries = useMemo(() => report?.entries.filter((item) => activeKind === 'all' || item.kind === activeKind) ?? [], [report, activeKind]);
  const openCustom = () => {
    if (customOpen) return;
    setFrom(report.startDate);
    setThrough(report.endDate);
    setCustomOpen(true);
    setInvalidDates(false);
  };
  const applyDates = () => {
    const range = financeCustomRange(from, through);
    setInvalidDates(!range);
    if (!range) return;
    const earliest = new Date(`${range.through}T00:00:00Z`).getTime() - range.days * 2 * 86400000;
    const neededDays = Math.ceil((Date.now() - earliest) / 86400000) + 2;
    setWindowDays(neededDays > 730 ? 0 : 730);
    setPeriod(range);
  };
  const header = (
    <View style={styles.sections}>
      <View style={styles.hero}>
        <Text accessibilityRole="header" variant="headlineSmall" style={[styles.heroTitle, textStyle]}>{copy.title}</Text>
        <Text variant="bodyMedium" style={[styles.heroSubtitle, textStyle]}>{copy.subtitle}</Text>
      </View>
      {!current && <ActivityIndicator accessibilityLabel={copy.title} style={styles.loader} />}
      {current?.error && (
        <Surface elevation={0} style={styles.panel}>
          <Text style={textStyle}>{copy.loadError}</Text>
          <Button onPress={refresh} disabled={refreshing}>{copy.retry}</Button>
        </Surface>
      )}
      {report && <>
        <Surface elevation={0} style={styles.panel}>
          <View style={styles.chips}>
            {FINANCE_PERIODS.map(([value, ar, en]) => (
              <Chip key={value} selected={!customOpen && period.days === value}
                onPress={() => { setPeriod({ days: value }); setCustomOpen(false); setWindowDays(730); }}>{arabic ? ar : en}</Chip>
            ))}
            <Chip selected={customOpen} onPress={openCustom}>{copy.custom}</Chip>
          </View>
          <Text style={[styles.muted, textStyle]}>
            {report.startDate === report.endDate ? financeDay(report.endDate, arabic, true)
              : financeDay(report.startDate, arabic, true) + ' – ' + financeDay(report.endDate, arabic, true)}
          </Text>
          {customOpen && <>
            <TextInput mode="outlined" dense label={copy.from} value={from} onChangeText={setFrom}
              autoCorrect={false} autoCapitalize="none" maxLength={10} error={invalidDates} />
            <TextInput mode="outlined" dense label={copy.through} value={through} onChangeText={setThrough}
              autoCorrect={false} autoCapitalize="none" maxLength={10} error={invalidDates} />
            <Button mode="outlined" onPress={applyDates}>{copy.apply}</Button>
            {invalidDates && <Text accessibilityRole="alert" style={[styles.notice, textStyle]}>{copy.invalidDates}</Text>}
          </>}
          {clinics.length > 0 && (
            <Menu visible={menu} onDismiss={() => setMenu(false)} anchor={
              <Button accessibilityLabel={copy.clinic + ' · ' + (clinicLabels.get(selectedClinic) ?? copy.allClinics)}
                mode="outlined" icon="chevron-down" onPress={() => setMenu(true)}>
                {clinicLabels.get(selectedClinic) ?? copy.allClinics}
              </Button>
            }>
              <ScrollView style={styles.menu}>
                <Menu.Item onPress={() => { setClinic(null); setMenu(false); }} title={copy.allClinics} />
                {clinics.map(({ id, label }) => <Menu.Item key={id} title={label}
                  onPress={() => { setClinic(id); setMenu(false); }} />)}
              </ScrollView>
            </Menu>
          )}
        </Surface>

        {!expensesAvailable && <Text style={[styles.notice, textStyle]}>{copy.unavailable}</Text>}
        {current.dentalUnavailable && <Text style={[styles.notice, textStyle]}>{copy.dentalUnavailable}</Text>}
        {report.paymentReviewCount > 0 && <Text style={[styles.notice, textStyle]}>{copy.paymentReviewNote}</Text>}
        {!report.hasRecords && <Text style={[styles.notice, textStyle]}>{copy.empty}</Text>}
        <View style={styles.chips}>
          {FINANCE_SECTIONS.filter((key) => hasDental || key !== 'dental').map((key) => (
            <Chip key={key} selected={visibleSection === key} onPress={() => setSection(key)}>{copy[key]}</Chip>
          ))}
        </View>
        {visibleSection === 'overview' && <>
        <View style={styles.metrics}>
          {[
            [copy.collected, report.collected, copy.previous + ' · ' + money(report.priorCollected)],
            [copy.spent, expensesAvailable ? report.spent : null],
            [copy.net, expensesAvailable ? report.net : null],
            [copy.outstanding, report.outstanding],
          ].map(([title, value, detail], index) => (
            <Surface key={title} elevation={0} style={[styles.metric, index === 0 && styles.featured]}>
              <Text variant="labelLarge" style={[textStyle, index === 0 && styles.white]}>{title}</Text>
              <Text variant="titleLarge" style={[styles.bold, textStyle, index === 0 && styles.white]}>{money(value)}</Text>
              {detail && <Text variant="bodySmall" style={[styles.white, textStyle]}>{detail}</Text>}
            </Surface>
          ))}
        </View>

        <Trend key={report.startDate + ':' + (selectedClinic ?? 'all')} {...{ report, expensesAvailable, copy, money, arabic, textStyle }} />
        {selectedClinic === null && <Summary title={copy.branches} textStyle={textStyle} rows={report.clinics.map((row) => ({
          id: row.id,
          name: clinicLabels.get(row.id),
          fields: [
            [copy.collected, money(row.collected)],
            [copy.spent, money(expensesAvailable ? row.spent : null)],
            [copy.net, money(expensesAvailable ? row.collected - row.spent : null)],
            [copy.outstanding, money(row.outstanding)],
          ],
        }))} />}
        </>}
        {visibleSection === 'appointments' && <>
        <Summary title={copy.operations} textStyle={textStyle} rows={[{ id: 'operations', fields: financeOperations(report, copy, arabic) }]} />
        <Breakdown title={copy.aging} note={copy.agingNote} rows={financeAgingRows(report, arabic)} color="#c18b27" {...{ money, textStyle }} />
        <Summary title={copy.services} textStyle={textStyle} rows={report.services.map((row) => ({
          id: row.label,
          name: row.label,
          fields: [
            [copy.visits, row.visits.toLocaleString(arabic ? 'ar-EG' : 'en-EG')],
            [copy.booked, money(row.booked)],
            [copy.collected, money(row.collected)],
          ],
        }))} />
        </>}
        {visibleSection === 'expenses' && expensesAvailable && (report.expenseCategories.length
          ? <Breakdown title={copy.categories} rows={report.expenseCategories} color={expenseColor} {...{ money, textStyle }} />
          : <Text style={[styles.notice, textStyle]}>{copy.noExpenses}</Text>)}
        {visibleSection === 'dental' && (
          <Breakdown title={copy.dental} note={copy.dentalNote} rows={report.dental} color="#5986b7" {...{ money, textStyle }} />
        )}

        {visibleSection === 'ledger' && (
        <View style={styles.ledgerHeader}>
          <Text accessibilityRole="header" variant="titleLarge" style={[styles.bold, textStyle]}>{copy.ledger}</Text>
          {report.unpricedCount > 0 && (
            <Text style={[styles.muted, textStyle]}>
              {copy.unpriced} · {report.unpricedCount.toLocaleString(arabic ? 'ar-EG' : 'en-EG')}
            </Text>
          )}
          <View style={styles.chips}>
            <Chip selected={activeKind === 'all'} onPress={() => setKind('all')}>{copy.all}</Chip>
            {Object.entries(FINANCE_ENTRY_TYPES).filter(([key]) => (expensesAvailable || key !== 'expense')
              && (hasDental || key !== 'dental')).map(([key, labels]) => (
              <Chip key={key} selected={activeKind === key} onPress={() => setKind(key)}>{labels[language]}</Chip>
            ))}
          </View>
        </View>
        )}
      </>}
    </View>
  );

  return (
    <SafeAreaView edges={['top']} style={styles.screen}>
      <FlatList data={visibleSection === 'ledger' ? entries : []} keyExtractor={(item) => item.kind + ':' + item.id}
        contentContainerStyle={styles.list} ListHeaderComponent={header}
        keyboardShouldPersistTaps="handled"
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} />}
        ListEmptyComponent={report && visibleSection === 'ledger' ? <Text style={[styles.notice, textStyle]}>{copy.noEntries}</Text> : null}
        renderItem={({ item }) => {
          const appointmentId = item.type ? item.appointmentId : item.kind === 'expense' ? null : item.id;
          const canOpen = Boolean(appointmentId || item.patientId);
          const open = () => appointmentId ? navigation.navigate('AppointmentDetail', { appointmentId })
            : navigation.navigate('PatientDetail', { patientId: item.patientId });
          return (
          <Surface elevation={0} style={styles.entry}>
            <Pressable style={styles.entryContents} accessibilityRole={canOpen ? 'button' : undefined}
              disabled={!canOpen} onPress={open}>
              <View style={styles.entryDescription}>
                <Text style={[styles.bold, textStyle]}>{[item.name, item.service].filter(Boolean).join(' · ')}</Text>
                <Text variant="bodySmall" style={[styles.muted, textStyle]}>
                  {[FINANCE_ENTRY_TYPES[item.kind][language],
                    item.kind === 'paymentReview' ? item.paidAt && financeDay(item.paidAt, arabic) : financeDay(item.date, arabic),
                    clinicLabels.get(item.clinic)].filter(Boolean).join(' · ')}
                </Text>
                {item.kind === 'paymentReview' && (
                  <Text variant="bodySmall" style={[styles.muted, textStyle]}>
                    {[item.paidAt ? '' : copy.missingPaymentDate, item.received === null ? copy.missingPaymentAmount : '']
                      .filter(Boolean).join(' · ')}
                  </Text>
                )}
              </View>
              <Text style={[styles.bold, textStyle]}>{money(item.value)}</Text>
            </Pressable>
          </Surface>
          );
        }}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#f4f7fa' },
  list: { paddingHorizontal: 16, paddingTop: 10, paddingBottom: 90 },
  sections: { gap: 14, marginBottom: 10 },
  hero: { backgroundColor: '#12273f', borderRadius: 22, padding: 20, gap: 6 },
  heroTitle: { color: '#fff', fontWeight: '800' },
  heroSubtitle: { color: '#cbd9e8' },
  panel: { borderRadius: 18, backgroundColor: '#fff', padding: 14, gap: 8 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  menu: { maxHeight: 300 },
  metrics: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  metric: { width: '48.5%', flexGrow: 1, borderRadius: 16, padding: 12, gap: 4, backgroundColor: '#fff' },
  featured: { backgroundColor: '#126458' },
  white: { color: '#fff' },
  rtl: { textAlign: 'right', writingDirection: 'rtl' },
  bold: { fontWeight: '800' },
  muted: { color: '#4d6073' },
  notice: { color: '#4d6073', padding: 12, backgroundColor: '#e9eff6', borderRadius: 12 },
  loader: { padding: 30 },
  chart: { height: 110, flexDirection: 'row', gap: 2, marginTop: 8 },
  bucket: { flex: 1, flexDirection: 'row', justifyContent: 'center', gap: 2, alignItems: 'flex-end', borderRadius: 5, paddingHorizontal: 2 },
  activeBucket: { backgroundColor: '#e9eff6' },
  bar: { width: '42%', maxWidth: 26, borderTopLeftRadius: 3, borderTopRightRadius: 3 },
  zeroBar: { height: 2, width: '70%', backgroundColor: '#b9c8d6' },
  breakdownItem: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'baseline', gap: 5 },
  breakdownLabel: { flex: 1 },
  summaryGroup: { gap: 6, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: '#dbe4ee', paddingVertical: 6 },
  summaryLine: { flexDirection: 'row', justifyContent: 'space-between', gap: 10 },
  summaryLabel: { flexShrink: 1 },
  track: { width: '100%', height: 4, borderRadius: 6, backgroundColor: '#e9eff6', overflow: 'hidden' },
  fill: { height: '100%', borderRadius: 6 },
  ledgerHeader: { gap: 7, paddingHorizontal: 3 },
  entry: { marginBottom: 8, borderRadius: 14, backgroundColor: '#fff' },
  entryContents: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8, padding: 12 },
  entryDescription: { flex: 1, gap: 3 },
});
