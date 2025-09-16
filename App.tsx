import React, { useEffect, useMemo, useState } from 'react';
import { View, Text, Pressable, StyleSheet, FlatList, StatusBar, Alert, ScrollView } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';

// SwearLess (Expo/React Native)
// - Big +1 button to count swears
// - Local storage via AsyncStorage
// - Today view + simple reports (7/30/90 days) with tiny bar chart
// - No backend, privacy-first
// Drop this file as App.tsx at the root of an Expo project

const DATA_KEY = 'swearless_data_v1'; // { 'YYYY-MM-DD': number }
const GOAL_KEY = 'swearless_goal_v1';

type DataMap = Record<string, number>;

type Stats = {
  average: number;
  best: number; // lowest day
  worst: number; // highest day
  delta: number; // avg - previous window avg
};

function keyFromDate(d: Date): string {
  const y = String(d.getFullYear()).padStart(4, '0');
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function lastNDates(n: number): Date[] {
  const now = new Date();
  const dates: Date[] = [];
  for (let i = n - 1; i >= 0; i--) {
    const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() - i);
    dates.push(d);
  }
  return dates;
}

function shortWeekday(d: Date): string {
  return ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'][((d.getDay() + 6) % 7)];
}

function niceDate(d: Date): string {
  const months = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
  return `${d.getDate()} ${months[d.getMonth()]} ${d.getFullYear()}`;
}

export default function App() {
  const [data, setData] = useState<DataMap>({});
  const [goal, setGoal] = useState<number>(0);
  const [tab, setTab] = useState<'today'|'report'>('today');
  const [windowDays, setWindowDays] = useState<7|30|90>(7);

  const todayKey = useMemo(() => keyFromDate(new Date()), []);

  useEffect(() => {
    (async () => {
      const raw = await AsyncStorage.getItem(DATA_KEY);
      const g = await AsyncStorage.getItem(GOAL_KEY);
      if (raw) setData(JSON.parse(raw));
      if (g) setGoal(parseInt(g, 10));
      // ensure today exists
      setData(prev => {
        const next = { ...prev };
        if (next[todayKey] == null) next[todayKey] = 0;
        AsyncStorage.setItem(DATA_KEY, JSON.stringify(next));
        return next;
      });
    })();
  }, [todayKey]);

  async function persist(next: DataMap) {
    setData(next);
    await AsyncStorage.setItem(DATA_KEY, JSON.stringify(next));
  }

  const todayCount = data[todayKey] ?? 0;

  function increment() {
    const next = { ...data, [todayKey]: (data[todayKey] ?? 0) + 1 };
    persist(next);
  }

  function decrement() {
    const cur = data[todayKey] ?? 0;
    if (cur > 0) {
      persist({ ...data, [todayKey]: cur - 1 });
    }
  }

  function resetToday() {
    persist({ ...data, [todayKey]: 0 });
  }

  function clearAll() {
    Alert.alert('Clear all data?', 'This will reset your entire history.', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Clear', style: 'destructive', onPress: async () => {
        const next: DataMap = { [todayKey]: 0 };
        await persist(next);
      }}
    ]);
  }

  function streak(): number {
    const days = 365;
    const cap = goal > 0 ? goal : 0; // if no goal, streak counts consecutive zeros only
    let s = 0;
    for (const d of lastNDates(days).reverse()) {
      const k = keyFromDate(d);
      const c = data[k] ?? 0;
      if ((goal > 0 && c <= goal) || (goal === 0 && c === 0)) {
        s++;
      } else {
        break;
      }
    }
    return s;
  }

  function windowStats(days: number): Stats {
    const dates = lastNDates(days);
    let sum = 0, best = Number.POSITIVE_INFINITY, worst = -1;
    dates.forEach(d => {
      const c = data[keyFromDate(d)] ?? 0;
      sum += c;
      if (c < best) best = c;
      if (c > worst) worst = c;
    });
    const avg = days > 0 ? sum / days : 0;

    // previous window
    let sumPrev = 0;
    for (let i = days; i < days * 2; i++) {
      const d = new Date();
      d.setDate(d.getDate() - i);
      sumPrev += data[keyFromDate(d)] ?? 0;
    }
    const avgPrev = days > 0 ? sumPrev / days : 0;

    return { average: avg, best: best === Number.POSITIVE_INFINITY ? 0 : best, worst, delta: avg - avgPrev };
  }

  function setDailyGoal(n: number) {
    setGoal(n);
    AsyncStorage.setItem(GOAL_KEY, String(n));
  }

  return (
    <View style={styles.container}>
      <StatusBar barStyle="dark-content" />

      {/* Header */}
      <View style={styles.header}>
        <Text style={styles.title}>SwearLess</Text>
        <View style={styles.tabs}>
          <Pressable style={[styles.tab, tab==='today' && styles.tabActive]} onPress={() => setTab('today')}>
            <Text style={[styles.tabText, tab==='today' && styles.tabTextActive]}>Today</Text>
          </Pressable>
          <Pressable style={[styles.tab, tab==='report' && styles.tabActive]} onPress={() => setTab('report')}>
            <Text style={[styles.tabText, tab==='report' && styles.tabTextActive]}>Report</Text>
          </Pressable>
        </View>
      </View>

      {tab === 'today' ? (
        <ScrollView contentContainerStyle={styles.content}>
          <View style={styles.card}>
            <Text style={styles.cardTitle}>Today</Text>
            <Text style={styles.todayCount}>{todayCount}</Text>
            <Text style={styles.sub}>
              {goal > 0 ? (todayCount <= goal ? `Under goal (≤ ${goal}) — nice!` : `Over goal (>${goal}) — keep going`) : 'No daily goal set'}
            </Text>
            <View style={styles.row}>
              <Pressable style={[styles.btn, styles.btnMinor]} onPress={decrement}><Text style={styles.btnText}>Undo</Text></Pressable>
              <Pressable style={[styles.btn, styles.btnMinor]} onPress={resetToday}><Text style={styles.btnText}>Reset today</Text></Pressable>
              <Pressable style={[styles.btn, styles.btnDanger]} onPress={clearAll}><Text style={styles.btnText}>Clear all</Text></Pressable>
            </View>
          </View>

          <MiniChart days={7} data={data} />
          <Text style={styles.center}>Streak: {streak()} days</Text>
        </ScrollView>
      ) : (
        <View style={styles.content}>
          <View style={styles.segmentRow}>
            {[7,30,90].map(n => (
              <Pressable key={n} onPress={() => setWindowDays(n as 7|30|90)} style={[styles.segment, windowDays===n && styles.segmentActive]}>
                <Text style={[styles.segmentText, windowDays===n && styles.segmentTextActive]}>{n}d</Text>
              </Pressable>
            ))}
          </View>

          <MiniChart days={windowDays} data={data} />

          {(() => {
            const s = windowStats(windowDays);
            return (
              <View style={styles.card}>
                <Text style={styles.cardTitle}>Stats</Text>
                <Text>Average: {s.average.toFixed(2)} / day</Text>
                <Text>Best (lowest): {s.best}</Text>
                <Text>Worst (highest): {s.worst}</Text>
                <Text>Change vs prev {windowDays}d: {s.delta <= 0 ? '↓' : '↑'} {Math.abs(s.delta).toFixed(2)} / day</Text>
              </View>
            );
          })()}

          <View style={[styles.card, {flex: 1}] }>
            <Text style={styles.cardTitle}>Daily log</Text>
            <FlatList
              data={lastNDates(windowDays).reverse()}
              keyExtractor={(d) => keyFromDate(d)}
              renderItem={({ item }) => (
                <View style={styles.listItem}>
                  <Text>{niceDate(item)}</Text>
                  <Text style={styles.bold}>{data[keyFromDate(item)] ?? 0}</Text>
                </View>
              )}
            />
          </View>
        </View>
      )}

      {/* +1 floating button */}
      <Pressable onPress={increment} style={styles.fab}>
        <Text style={styles.fabText}>+1</Text>
      </Pressable>

      {/* Footer: quick goal set */}
      <View style={styles.footer}>
        <Text style={styles.footerText}>Daily goal:</Text>
        {[0,3,5,10].map(n => (
          <Pressable key={n} onPress={() => setDailyGoal(n)} style={[styles.goalChip, goal===n && styles.goalChipActive]}>
            <Text style={[styles.goalChipText, goal===n && styles.goalChipTextActive]}>{n === 0 ? 'Off' : n}</Text>
          </Pressable>
        ))}
      </View>
    </View>
  );
}

function MiniChart({ days, data }: { days: number; data: DataMap }) {
  const dates = useMemo(() => lastNDates(days), [days]);
  const counts = dates.map(d => data[keyFromDate(d)] ?? 0);
  const max = Math.max(1, ...counts);

  return (
    <View style={styles.card}>
      <Text style={styles.cardTitle}>Last {days} days</Text>
      <View style={styles.chartRow}>
        {dates.map((d, i) => (
          <View key={i} style={styles.chartCol}>
            <View style={[styles.bar, { height: 8 + (counts[i] / max) * 80 }]} />
            <Text style={styles.chartLabel}>{shortWeekday(d)}</Text>
          </View>
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#f7f8fa' },
  header: { paddingTop: (StatusBar.currentHeight ?? 0) + 24, paddingHorizontal: 16, paddingBottom: 16, backgroundColor: '#ffffff', borderBottomWidth: 1, borderBottomColor: '#eee', alignItems: 'center', justifyContent: 'center', minHeight: 88 },
  title: { fontSize: 22, fontWeight: '700', marginBottom: 8, alignSelf: 'center', textAlign: 'center' },
  tabs: { flexDirection: 'row', gap: 12, justifyContent: 'center', alignItems: 'center' },
  tab: { paddingVertical: 6, paddingHorizontal: 12, borderRadius: 999, backgroundColor: '#f0f0f0' },
  tabActive: { backgroundColor: '#2dd4bf22' },
  tabText: { color: '#333' },
  tabTextActive: { color: '#0f766e', fontWeight: '700' },
  content: { padding: 16, gap: 12, flexGrow: 1 },
  card: { backgroundColor: '#fff', borderRadius: 16, padding: 16, shadowColor: '#000', shadowOpacity: 0.05, shadowRadius: 8, elevation: 2 },
  cardTitle: { fontWeight: '700', marginBottom: 8 },
  row: { flexDirection: 'row', gap: 8, marginTop: 10, flexWrap: 'wrap' },
  btn: { backgroundColor: '#0ea5a3', paddingHorizontal: 12, paddingVertical: 10, borderRadius: 12 },
  btnMinor: { backgroundColor: '#e5e7eb' },
  btnDanger: { backgroundColor: '#fee2e2' },
  btnText: { color: '#111', fontWeight: '700' },
  todayCount: { fontSize: 56, fontWeight: '800', marginVertical: 6 },
  sub: { color: '#555' },
  center: { textAlign: 'center', color: '#333' },
  segmentRow: { flexDirection: 'row', gap: 8 },
  segment: { paddingHorizontal: 12, paddingVertical: 6, borderRadius: 999, backgroundColor: '#f0f0f0' },
  segmentActive: { backgroundColor: '#2dd4bf22' },
  segmentText: { color: '#333' },
  segmentTextActive: { color: '#0f766e', fontWeight: '700' },
  listItem: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: '#eee' },
  bold: { fontWeight: '700' },
  chartRow: { flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between', gap: 6, paddingTop: 8 },
  chartCol: { alignItems: 'center', flex: 1 },
  bar: { width: 14, borderRadius: 6, backgroundColor: '#0ea5a3' },
  chartLabel: { fontSize: 12, color: '#555', marginTop: 6 },
  fab: { position: 'absolute', right: 20, bottom: 70, backgroundColor: '#0ea5a3', width: 64, height: 64, borderRadius: 999, alignItems: 'center', justifyContent: 'center', elevation: 4 },
  fabText: { color: 'white', fontSize: 22, fontWeight: '800' },
  footer: { position: 'absolute', left: 0, right: 0, bottom: 0, backgroundColor: '#fff', padding: 10, borderTopWidth: 1, borderTopColor: '#eee', flexDirection: 'row', alignItems: 'center' },
  footerText: { marginRight: 8, color: '#333' },
  goalChip: { paddingHorizontal: 10, paddingVertical: 6, borderRadius: 999, backgroundColor: '#f0f0f0', marginRight: 6 },
  goalChipActive: { backgroundColor: '#2dd4bf22' },
  goalChipText: { color: '#333' },
  goalChipTextActive: { color: '#0f766e', fontWeight: '700' },
});
