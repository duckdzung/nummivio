import React, { useState, useEffect } from 'react';
import { Alert, ScrollView, View, Text, Pressable, TextInput, Share, RefreshControl, ActivityIndicator } from 'react-native';
import * as DocumentPicker from 'expo-document-picker';
import * as Files from 'expo-file-system/legacy';
import * as Sharing from 'expo-sharing';
import {useTheme} from '../theme';
import type { ApiClient } from '../api';
type P = {
  api: ApiClient;
  onChanged?: () => void;
  onLogout?: () => void;
};
type Row = Record<string, any>;
const money = (n: number) => Number(n).toLocaleString('vi-VN') + ' ₫';
const iso = (d: Date) => [d.getFullYear(), String(d.getMonth() + 1).padStart(2, '0'), String(d.getDate()).padStart(2, '0')].join('-');
const today = () => iso(new Date());
function ui() {
  const c = useTheme();
  return {fg:c.text,bg:c.bg,line:c.line,sub:c.muted};
}
function T({
  children,
  large = false
}: {
  children: React.ReactNode;
  large?: boolean;
}) {
  const c = ui();
  return <Text style={{
    color: c.fg,
    fontSize: large ? 28 : 16,
    fontWeight: large ? '600' : '400',
    marginVertical: 4
  }}>{children}</Text>;
}
function B({
  label,
  go,
  active = false
}: {
  label: string;
  go: () => void;
  active?: boolean;
}) {
  const c = ui();
  return <Pressable accessibilityRole="button" accessibilityState={{
    selected: active
  }} onPress={go} style={{
    borderWidth: 1,
    borderColor: c.fg,
    backgroundColor: active ? c.fg : c.bg,
    borderRadius: 24,
    paddingHorizontal: 14,
    minHeight: 44,
    justifyContent: 'center',
    alignSelf: 'flex-start',
    marginRight: 6,
    marginVertical: 3
  }}><Text style={{
      color: active ? c.bg : c.fg,
      fontWeight: '500'
    }}>{label}</Text></Pressable>;
}
function Field({
  label,
  value,
  set,
  numeric = false,
  multi = false
}: {
  label: string;
  value: string;
  set: (s: string) => void;
  numeric?: boolean;
  multi?: boolean;
}) {
  const c = ui();
  return <View><Text style={{
      color: c.sub,
      marginTop: 10
    }}>{label}</Text><TextInput accessibilityLabel={label} style={{
      color: c.fg,
      borderBottomColor: c.line,
      borderBottomWidth: 1,
      minHeight: 44
    }} value={value} onChangeText={set} multiline={multi} keyboardType={numeric ? 'numeric' : 'default'} autoCapitalize="none" /></View>;
}
function Wrap({
  children
}: {
  children: React.ReactNode;
}) {
  return <View style={{
    flexDirection: 'row',
    flexWrap: 'wrap'
  }}>{children}</View>;
}
function Page({
  title,
  children,
  load,
  busy,
  error
}: {
  title: string;
  children: React.ReactNode;
  load: () => void;
  busy: boolean;
  error: string;
}) {
  const c = ui();
  return <ScrollView style={{
    flex: 1,
    backgroundColor: c.bg
  }} keyboardShouldPersistTaps="handled" contentContainerStyle={{
    padding: 20,
    paddingBottom: 100,
    gap: 8
  }} refreshControl={<RefreshControl refreshing={busy} onRefresh={load} tintColor={c.fg} />}><T large>{title}</T>{busy && <ActivityIndicator color={c.fg} />} {!!error && <View accessibilityLiveRegion="polite"><T>{error}</T><B label="Thử lại" go={load} /></View>}{children}</ScrollView>;
}
function useRemote(fn: () => Promise<void>, deps: any[], changed?: () => void) {
  const [busy, b] = useState(false),
    [error, e] = useState('');
  const lock = React.useRef(false);
  async function load() {
    b(true);
    e('');
    try {
      await fn();
    } catch (x) {
      e(String((x as Error).message || x));
    } finally {
      b(false);
    }
  }
  useEffect(() => {
    void load();
  }, deps);
  async function act(op: () => Promise<unknown>) {
    if (lock.current) return;
    lock.current = true;
    b(true);
    try {
      await op();
      changed?.();
      await load();
    } catch (x) {
      e(String((x as Error).message || x));
    } finally {
      lock.current = false;
      b(false);
    }
  }
  return {
    busy,
    error,
    load,
    act
  };
}
function confirm(label: string, go: () => void) {
  Alert.alert(label, 'Thao tác này không thể hoàn tác.', [{
    text: 'Hủy',
    style: 'cancel'
  }, {
    text: 'Xác nhận',
    style: 'destructive',
    onPress: go
  }]);
}
function amount(s: string) {
  const n = Number(s);
  if (!Number.isSafeInteger(n) || n <= 0 || n > 9e15) throw Error('Số tiền phải là số nguyên dương hợp lệ.');
  return n;
}
function date(s: string) {
  const d = new Date(s + 'T12:00:00');
  if (!/^\d{4}-\d\d-\d\d$/.test(s) || isNaN(+d) || iso(d) !== s) throw Error('Ngày không hợp lệ (YYYY-MM-DD).');
  return s;
}
function Period({
  month,
  set
}: {
  month: string;
  set: (s: string) => void;
}) {
  function step(i: number) {
    let d = new Date(month + '-01T12:00:00');
    d.setMonth(d.getMonth() + i);
    set(iso(d).slice(0, 7));
  }
  return <Wrap><B label="‹ Tháng trước" go={() => step(-1)} /><B label={month} active go={() => set(today().slice(0, 7))} /><B label="Tháng sau ›" go={() => step(1)} /></Wrap>;
}
function list(api: ApiClient, p: string) {
  return api.get<Row[]>(p);
}
function Picks({
  rows,
  value,
  set
}: {
  rows: Row[];
  value: string;
  set: (s: string) => void;
}) {
  return <Wrap>{rows.map(r => <B key={r.id} label={(r.icon || '') + ' ' + r.name} active={value === r.id} go={() => set(r.id)} />)}</Wrap>;
}
export function BudgetScreen({
  api,
  onChanged
}: P) {
  const [month, m] = useState(today().slice(0, 7)),
    [tab, t] = useState(false),
    [bs, b] = useState<Row[]>([]),
    [gs, g] = useState<Row[]>([]),
    [cs, c] = useState<Row[]>([]),
    [id, i] = useState(''),
    [cat, k] = useState(''),
    [sum, s] = useState(''),
    [name, n] = useState(''),
    [day, d] = useState(today()),
    [gid, h] = useState(''),
    [hist, j] = useState<Row[]>([]),
    [contrib, v] = useState('');
  const r = useRemote(async () => {
    let [a, e, f, z] = await Promise.all([list(api, '/budgets?month=' + month), list(api, '/goals'), list(api, '/categories'), gid ? list(api, '/goals/' + gid + '/contributions') : Promise.resolve([])]);
    b(a);
    g(e);
    c(f);
    j(z);
  }, [api, month, gid], onChanged);
  function reset() {
    i('');
    k('');
    s('');
    n('');
    d(today());
  }
  return <Page title="Kế hoạch" {...r}><Wrap>{['Ngân sách', 'Mục tiêu'].map((x, a) => <B key={x} label={x} active={tab === !!a} go={() => {
        t(!!a);
        reset();
      }} />)}</Wrap>{!tab && <Period month={month} set={x => {
      m(x);
      reset();
    }} />}{(tab ? gs : bs).length === 0 && !r.busy && <T>{tab ? 'Chưa có mục tiêu tiết kiệm.' : 'Chưa đặt hạn mức cho tháng này.'}</T>}{(tab ? gs : bs).map(x => <View key={x.id} style={{
      paddingVertical: 10,
      borderBottomColor: '#999',
      borderBottomWidth: 0.5
    }}><T large>{tab ? x.icon + ' ' + x.name : cs.find(y => y.id === x.categoryId)?.name || 'Danh mục'}</T><T>{tab ? money(x.savedAmount) + ' / ' + money(x.targetAmount) + ' · ' + x.targetDate : money(x.spent) + ' / ' + money(x.limit)}</T>{!tab && <T>{x.remaining < 0 ? 'Vượt ' + money(-x.remaining) : x.spent >= x.limit * .8 ? 'Sắp hết · còn ' + money(x.remaining) : 'Còn ' + money(x.remaining)}</T>}<Wrap><B label="Sửa" go={() => {
          i(x.id);
          k(x.categoryId || '');
          s(String(tab ? x.targetAmount : x.limit));
          n(x.name || '');
          d(x.targetDate || today());
        }} /><B label="Xóa" go={() => confirm('Xóa ' + (tab ? 'mục tiêu' : 'ngân sách') + '?', () => void r.act(async () => {
          await api.del((tab ? '/goals/' : '/budgets/') + x.id);
          if (gid === x.id) h('');
          reset();
        }))} />{tab && <B label="Khoản góp" active={gid === x.id} go={() => h(gid === x.id ? '' : x.id)} />}</Wrap>{tab && gid === x.id && <View>{hist.map(y => <View key={y.id}><T>{y.date} · {money(y.amount)}</T><B label="Xóa khoản góp" go={() => confirm('Xóa khoản góp?', () => void r.act(() => api.del('/goals/' + gid + '/contributions/' + y.id)))} /></View>)}<Field label="Góp hôm nay (₫)" value={contrib} set={v} numeric /><B label="Ghi nhận khoản góp" go={() => void r.act(async () => {
          await api.post('/goals/' + gid + '/contributions', {
            amount: amount(contrib),
            date: today()
          });
          v('');
        })} /><T>Khoản góp không trừ tiền trong ví.</T></View>}</View>)}<T large>{id ? 'Chỉnh sửa' : tab ? 'Tạo mục tiêu' : 'Đặt hạn mức'}</T>{tab ? <><Field label="Tên mục tiêu" value={name} set={n} /><Field label="Ngày hoàn thành (YYYY-MM-DD)" value={day} set={d} /></> : !id && <Picks rows={cs.filter(x => x.type === 'EXPENSE' && !x.archived)} value={cat} set={k} />}<Field label={tab ? 'Số tiền mục tiêu (₫)' : 'Hạn mức (₫)'} value={sum} set={s} numeric /><Wrap><B label="Lưu" active go={() => void r.act(async () => {
        if (tab && !name.trim() || !tab && !cat) throw Error('Nhập tên mục tiêu hoặc chọn danh mục.');
        const data = tab ? {
          name: name.trim(),
          targetAmount: amount(sum),
          targetDate: date(day),
          ...(!id ? {
            icon: '◎'
          } : {})
        } : id ? {
          limit: amount(sum)
        } : {
          categoryId: cat,
          month,
          limit: amount(sum)
        };
        const path = tab ? '/goals' : '/budgets';
        if (id) await api.patch(path + '/' + id, data);else await api.post(path, data);
        reset();
      })} />{!!id && <B label="Hủy sửa" go={reset} />}</Wrap></Page>;
}
export function ReportsScreen({
  api
}: P) {
  const [month, m] = useState(today().slice(0, 7)),
    [kind, k] = useState('Tháng'),
    [a, s] = useState<Row | null>(null),
    [cats, c] = useState<Row[]>([]),
    [wallets, w] = useState<Row[]>([]),
    [filter, f] = useState(''),
    [tx, t] = useState<Row[]>([]);
  let first = month + '-01',
    last = new Date(first + 'T12:00:00');
  last.setMonth(last.getMonth() + 1, 0);
  if (kind === 'Năm') {
    first = month.slice(0, 4) + '-01-01';
    last = new Date(month.slice(0, 4) + '-12-31T12:00:00');
  }
  const q = '?from=' + first + '&to=' + iso(last);
  const r = useRemote(async () => {
    const [a, b, d, e] = await Promise.all([api.get<Row>('/reports/summary' + q), list(api, '/categories'), list(api, '/wallets'), filter ? list(api, '/transactions' + q + '&' + filter) : Promise.resolve([])]);
    s(a);
    c(b);
    w(d);
    t(e);
  }, [api, q, filter]);
  const color = ui();
  return <Page title="Báo cáo" {...r}><Wrap>{['Tháng', 'Năm'].map(x => <B key={x} label={x} active={x === kind} go={() => {
        k(x);
        f('');
      }} />)}</Wrap>{kind === 'Tháng' ? <Period month={month} set={m} /> : <Wrap>{[-1, 0, 1].map(x => <B key={x} label={String(+month.slice(0, 4) + x)} active={!x} go={() => m(String(+month.slice(0, 4) + x) + month.slice(4))} />)}</Wrap>}{a && <><T>Thu trừ chi trong kỳ</T><T large>{money(a.net)}</T><T>Thu {money(a.income)} · Chi {money(a.expense)}</T><T>Số dư hiện tại: {money(a.balance)}</T><T large>Chi theo ngày</T>{!a.byDay?.length && <T>Chưa có giao dịch trong kỳ.</T>}{a.byDay?.map((v: Row) => <View key={v.date}><T>{v.date} · {money(v.expense)}</T><View style={{
          height: 4,
          width: 100 * v.expense / Math.max(1, ...a.byDay.map((x: Row) => x.expense)) + '%' as any,
          backgroundColor: color.fg
        }} /></View>)}<T large>Danh mục</T>{a.byCategory?.map((v: Row) => <B key={v.categoryId || 'none'} label={(cats.find(x => x.id === v.categoryId)?.name || 'Không phân loại') + ' · ' + money(v.amount)} go={() => {
        if (v.categoryId) f('categoryId=' + v.categoryId);
      }} />)}<T large>Ví</T>{a.byWallet?.map((v: Row) => <B key={v.walletId} label={(wallets.find(x => x.id === v.walletId)?.name || 'Ví') + ' · Thu ' + money(v.income) + ' / Chi ' + money(v.expense)} go={() => f('walletId=' + v.walletId)} />)}{!!filter && <><T large>Giao dịch trong kỳ</T><B label="Đóng chi tiết" go={() => f('')} />{tx.map(x => <T key={x.id}>{x.date} · {x.note || x.type} · {money(x.amount)}</T>)}{!tx.length && <T>Không có giao dịch.</T>}</>}</>}</Page>;
}
const columns = ['clientRequestId', 'type', 'amount', 'walletId', 'toWalletId', 'categoryId', 'date', 'note', 'tagIds'];
function csvEscape(v: unknown) {
  return '"' + String(v ?? '').replace(/"/g, '""') + '"';
}
function csvRead(s: string) {
  const rows: string[][] = [];
  let line: string[] = [],
    v = '',
    quoted = false;
  for (let i = 0; i < s.length; i++) {
    const ch = s[i];
    if (ch === '"') {
      if (quoted && s[i + 1] === '"') {
        v += '"';
        i++;
      } else quoted = !quoted;
    } else if (!quoted && ch === ',') {
      line.push(v);
      v = '';
    } else if (!quoted && (ch === '\n' || ch === '\r')) {
      if (ch === '\r' && s[i + 1] === '\n') i++;
      line.push(v);
      rows.push(line);
      line = [];
      v = '';
    } else v += ch;
  }
  if (quoted) throw Error('CSV thiếu dấu ngoặc kép.');
  if (v || line.length) rows.push([...line, v]);
  return rows;
}
const FREQ: Row = {
  WEEKLY: 'Hàng tuần',
  MONTHLY: 'Hàng tháng',
  YEARLY: 'Hàng năm'
};
export function SettingsScreen({
  api,
  onChanged,
  onLogout
}: P) {
  const [tab, t] = useState('Tài khoản'),
    [me, setMe] = useState<Row>({}),
    [cats, c] = useState<Row[]>([]),
    [tags, tg] = useState<Row[]>([]),
    [rules, rr] = useState<Row[]>([]),
    [ws, w] = useState<Row[]>([]),
    [name, n] = useState(''),
    [zone, z] = useState(''),
    [cat, k] = useState(''),
    [tag, kt] = useState(''),
    [type, ty] = useState('EXPENSE'),
    [wallet, ww] = useState(''),
    [freq, ff] = useState('MONTHLY'),
    [next, nn] = useState(today()),
    [sum, ss] = useState(''),
    [rule, ri] = useState(''),
    [category, ci] = useState(''),
    [raw, rawSet] = useState(''),
    [preview, pv] = useState<Row[]>([]),
    [msg, mm] = useState('');
  const r = useRemote(async () => {
    const [p, a, b, d, e] = await Promise.all([api.get<Row>('/me'), list(api, '/categories'), list(api, '/tags'), list(api, '/recurring'), list(api, '/wallets')]);
    setMe(p);
    c(a);
    tg(b);
    rr(d);
    w(e);
    if (tab === 'Tài khoản') {
      n(p.displayName);
      z(p.timezone);
    }
  }, [api, tab], onChanged);
  function reset() {
    n('');
    k('');
    kt('');
    ty('EXPENSE');
    ww('');
    ff('MONTHLY');
    nn(today());
    ss('');
    ri('');
    ci('');
    mm('');
  }
  return <Page title="Cài đặt" {...r}><Wrap>{['Tài khoản', 'Danh mục', 'Nhãn', 'Định kỳ', 'Dữ liệu'].map(x => <B key={x} label={x} active={x === tab} go={() => {
        reset();
        t(x);
      }} />)}</Wrap>{tab === 'Tài khoản' && <><T>{me.email}</T><Field label="Tên hiển thị" value={name} set={n} /><Field label="Múi giờ" value={zone} set={z} /><B label="Lưu hồ sơ" active go={() => void r.act(() => api.patch('/me', {
        displayName: name.trim(),
        timezone: zone.trim()
      }))} />{onLogout && <B label="Đăng xuất" go={onLogout} />}<B label="Xóa tài khoản" go={() => confirm('Xóa tài khoản và toàn bộ dữ liệu?', () => void r.act(async () => {
        await api.del('/me');
        await api.clear();
        onLogout?.();
      }))} /></>}
{tab === 'Danh mục' && <>{cats.map(x => <View key={x.id}><T>{x.icon} {x.name} · {x.type === 'INCOME' ? 'Thu' : 'Chi'}{x.archived ? ' · Đã lưu trữ' : ''}</T><Wrap><B label="Đổi tên" go={() => {
            k(x.id);
            n(x.name);
            ty(x.type);
          }} /><B label={x.archived ? 'Khôi phục' : 'Lưu trữ'} go={() => void r.act(() => api.patch('/categories/' + x.id, {
            archived: !x.archived
          }))} /></Wrap></View>)}<Field label={cat ? 'Tên mới' : 'Tên danh mục mới'} value={name} set={n} />{!cat && <Wrap>{['EXPENSE', 'INCOME'].map(x => <B key={x} label={x === 'EXPENSE' ? 'Chi' : 'Thu'} active={x === type} go={() => ty(x)} />)}</Wrap>}<B label="Lưu danh mục" go={() => void r.act(async () => {
        if (!name.trim()) throw Error('Nhập tên danh mục.');
        if (cat) await api.patch('/categories/' + cat, {
          name: name.trim()
        });else await api.post('/categories', {
          name: name.trim(),
          type,
          icon: '○'
        });
        k('');
        n('');
      })} /></>}
{tab === 'Nhãn' && <>{tags.map(x => <View key={x.id}><T>#{x.name}</T><B label="Xóa nhãn" go={() => confirm('Xóa nhãn ' + x.name + '?', () => void r.act(() => api.del('/tags/' + x.id)))} /></View>)}<Field label="Tên nhãn mới" value={tag} set={kt} /><B label="Thêm nhãn" go={() => void r.act(async () => {
        if (!tag.trim()) throw Error('Nhập tên nhãn.');
        await api.post('/tags', {
          name: tag.trim()
        });
        kt('');
      })} /></>}
{tab === 'Định kỳ' && <>{!rules.length && <T>Chưa có lịch định kỳ.</T>}{rules.map(x => <View key={x.id}><T>{x.transaction.note || 'Giao dịch'} · {money(x.transaction.amount)}</T><T>{FREQ[x.frequency]} · {x.nextDate} · {x.active ? 'Đang chạy' : 'Tạm dừng'}</T><Wrap><B label="Đổi lịch" go={() => {
            ri(x.id);
            ff(x.frequency);
            nn(x.nextDate);
          }} /><B label={x.active ? 'Tạm dừng' : 'Tiếp tục'} go={() => void r.act(() => api.patch('/recurring/' + x.id, {
            active: !x.active
          }))} /><B label="Xóa lịch" go={() => confirm('Xóa lịch định kỳ?', () => void r.act(() => api.del('/recurring/' + x.id)))} /></Wrap></View>)}<T large>{rule ? 'Đổi lịch' : 'Tạo lịch'}</T>{!rule && <><Wrap>{['EXPENSE', 'INCOME'].map(x => <B key={x} label={x === 'EXPENSE' ? 'Chi' : 'Thu'} active={type === x} go={() => {
            ty(x);
            ci('');
          }} />)}</Wrap><Field label="Số tiền (₫)" numeric value={sum} set={ss} /><Field label="Nội dung" value={name} set={n} /><T>Ví</T><Picks rows={ws.filter(x => !x.archived)} value={wallet} set={ww} /><T>Danh mục</T><Picks rows={cats.filter(x => !x.archived && x.type === type)} value={category} set={ci} /></>}<Field label="Ngày tiếp theo (YYYY-MM-DD)" value={next} set={nn} /><Wrap>{Object.keys(FREQ).map(x => <B key={x} label={FREQ[x]} active={freq === x} go={() => ff(x)} />)}</Wrap><B label="Lưu lịch" active go={() => void r.act(async () => {
        let data = {
          frequency: freq,
          nextDate: date(next)
        };
        if (rule) await api.patch('/recurring/' + rule, data);else {
          if (!wallet || !category) throw Error('Chọn ví và danh mục.');
          await api.post('/recurring', {
            ...data,
            active: true,
            transaction: {
              type,
              amount: amount(sum),
              walletId: wallet,
              categoryId: category,
              date: next,
              note: name,
              tagIds: []
            }
          });
        }
        reset();
      })} />{!!rule && <B label="Hủy sửa" go={reset} />}</>}
{tab === 'Dữ liệu' && <><BackupControls api={api} onChanged={()=>{pv([]);rawSet('');void r.load();onChanged?.()}}/><T large>Giao dịch CSV</T><T>Xuất nội dung CSV qua bảng chia sẻ của điện thoại. Dữ liệu bao gồm ghi chú giao dịch; chỉ chia sẻ với người nhận đáng tin cậy.</T><B label="Chia sẻ CSV" go={() => void r.act(async () => {
        const xs = await list(api, '/transactions');
        const csv = [columns.join(','), ...xs.map(x => columns.map(key => csvEscape(key === 'clientRequestId' ? x.clientRequestId || x.id : key === 'tagIds' ? (x.tagIds || []).join(';') : x[key])).join(','))].join('\r\n');
        if (!Files.cacheDirectory || !(await Sharing.isAvailableAsync())) {
          await Share.share({
            message: csv
          });
          return;
        }
        const uri = Files.cacheDirectory + 'nummivio-' + Date.now() + '.csv';
        try {
          await Files.writeAsStringAsync(uri, csv);
          await Sharing.shareAsync(uri, {
            mimeType: 'text/csv',
            UTI: 'public.comma-separated-values-text',
            dialogTitle: 'Xuất giao dịch'
          });
        } finally {
          await Files.deleteAsync(uri, {
            idempotent: true
          });
        }
      })} /><B label="Mở tệp CSV" go={() => void r.act(async () => {
        const res = await DocumentPicker.getDocumentAsync({
          type: ['text/csv', 'text/plain', 'application/csv', 'application/vnd.ms-excel'],
          copyToCacheDirectory: true
        });
        if (res.canceled) return;
        const file = res.assets[0];
        if (file.size && file.size > 2_000_000) throw Error('Tệp vượt quá 2 MB.');
        try {
          rawSet(await Files.readAsStringAsync(file.uri));
          pv([]);
          mm('Hãy kiểm tra trước khi nhập.');
        } finally {
          await Files.deleteAsync(file.uri, {
            idempotent: true
          });
        }
      })} /><T>Dán CSV cùng định dạng để nhập. Ví, danh mục và nhãn phải thuộc tài khoản này. Dùng mã UUID riêng cho mỗi dòng để thử lại an toàn.</T><Field label="Nội dung CSV" value={raw} set={x => {
        rawSet(x);
        pv([]);
        mm('');
      }} multi /><B label="Kiểm tra trước khi nhập" go={() => {
        try {
          const rows = csvRead(raw.replace(/^\uFEFF/, ''));
          if (rows.shift()?.join(',') !== columns.join(',')) throw Error('Tiêu đề cần là: ' + columns.join(','));
          const seen = new Set<string>();
          const nextRows = rows.map((row, index) => {
            try {
              if (row.length !== columns.length) throw Error('Sai số cột');
              const [id, type, amt, wid, to, cid, day, note, tids] = row;
              const num = Number(amt);
              if (!/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(id) || seen.has(id)) throw Error('Mã UUID thiếu hoặc trùng');
              seen.add(id);
              if (!['INCOME', 'EXPENSE', 'TRANSFER', 'ADJUSTMENT'].includes(type)) throw Error('Loại không hợp lệ');
              amount(type === 'ADJUSTMENT' ? String(Math.abs(num)) : amt);
              date(day);
              if (!ws.some(x => x.id === wid && !x.archived)) throw Error('Ví không hợp lệ');
              if (type === 'TRANSFER' && (wid === to || !ws.some(x => x.id === to && !x.archived))) throw Error('Ví đích không hợp lệ');
              if (cid && !cats.some(x => x.id === cid && !x.archived && x.type === type)) throw Error('Danh mục không hợp lệ');
              const tagIds = tids ? tids.split(';') : [];
              if (tagIds.some(id => !tags.some(x => x.id === id))) throw Error('Nhãn không tồn tại');
              return {
                line: index + 2,
                data: {
                  clientRequestId: id,
                  type,
                  amount: num,
                  walletId: wid,
                  toWalletId: to || undefined,
                  categoryId: cid || undefined,
                  date: day,
                  note,
                  tagIds
                }
              };
            } catch (x) {
              return {
                line: index + 2,
                error: (x as Error).message
              };
            }
          });
          pv(nextRows);
          mm(nextRows.length ? '' : 'Không có dòng giao dịch.');
        } catch (x) {
          pv([]);
          mm((x as Error).message);
        }
      }} />{preview.map(x => <T key={x.line}>Dòng {x.line}: {x.error || x.data.date + ' · ' + money(x.data.amount) + ' · ' + x.data.type}</T>)}{!!preview.length && !preview.some(x => x.error) && <B label={'Nhập ' + preview.length + ' dòng'} active go={() => void r.act(async () => {
        const errors: string[] = [];
        const failed: Row[] = [];
        const existing = await list(api, '/transactions');
        const known = new Set(existing.flatMap(x => [x.id, x.clientRequestId]).filter(Boolean));
        let skipped = 0;
        for (const x of preview) {
          if (known.has(x.data.clientRequestId)) {
            skipped++;
            continue;
          }
          try {
            await api.post('/transactions', x.data);
          } catch (e) {
            failed.push(x);
            errors.push('Dòng ' + x.line + ': ' + (e as Error).message);
          }
        }
        mm('Đã nhập ' + (preview.length - failed.length - skipped) + ' dòng; bỏ qua ' + skipped + ' dòng đã có.' + (errors.length ? '\n' + errors.join('\n') : ''));
        pv(failed);
      })} />} {!!msg && <T>{msg}</T>}</>}</Page>;
}

const backupFields=['wallets','categories','tags','transactions','transactionTags','budgets','goals','contributions','recurring'];
function validateBackup(value: unknown): Row {
  if(!value || typeof value !== 'object' || Array.isArray(value)) throw Error('Bản sao lưu không hợp lệ.');
  const v=value as Row;
  if(v.version!==1) throw Error('Phiên bản bản sao lưu không được hỗ trợ.');
  for(const key of backupFields) {
    if(!Array.isArray(v[key]) || v[key].some((item:unknown)=>!item||typeof item!=='object'||Array.isArray(item))) throw Error('Dữ liệu không hợp lệ: '+key);
  }
  return v;
}
function BackupControls({api,onChanged}:P) {
  const [selected,setSelected]=useState<Row|null>(null);
  const [filename,setFilename]=useState('');
  const [error,setError]=useState('');
  const [info,setInfo]=useState('');
  const [busy,setBusy]=useState(false);
  const lock=React.useRef(false);
  async function run(op:()=>Promise<void>){
    if(lock.current)return;
    lock.current=true;setBusy(true);setError('');setInfo('');
    try{await op()}catch(e){setError((e as Error).message)}finally{lock.current=false;setBusy(false)}
  }
  async function pick(){
    setSelected(null);setFilename('');
    const res=await DocumentPicker.getDocumentAsync({type:['application/json','text/plain','application/octet-stream'],copyToCacheDirectory:true});
    if(res.canceled)return;
    const f=res.assets[0];
    try{
      const detail=await Files.getInfoAsync(f.uri);
      if(!detail.exists || detail.isDirectory || detail.size>10_000_000 || (f.size??0)>10_000_000)throw Error('Tệp không hợp lệ hoặc vượt quá 10 MB.');
      const data=await Files.readAsStringAsync(f.uri);
      if(data.length>10_000_000)throw Error('Tệp vượt quá 10 MB.');
      let parsed:unknown;
      try{parsed=JSON.parse(data.replace(/^\uFEFF/,''))}catch{throw Error('Tệp không phải JSON hợp lệ.')}
      setSelected(validateBackup(parsed));setFilename(f.name);
    }finally{await Files.deleteAsync(f.uri,{idempotent:true})}
  }
  return <View style={{gap:6}}>
    <T large>Sao lưu toàn bộ</T>
    <T>Bản sao JSON lưu ví, giao dịch, danh mục, nhãn, ngân sách, mục tiêu và lịch định kỳ. Tệp chứa thông tin tài chính riêng tư nhưng không chứa mật khẩu.</T>
    {busy?<T>Đang xử lý…</T>:<>
      <B label="Xuất bản sao JSON" go={()=>void run(async()=>{
        if(!Files.cacheDirectory||!(await Sharing.isAvailableAsync()))throw Error('Thiết bị không hỗ trợ chia sẻ tập tin.');
        const data=validateBackup(await api.get('/backup'));
        const uri=Files.cacheDirectory+'nummivio-backup-'+Date.now()+'.json';
        try{await Files.writeAsStringAsync(uri,JSON.stringify(data));await Sharing.shareAsync(uri,{mimeType:'application/json',UTI:'public.json',dialogTitle:'Lưu bản sao tài chính'});}
        finally{await Files.deleteAsync(uri,{idempotent:true});}
      })}/>
      <B label="Chọn bản sao để khôi phục" go={()=>void run(pick)}/>
      {!!selected&&<>
        <T>{filename}</T><T>{selected.wallets.length} ví · {selected.transactions.length} giao dịch · {selected.budgets.length} ngân sách · {selected.goals.length} mục tiêu</T>
        <T>Khôi phục sẽ thay thế toàn bộ dữ liệu tài chính đang có bằng bản sao này. Hãy xuất bản sao hiện tại trước nếu cần.</T>
        <B label="Thay thế dữ liệu hiện tại" go={()=>Alert.alert('Khôi phục và thay thế toàn bộ dữ liệu?','Tất cả ví, giao dịch, ngân sách, danh mục, nhãn, mục tiêu và lịch định kỳ hiện tại sẽ bị thay thế. Không thể hoàn tác nếu không có bản sao trước đó.',[{text:'Hủy',style:'cancel'},{text:'Thay thế dữ liệu',style:'destructive',onPress:()=>void run(async()=>{await api.post('/backup/restore',selected);setSelected(null);setFilename('');setInfo('Đã khôi phục bản sao tài chính.');onChanged?.();})}])}/>
        <B label="Bỏ bản sao đã chọn" go={()=>{setSelected(null);setFilename('')}}/>
      </>}
    </>}
    {!!error&&<T>{error}</T>}{!!info&&<T>{info}</T>}
  </View>
}
