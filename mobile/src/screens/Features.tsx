import React, { useState, useEffect } from 'react';
import { Alert, ScrollView, View, Text, Pressable, TextInput, Share, RefreshControl } from 'react-native';
import * as DocumentPicker from 'expo-document-picker';
import * as Files from 'expo-file-system/legacy';
import * as Sharing from 'expo-sharing';
import {useTheme} from '../theme';
import {StateArt, BrandLoading, Icon, IconBadge, IconName, Contours, categoryIcon, walletIcon} from '../brand';
import {Btn, Field as SharedField, Title, Money, Muted} from '../components';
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
  return {...c,fg:c.text,sub:c.muted};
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
    letterSpacing: large ? -.9 : 0,
    fontWeight: large ? '700' : '400',
    marginVertical: 4
  }}>{children}</Text>;
}
function actionIcon(label:string):IconName|undefined {
  if (/^Lưu|^Ghi nhận/.test(label)) return "check";
  if (/^Tạo|^Thêm|^Đặt hạn/.test(label)) return "plus";
  if (/^Sửa|^Đổi/.test(label)) return "edit";
  if (/^Xóa/.test(label)) return "trash";
  if (/^Chia sẻ|^Xuất/.test(label)) return "upload";
  if (/^Mở tệp|^Chọn bản/.test(label)) return "download";
  if (/^Khôi phục/.test(label)) return "restore";
  if (/^Lưu trữ/.test(label)) return "archive";
  if (/^‹/.test(label)) return "back";
  if (/›$/.test(label)) return "next";
  if (/^Đăng xuất/.test(label)) return "logout";
  return undefined;
}
function B({label,go,active=false,icon}:{label:string;go:()=>void;active?:boolean;icon?:IconName}) {
  return <View style={{alignSelf:"flex-start",maxWidth:"100%"}}><Btn title={label} onPress={go} selected={active} icon={icon||actionIcon(label)} danger={/^Xóa/.test(label)}/></View>;
}
function Field({label,value,set,numeric=false,multi=false}:{label:string;value:string;set:(s:string)=>void;numeric?:boolean;multi?:boolean}) {
  return <SharedField label={label} value={value} onChangeText={set} multiline={multi} keyboardType={numeric?"numeric":"default"} autoCapitalize="none"/>;
}
function Wrap({
  children
}: {
  children: React.ReactNode;
}) {
  return <View style={{
    flexDirection: 'row',
    flexWrap: 'wrap',gap:8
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
    paddingBottom: 44,
    gap: 13
  }} refreshControl={<RefreshControl refreshing={busy} onRefresh={load} tintColor={c.fg} />}><Title>{title}</Title>{busy && <BrandLoading/>} {!!error && <View accessibilityLiveRegion="polite"><StateArt name={/network|fetch|kết nối/i.test(error)?"offline":"error"} title="Chưa thể hoàn thành" compact/><Text accessibilityRole="alert" style={{color:c.danger}}>{error}</Text><B label="Thử lại" icon="refresh" go={load} /></View>}{children}</ScrollView>;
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
  const c=useTheme();
  return <Wrap>{rows.map(r=><Pressable key={r.id} accessibilityRole="button" accessibilityState={{selected:value===r.id}} onPress={()=>set(r.id)} style={{flexDirection:"row",alignItems:"center",gap:6,paddingHorizontal:12,minHeight:44,borderRadius:24,borderWidth:1,borderColor:value===r.id?c.ink:c.border,backgroundColor:value===r.id?c.highlight:c.bg,margin:3}}><Icon name={["CASH","BANK","E_WALLET","SAVINGS","OTHER"].includes(r.type)?walletIcon(r.type):categoryIcon(r.name,r.type,r.icon)} size={18}/><Text style={{color:c.ink,fontWeight:value===r.id?"600":"400"}}>{r.name}</Text></Pressable>)}</Wrap>;

}
export function BudgetScreen({
  api,
  onChanged
}: P) {
  const theme=useTheme();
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
    [contrib, v] = useState(''),
    [editing,setEditing]=useState(false);
  const r = useRemote(async () => {
    let [a, e, f, z] = await Promise.all([list(api, '/budgets?month=' + month), list(api, '/goals'), list(api, '/categories'), gid ? list(api, '/goals/' + gid + '/contributions') : Promise.resolve([])]);
    b(a);
    g(e);
    c(f);
    j(z);
  }, [api, month, gid], onChanged);
  function reset() {
    setEditing(false);
    i('');
    k('');
    s('');
    n('');
    d(today());
  }
  return <Page title="Kế hoạch" {...r}><Wrap>{['Ngân sách', 'Mục tiêu'].map((x, a) => <B key={x} label={x} active={tab === !!a} go={() => {
        t(!!a);h('');
        reset();
      }} />)}</Wrap>{!tab && <Period month={month} set={x => {
      m(x);
      reset();
    }} />}{(tab ? gs : bs).length === 0 && !r.busy && !r.error && <StateArt name={tab?'goal-empty':'budget-empty'} title={tab?'Chưa có mục tiêu tiết kiệm':'Chưa đặt hạn mức cho tháng này'} description={tab?'Gieo hạt cho kế hoạch của bạn.':'Bắt đầu với một hạn mức nhỏ.'}/>}{(tab ? gs : bs).map(x => <View key={x.id} style={{
      padding: 16,gap:8,
      borderRadius:20,
      borderColor: theme.border,
      borderWidth: 1,
      backgroundColor:theme.surface
    }}><View style={{flexDirection:'row',alignItems:'center',gap:8}}><View style={{backgroundColor:theme.highlight,width:40,height:40,borderRadius:14,alignItems:'center',justifyContent:'center'}}><Icon name={tab?'goal':categoryIcon(cs.find(y=>y.id===x.categoryId)?.name||'','EXPENSE')} size={22}/></View><T large>{tab?x.name:cs.find(y=>y.id===x.categoryId)?.name||'Danh mục'}</T></View><T>{tab ? money(x.savedAmount) + ' / ' + money(x.targetAmount) + ' · ' + x.targetDate : money(x.spent) + ' / ' + money(x.limit)}</T><View accessibilityLabel={tab?"Tiến độ mục tiêu":"Tiến độ ngân sách"} style={{height:8,borderRadius:6,overflow:"hidden",backgroundColor:theme.surface,marginVertical:5}}><View style={{height:8,borderRadius:6,width:`${Math.min(100,Math.max(0,(tab?x.savedAmount/Math.max(x.targetAmount,1):x.spent/Math.max(x.limit,1))*100))}%`,backgroundColor:!tab&&x.remaining<0?theme.danger:theme.ink}}/></View>{!tab && <T>{x.remaining < 0 ? 'Vượt ' + money(-x.remaining) : x.spent >= x.limit * .8 ? 'Sắp hết · còn ' + money(x.remaining) : 'Còn ' + money(x.remaining)}</T>}<Wrap><B label="Sửa" go={() => {
          setEditing(true);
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
        })} /><T>Khoản góp không trừ tiền trong ví.</T></View>}</View>)}{!editing?<Btn title={tab?"Tạo mục tiêu":"Đặt hạn mức"} primary icon="plus" onPress={()=>setEditing(true)}/>:<View style={{gap:12,padding:15,borderWidth:1,borderColor:theme.border,borderRadius:18}}><T large>{id ? 'Chỉnh sửa' : tab ? 'Tạo mục tiêu' : 'Đặt hạn mức'}</T>{tab ? <><Field label="Tên mục tiêu" value={name} set={n} /><Field label="Ngày hoàn thành (YYYY-MM-DD)" value={day} set={d} /></> : !id && <Picks rows={cs.filter(x => x.type === 'EXPENSE' && !x.archived)} value={cat} set={k} />}<Field label={tab ? 'Số tiền mục tiêu (₫)' : 'Hạn mức (₫)'} value={sum} set={s} numeric /><Wrap><B label="Lưu" active go={() => void r.act(async () => {
        if (tab && !name.trim() || !tab && !cat) throw Error('Nhập tên mục tiêu hoặc chọn danh mục.');
        const data = tab ? {
          name: name.trim(),
          targetAmount: amount(sum),
          targetDate: date(day),
          ...(!id ? {
            icon: 'goal'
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
      })} /><B label="Hủy" go={reset}/></Wrap></View>}</Page>;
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
  const color=ui();
  return <Page title="Báo cáo" {...r}>
    <Wrap>{["Tháng","Năm"].map(x=><B key={x} label={x} active={x===kind} go={()=>{k(x);f("");}}/>)}</Wrap>
    {kind==="Tháng"?<Period month={month} set={x=>{m(x);f("");}}/>:<Wrap>{[-1,0,1].map(x=><B key={x} label={String(+month.slice(0,4)+x)} active={!x} go={()=>{m(String(+month.slice(0,4)+x)+month.slice(4));f("");}}/>)}</Wrap>}
    {a&&!r.busy&&!r.error&&<>
      <View style={{backgroundColor:color.highlight,borderRadius:22,padding:18,gap:8,overflow:"hidden"}}>
        <Contours/><Icon name="chart-line" size={24}/><Muted>Thu trừ chi trong kỳ</Muted><Money value={a.net}/>
        <Text style={{color:color.ink,fontSize:13}}>Số dư hiện tại: {money(a.balance)}</Text>
      </View>
      <View style={{flexDirection:"row",gap:8}}>
        {([{name:"Thu",value:a.income,icon:"income"},{name:"Chi",value:a.expense,icon:"expense"}] as const).map(x=><View key={x.name} style={{flex:1,padding:12,borderRadius:15,backgroundColor:color.surface,gap:6}}><Icon name={x.icon} size={22}/><Muted>{x.name}</Muted><Money value={x.value} size={21}/></View>)}
      </View>
      <T large>Chi theo ngày</T>
      {!a.byDay?.length&&<StateArt name="reports-empty" title="Chưa có dữ liệu trong kỳ" compact/>}
      {a.byDay?.map((v:Row)=><View key={v.date} style={{gap:4,paddingVertical:6}}>
        <View style={{flexDirection:"row",justifyContent:"space-between",alignItems:"center",gap:8}}>
          <Muted>{v.date}</Muted><Text style={{color:color.ink,fontWeight:"600",fontVariant:["tabular-nums"]}}>{money(v.expense)}</Text>
        </View>
        <View style={{height:6,borderRadius:5,backgroundColor:color.surface,overflow:"hidden"}}>
          <View style={{height:6,borderRadius:5,width:`${Math.min(100,Math.max(0,100*v.expense/Math.max(1,...a.byDay.map((x:Row)=>x.expense))))}%`,backgroundColor:color.ink}}/>
        </View>
      </View>)}
      <T large>Danh mục</T>
      {a.byCategory?.map((v:Row)=>{
        const item=cats.find(x=>x.id===v.categoryId),name=item?.name||"Không phân loại";
        return <Pressable disabled={!v.categoryId} accessibilityRole="button" key={v.categoryId||"none"} onPress={()=>{if(v.categoryId)f("categoryId="+v.categoryId);}} style={{flexDirection:"row",alignItems:"center",gap:10,paddingVertical:9,borderBottomColor:color.border,borderBottomWidth:1}}>
          <IconBadge name={categoryIcon(name,item?.type||"EXPENSE",item?.icon)}/><Text style={{flex:1,color:color.ink}}>{name}</Text><Text style={{color:color.ink,fontWeight:"700",maxWidth:"42%"}}>{money(v.amount)}</Text>{!!v.categoryId&&<Icon name="next" size={16}/>}
        </Pressable>;
      })}
      <T large>Ví</T>
      {a.byWallet?.map((v:Row)=>{
        const item=wallets.find(x=>x.id===v.walletId);
        return <Pressable key={v.walletId} accessibilityRole="button" onPress={()=>f("walletId="+v.walletId)} style={{flexDirection:"row",alignItems:"center",gap:10,paddingVertical:10,borderBottomColor:color.border,borderBottomWidth:1}}>
          <IconBadge name={walletIcon(item?.type||"OTHER")}/><View style={{flex:1}}><T>{item?.name||"Ví"}</T><Muted>Thu {money(v.income)} · Chi {money(v.expense)}</Muted></View><Icon name="next" size={16}/>
        </Pressable>;
      })}
      {!!filter&&<View style={{backgroundColor:color.surface,borderRadius:16,padding:12,gap:8}}><T large>Giao dịch trong kỳ</T><B label="Đóng chi tiết" go={()=>f("")} icon="close"/>
      {tx.map(x=><View key={x.id} style={{flexDirection:"row",alignItems:"center",gap:8}}><IconBadge name={categoryIcon(cats.find(c=>c.id===x.categoryId)?.name||x.note||"",x.type)}/><View style={{flex:1}}><T>{x.note||x.type}</T><Muted>{x.date}</Muted></View><Text style={{color:color.ink,fontWeight:"600"}}>{money(x.amount)}</Text></View>)}
      {!tx.length&&<StateArt name="search-empty" title="Không có giao dịch" compact/>}</View>}
    </>}
  </Page>;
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
  return <Page title="Cài đặt" {...r}><Wrap>{(['Tài khoản','Danh mục','Nhãn','Định kỳ','Dữ liệu'] as const).map(x => <B key={x} label={x} icon={({"Tài khoản":"profile","Danh mục":"category","Nhãn":"tag","Định kỳ":"recurring","Dữ liệu":"backup"} as const)[x]} active={x === tab} go={() => {
        reset();
        t(x);
      }} />)}</Wrap>{tab === 'Tài khoản' && <><View style={{flexDirection:"row",alignItems:"center",gap:10}}><IconBadge name="profile" size={50} highlight/><View style={{flex:1}}><T>{me.displayName||"Tài khoản"}</T><Muted>{me.email}</Muted></View></View>{api.isDemo&&<Muted>Hồ sơ mẫu lưu tạm trên máy, khóa sinh trắc học và xóa tài khoản chỉ có ở tài khoản thật.</Muted>}<Field label="Tên hiển thị" value={name} set={n} /><Field label="Múi giờ" value={zone} set={z} /><B label="Lưu hồ sơ" active go={() => void r.act(() => api.patch('/me', {
        displayName: name.trim(),
        timezone: zone.trim()
      }))} />{onLogout && <B label="Đăng xuất" go={onLogout} />}{!api.isDemo&&<B label="Xóa tài khoản" go={() => confirm('Xóa tài khoản và toàn bộ dữ liệu?', () => void r.act(async () => {
        await api.del('/me');
        await api.clear();
        onLogout?.();
      }))} />}</>}
{tab === 'Danh mục' && <>{cats.map(x => <View key={x.id} style={{gap:6,paddingVertical:6}}><View style={{flexDirection:"row",alignItems:"center",gap:8}}><IconBadge name={categoryIcon(x.name,x.type,x.icon)}/><View style={{flex:1}}><T>{x.name}</T><Muted>{x.type === 'INCOME' ? 'Thu' : 'Chi'}{x.archived ? ' · Đã lưu trữ' : ''}</Muted></View></View><Wrap><B label="Đổi tên" go={() => {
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
          icon: categoryIcon(name,type)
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
{tab === 'Định kỳ' && <>{!rules.length && !r.busy && !r.error && <StateArt name="recurring-empty" title="Chưa có lịch định kỳ" compact/>}{rules.map(x => <View key={x.id}><T>{x.transaction.note || 'Giao dịch'} · {money(x.transaction.amount)}</T><T>{FREQ[x.frequency]} · {x.nextDate} · {x.active ? 'Đang chạy' : 'Tạm dừng'}</T><Wrap><B label="Đổi lịch" go={() => {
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
{tab === 'Dữ liệu' && api.isDemo&&<StateArt name="document-lock" title="Dữ liệu mẫu chỉ lưu tạm" description="Nhập/xuất tệp, sao lưu và khôi phục chỉ có trong tài khoản thật; DEMO không truy cập tệp cá nhân."/>}
{tab === 'Dữ liệu' && !api.isDemo && <><BackupControls api={api} onChanged={()=>{pv([]);rawSet('');void r.load();onChanged?.()}}/><T large>Giao dịch CSV</T><T>Xuất nội dung CSV qua bảng chia sẻ của điện thoại. Dữ liệu bao gồm ghi chú giao dịch; chỉ chia sẻ với người nhận đáng tin cậy.</T><B label="Chia sẻ CSV" go={() => void r.act(async () => {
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
