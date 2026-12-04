import { ArrowRightOutlined, BellOutlined, CheckCircleOutlined, ClockCircleOutlined, DownloadOutlined, FileProtectOutlined, FileTextOutlined, SearchOutlined, WalletOutlined } from '@ant-design/icons';
import { Alert, Button, Drawer, Input, Modal, Popconfirm, Segmented, Select, Switch, Tag, message } from 'antd';
import { useEffect, useMemo, useState } from 'react';
import { CATEGORY_LABELS } from '../categoryLabels';
import * as business from './api';
import { ServiceEmpty, ServiceError, ServiceFootnote, ServiceHeading, ServiceLoading, type ServicePageProps } from './ServiceUI';
import { dateText, errorText, money } from './serviceFormatting';

type Policy = Awaited<ReturnType<typeof business.listPolicies>>[number];
type Order = Awaited<ReturnType<typeof business.listOrders>>[number];
const ORDER_LABELS: Record<string, string> = { pending_payment: '待模拟支付', paid: '已生成模拟保单', cancelled: '已取消' };

function remainingDays(policy: Policy) {
  return Math.max(0, Math.ceil((new Date(policy.expires_at).getTime() - Date.now()) / 86400000));
}

export function PoliciesPage({ onBrowse }: ServicePageProps) {
  const [policies, setPolicies] = useState<Policy[]>([]);
  const [orders, setOrders] = useState<Order[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [revision, setRevision] = useState(0);
  const [tab, setTab] = useState<'policies' | 'orders'>('policies');
  const [query, setQuery] = useState('');
  const [status, setStatus] = useState('all');
  const [selected, setSelected] = useState<Policy | null>(null);
  const [payingOrder, setPayingOrder] = useState<Order | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [actionError, setActionError] = useState('');
  const [messageApi, contextHolder] = message.useMessage();

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError('');
    Promise.all([business.listPolicies(), business.listOrders()]).then(([nextPolicies, nextOrders]) => { if (active) { setPolicies(nextPolicies); setOrders(nextOrders); } }).catch((reason) => { if (active) setError(errorText(reason)); }).finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [revision]);

  const activePolicies = policies.filter((policy) => policy.status === 'active');
  const duePolicies = activePolicies.filter((policy) => remainingDays(policy) <= 30);
  const filteredPolicies = useMemo(() => policies.filter((policy) => {
    const text = `${policy.product_name} ${policy.insured_name} ${policy.policy_number}`.toLocaleLowerCase();
    return text.includes(query.trim().toLocaleLowerCase()) && (status === 'all' || policy.status === status || (status === 'due' && policy.status === 'active' && remainingDays(policy) <= 30));
  }), [policies, query, status]);
  const filteredOrders = useMemo(() => orders.filter((order) => `${order.product_name} ${order.insured_name} ${order.order_number}`.toLocaleLowerCase().includes(query.trim().toLocaleLowerCase()) && (status === 'all' || order.status === status)), [orders, query, status]);

  function changeTab(next: 'policies' | 'orders') { setTab(next); setStatus('all'); setQuery(''); }

  async function pay() {
    if (!payingOrder) return;
    setBusy(payingOrder.id);
    setActionError('');
    try {
      const result = await business.payOrder(payingOrder.id);
      setPayingOrder(null);
      setSelected(result.policy);
      setTab('policies');
      setStatus('all');
      setRevision((value) => value + 1);
      void messageApi.success('模拟支付完成，已生成模拟保单');
    } catch (reason) { setActionError(errorText(reason)); }
    finally { setBusy(null); }
  }

  async function cancelOrder(order: Order) {
    setBusy(order.id);
    try {
      const updated = await business.cancelOrder(order.id);
      setOrders((current) => current.map((item) => item.id === updated.id ? updated : item));
      void messageApi.success('订单已取消');
    } catch (reason) { void messageApi.error(errorText(reason)); }
    finally { setBusy(null); }
  }

  async function reminder(policy: Policy, checked: boolean) {
    setBusy(policy.id);
    try {
      const updated = await business.updatePolicy(policy.id, { renewal_reminder: checked });
      setPolicies((current) => current.map((item) => item.id === updated.id ? updated : item));
      if (selected?.id === policy.id) setSelected(updated);
      void messageApi.success(checked ? '已开启站内到期提醒' : '已关闭站内到期提醒');
    } catch (reason) { void messageApi.error(errorText(reason)); }
    finally { setBusy(null); }
  }

  async function download(policy: Policy) {
    setBusy(policy.id);
    try { await business.downloadPolicy(policy.id); }
    catch (reason) { void messageApi.error(errorText(reason)); }
    finally { setBusy(null); }
  }

  return <section className="service-page">
    {contextHolder}
    <ServiceHeading eyebrow="MY INSURANCE" title="每一份保障，都心中有数" description="在这里查看订单、管理模拟保单，让家人的保障清晰可见。" action={<Button size="large" icon={<ArrowRightOutlined />} onClick={onBrowse}>发现更多保障</Button>} />
    <div className="service-metrics">
      <div className="service-metric"><span className="service-metric__icon"><FileProtectOutlined /></span><div><span>有效模拟保单</span><strong>{activePolicies.length}<small> 份</small></strong></div></div>
      <div className="service-metric"><span className="service-metric__icon service-metric__icon--sand"><WalletOutlined /></span><div><span>有效保单年保费合计</span><strong><small>¥ </small>{money(activePolicies.reduce((sum, policy) => sum + Number(policy.premium_amount), 0))}</strong></div></div>
      <div className="service-metric"><span className="service-metric__icon service-metric__icon--blue"><ClockCircleOutlined /></span><div><span>未来 30 天内到期</span><strong>{duePolicies.length}<small> 份</small></strong></div></div>
    </div>
    {duePolicies.some((policy) => policy.renewal_reminder) && <div className="service-renewal-banner"><BellOutlined /><div><strong>有保单即将到期</strong><p>{duePolicies.filter((policy) => policy.renewal_reminder).map((policy) => policy.insured_name).join('、')}的保障即将到期。重新投保需以届时产品规则及承保结果为准。</p></div><Button onClick={() => { setTab('policies'); setStatus('due'); }}>查看保单</Button></div>}
    <div className="service-workspace">
      <div className="service-list-toolbar"><Segmented value={tab} size="large" onChange={changeTab} options={[{ value: 'policies', label: `我的保单 ${policies.length}` }, { value: 'orders', label: `投保订单 ${orders.length}` }]} /><span className="service-demo-label">模拟业务环境</span></div>
      <div className="service-filters"><Input allowClear prefix={<SearchOutlined />} placeholder={tab === 'policies' ? '搜索产品、被保险人或保单号' : '搜索产品、被保险人或订单号'} value={query} onChange={(event) => setQuery(event.target.value)} aria-label="搜索保单或订单" /><Select value={status} onChange={setStatus} aria-label="按状态筛选" options={tab === 'policies' ? [{ value: 'all', label: '全部状态' }, { value: 'active', label: '保障中' }, { value: 'due', label: '30 天内到期' }, { value: 'expired', label: '已到期' }] : [{ value: 'all', label: '全部状态' }, ...Object.entries(ORDER_LABELS).map(([value, label]) => ({ value, label }))]} /></div>
      {error ? <ServiceError error={error} onRetry={() => setRevision((value) => value + 1)} /> : loading ? <ServiceLoading /> : tab === 'policies' ? filteredPolicies.length ? <div className="service-policy-list">{filteredPolicies.map((policy) => <article className="service-policy-card" key={policy.id}>
        <div className="service-policy-card__head"><span className="service-insurer"><SafetyPolicyIcon />{policy.insurer}</span><span className={`service-state service-state--${policy.status === 'active' ? 'green' : 'gray'}`}>{policy.status === 'active' ? '保障中 · 模拟' : '已到期 · 模拟'}</span></div>
        <div className="service-policy-card__body"><div className="service-policy-title"><span className="service-pill">{CATEGORY_LABELS[policy.category]}</span><h3>{policy.product_name}</h3><p>保单号 {policy.policy_number}</p></div><div className="service-policy-price"><span>年保费</span><strong><small>¥</small>{money(policy.premium_amount)}</strong></div></div>
        <div className="service-policy-info"><div><span>被保险人</span><b>{policy.insured_name}</b></div><div><span>参考保额</span><b>¥{money(policy.coverage_amount)}</b></div><div><span>保障期限</span><b>{dateText(policy.effective_at)} — {dateText(policy.expires_at)}</b></div></div>
        <div className="service-policy-card__footer"><span><CheckCircleOutlined /> 模拟记录，不构成保险合同</span><div>{policy.status === 'active' && remainingDays(policy) <= 30 && <Button type="text" onClick={onBrowse}>了解重新投保</Button>}<Button onClick={() => setSelected(policy)}>查看保单 <ArrowRightOutlined /></Button></div></div>
      </article>)}</div> : <ServiceEmpty title={policies.length ? '没有符合条件的保单' : '安心，从第一份保障开始'} description={policies.length ? '试试其他关键词，或切换筛选条件。' : '完成自助投保与模拟支付后，保单会出现在这里。'} action={<Button type="primary" onClick={policies.length ? () => { setQuery(''); setStatus('all'); } : onBrowse}>{policies.length ? '清除筛选' : '去选一份保障'}</Button>} /> : filteredOrders.length ? <div className="service-policy-list">{filteredOrders.map((order) => <article className="service-policy-card" key={order.id}>
        <div className="service-policy-card__head"><span className="service-order-number"><FileTextOutlined /> {order.order_number}</span><span className={`service-state service-state--${order.status === 'pending_payment' ? 'amber' : order.status === 'paid' ? 'green' : 'gray'}`}>{ORDER_LABELS[order.status]}</span></div>
        <div className="service-policy-card__body"><div className="service-policy-title"><h3>{order.product_name}</h3><p>{order.insurer} · 被保险人 {order.insured_name}</p></div><div className="service-policy-price"><span>订单金额</span><strong><small>¥</small>{money(order.premium_amount)}</strong></div></div>
        <div className="service-policy-card__footer"><span>创建于 {dateText(order.created_at)}</span><div>{order.status === 'pending_payment' ? <><Popconfirm title="确认取消这份订单？" description="取消后需重新进行投保申请。" okText="取消订单" cancelText="保留订单" onConfirm={() => cancelOrder(order)}><Button loading={busy === order.id}>取消订单</Button></Popconfirm><Button type="primary" onClick={() => { setActionError(''); setPayingOrder(order); }}>模拟支付</Button></> : order.status === 'paid' ? <Button onClick={() => { const policy = policies.find((item) => item.id === order.policy_id); if (policy) setSelected(policy); else { changeTab('policies'); } }}>查看模拟保单</Button> : <Button type="text" onClick={onBrowse}>重新选购 <ArrowRightOutlined /></Button>}</div></div>
      </article>)}</div> : <ServiceEmpty title={orders.length ? '没有符合条件的订单' : '还没有投保订单'} description={orders.length ? '试试其他关键词，或切换筛选条件。' : '选择产品并完成自助投保，随时回来查看处理进度。'} action={<Button type="primary" onClick={orders.length ? () => { setQuery(''); setStatus('all'); } : onBrowse}>{orders.length ? '清除筛选' : '浏览保险产品'}</Button>} />}
    </div>
    <div className="service-note"><FileProtectOutlined /><p>当前为模拟投保服务，不收取实际保费、不提供真实保险保障。正式保单及责任以保险公司审核和保险合同为准。</p></div>
    <ServiceFootnote onBrowse={onBrowse} />
    <Drawer open={!!selected} onClose={() => setSelected(null)} title="保单详情" width={540} className="service-detail-drawer">
      {selected && <><Tag color="gold">模拟保单 · 非正式保险合同</Tag><h2 className="service-drawer-title">{selected.product_name}</h2><p className="service-modal-intro">{selected.insurer}</p><dl className="service-detail-grid"><div><dt>保单号</dt><dd>{selected.policy_number}</dd></div><div><dt>保单状态</dt><dd>{selected.status === 'active' ? '模拟保障中' : '模拟保障已到期'}</dd></div><div><dt>投保人</dt><dd>{selected.holder_name}</dd></div><div><dt>被保险人</dt><dd>{selected.insured_name}</dd></div><div><dt>年缴保费</dt><dd>¥{money(selected.premium_amount)}</dd></div><div><dt>参考保额</dt><dd>¥{money(selected.coverage_amount)}</dd></div><div><dt>生效日期</dt><dd>{dateText(selected.effective_at)}</dd></div><div><dt>到期日期</dt><dd>{dateText(selected.expires_at)}</dd></div></dl><div className="service-reminder-setting"><div><strong><BellOutlined /> 站内到期提醒</strong><p>到期前 30 天在本页显示提示，不发送短信或邮件。</p></div><Switch checked={selected.renewal_reminder} onChange={(checked) => reminder(selected, checked)} loading={busy === selected.id} aria-label="站内到期提醒" /></div><Alert type="info" showIcon message="请保留投保资料" description="下载的文件仅包含本次模拟投保的信息，用于流程记录，不可用于实际索赔。" /><Button block size="large" className="service-download" icon={<DownloadOutlined />} loading={busy === selected.id} onClick={() => download(selected)}>下载模拟保单记录</Button></>}
    </Drawer>
    <Modal open={!!payingOrder} title="确认模拟支付" onCancel={() => { if (!busy) setPayingOrder(null); }} footer={<><Button onClick={() => setPayingOrder(null)} disabled={!!busy}>稍后处理</Button><Button type="primary" loading={!!busy} onClick={pay}>确认模拟支付</Button></>}>
      {payingOrder && <><p>{payingOrder.product_name}</p><div className="service-payment-amount">¥{money(payingOrder.premium_amount)}</div><Alert type="info" showIcon message="本操作不会扣款" description="完成后生成一份模拟保单，供你体验保单管理和理赔报案。它不具有法律效力，也不提供保险保障。" />{actionError && <Alert className="service-error" type="error" message={actionError} />}</>}
    </Modal>
  </section>;
}

function SafetyPolicyIcon() { return <FileProtectOutlined />; }
