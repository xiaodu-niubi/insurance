import { DateField } from './DateField';
import { ArrowLeftOutlined, ArrowRightOutlined, CheckCircleOutlined, FileProtectOutlined, LockOutlined, PlusOutlined, SafetyCertificateOutlined, UserOutlined } from '@ant-design/icons';
import { Alert, Button, Checkbox, Empty, Form, Input, Modal, Radio, Result, Select, Skeleton, Steps, Tag } from 'antd';
import { useEffect, useRef, useState } from 'react';

import { CATEGORY_LABELS } from '../categoryLabels';
import type { Product } from '../types';
import { createMember, createOrder, createQuote, getProduct, listMembers, payOrder } from './api';
import type { Member, MemberInput, Order, Policy, Quote, QuoteInput } from './api';
import './checkout.css';

interface CheckoutPageProps {
  productId: number;
  onBack: () => void;
  onComplete: () => void;
  planItemId?: string;
  preferredMemberId?: number;
}

const RELATIONS = [
  { label: '本人', value: 'self' }, { label: '配偶', value: 'spouse' },
  { label: '子女', value: 'child' }, { label: '父母', value: 'parent' }, { label: '其他', value: 'other' },
];

function money(value: number | string) {
  return Number(value).toLocaleString('zh-CN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

function localDate() {
  const value = new Date();
  return `${value.getFullYear()}-${String(value.getMonth() + 1).padStart(2, '0')}-${String(value.getDate()).padStart(2, '0')}`;
}

export function CheckoutPage({ productId, onBack, onComplete, planItemId, preferredMemberId }: CheckoutPageProps) {
  const [product, setProduct] = useState<Product | null>(null);
  const [members, setMembers] = useState<Member[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);
  const [step, setStep] = useState(0);
  const [memberId, setMemberId] = useState<number>();
  const [coverage, setCoverage] = useState<QuoteInput['coverage_amount']>(300000);
  const [socialSecurity, setSocialSecurity] = useState(true);
  const [quote, setQuote] = useState<Quote | null>(null);
  const [health, setHealth] = useState<boolean | null>(null);
  const [accepted, setAccepted] = useState(false);
  const [holderName, setHolderName] = useState('');
  const [holderPhone, setHolderPhone] = useState('');
  const [order, setOrder] = useState<Order | null>(null);
  const [policy, setPolicy] = useState<Policy | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [memberOpen, setMemberOpen] = useState(false);
  const [memberBusy, setMemberBusy] = useState(false);
  const [memberError, setMemberError] = useState<string | null>(null);
  const [memberForm] = Form.useForm<MemberInput>();
  const [now, setNow] = useState(Date.now());
  const quoteVersion = useRef(0);
  const quoteInFlight = useRef(false);
  const mounted = useRef(true);

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      quoteVersion.current += 1;
    };
  }, []);

  useEffect(() => {
    let alive = true;
    setLoading(true);
    setLoadError(null);
    Promise.all([getProduct(productId), listMembers()])
      .then(([nextProduct, nextMembers]) => {
        if (!alive) return;
        setProduct(nextProduct);
        setMembers(nextMembers);
        setMemberId(nextMembers.find(member => member.id === preferredMemberId)?.id ?? nextMembers[0]?.id);
      })
      .catch((reason) => { if (alive) setLoadError(reason instanceof Error ? reason.message : '投保信息加载失败'); })
      .finally(() => { if (alive) setLoading(false); });
    return () => { alive = false; };
  }, [productId, reloadKey, preferredMemberId]);

  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 15000);
    return () => window.clearInterval(timer);
  }, []);

  const member = members.find((item) => item.id === memberId);
  const quoteExpired = !!quote && new Date(quote.expires_at).getTime() <= now;

  function invalidateQuote() {
    quoteVersion.current += 1;
    setQuote(null);
    setAccepted(false);
    setHealth(null);
    setError(null);
  }

  async function quotePremium(advance = true) {
    if (!memberId || busy || memberBusy || quoteInFlight.current) return;
    quoteInFlight.current = true;
    const version = ++quoteVersion.current;
    const input: QuoteInput = { product_id: productId, member_id: memberId, coverage_amount: coverage, has_social_security: socialSecurity };
    setBusy(true);
    setError(null);
    try {
      const nextQuote = await createQuote(input);
      if (!mounted.current || version !== quoteVersion.current) return;
      if (nextQuote.product_id !== input.product_id || nextQuote.member_id !== input.member_id || Number(nextQuote.coverage_amount) !== input.coverage_amount || nextQuote.has_social_security !== input.has_social_security) {
        throw new Error('报价与当前投保信息不一致，请重新试算');
      }
      setQuote(nextQuote);
      setNow(Date.now());
      if (advance) setStep(1);
    } catch (reason) {
      if (mounted.current && version === quoteVersion.current) setError(reason instanceof Error ? reason.message : '暂时无法试算，请重试');
    } finally {
      quoteInFlight.current = false;
      if (mounted.current) setBusy(false);
    }
  }

  function confirmDisclosure() {
    if (busy || !quote || quote.member_id !== memberId || quoteExpired) return;
    setError(null);
    if (health !== true || !accepted) {
      setError('请先完成健康确认并阅读投保须知');
      return;
    }
    if (holderName.trim().length < 1 || holderName.trim().length > 40) {
      setError('请填写 1–40 个字符的投保人姓名');
      return;
    }
    if (!/^1[3-9]\d{9}$/.test(holderPhone.trim())) {
      setError('请填写有效的 11 位手机号码');
      return;
    }
    setStep(2);
  }

  async function submitOrder() {
    if (!quote || busy || quoteExpired || quote.member_id !== memberId) return;
    setBusy(true);
    setError(null);
    try {
      const nextOrder = await createOrder({ quote_id: quote.id, holder_name: holderName.trim(), holder_phone: holderPhone.trim(), disclosure_accepted: accepted, health_confirmed: health === true, plan_item_id: planItemId });
      setOrder(nextOrder);
      setStep(3);
    } catch (reason) { setError(reason instanceof Error ? reason.message : '订单创建失败，请重试'); }
    finally { setBusy(false); }
  }

  async function simulatePayment() {
    if (!order || busy) return;
    setBusy(true);
    setError(null);
    try {
      const result = await payOrder(order.id);
      setOrder(result.order);
      setPolicy(result.policy);
    } catch (reason) { setError(reason instanceof Error ? reason.message : '模拟支付失败，请重试'); }
    finally { setBusy(false); }
  }

  async function addMember(values: MemberInput) {
    if (memberBusy || busy || quoteInFlight.current) return;
    setMemberBusy(true);
    setMemberError(null);
    try {
      const nextMember = await createMember({ ...values, name: values.name.trim() });
      setMembers((previous) => [...previous, nextMember]);
      setMemberId(nextMember.id);
      invalidateQuote();
      setMemberOpen(false);
      memberForm.resetFields();
    } catch (reason) { setMemberError(reason instanceof Error ? reason.message : '成员添加失败'); }
    finally { setMemberBusy(false); }
  }

  if (loading) return <div className="checkout-loading"><Skeleton active paragraph={{ rows: 8 }} /></div>;
  if (loadError || !product) return <div className="checkout-loading"><Alert type="error" showIcon message="暂时无法开始投保" description={loadError || '未找到该产品'} action={<Button onClick={() => setReloadKey((value) => value + 1)}>重试</Button>} /><Button className="checkout-back" onClick={onBack}>返回产品列表</Button></div>;

  return (
    <div className="checkout-page">
      <Button type="text" icon={<ArrowLeftOutlined />} onClick={onBack} disabled={busy || memberBusy} className="checkout-back">返回产品</Button>
      <div className="checkout-heading"><span>SELF-SERVICE APPLICATION</span><h1>为重要的人，添一份保障</h1><p>了解保障、如实告知，每一步都清楚安心。</p></div>
      <div className="checkout-demo-label"><FileProtectOutlined /><span>模拟投保体验 · 无真实扣款，生成的记录不具有保险效力</span></div>
      <div className="checkout-layout">
        <section className="checkout-main">
          <Steps size="small" current={policy ? 4 : step} items={[{ title: '被保人及方案' }, { title: '投保告知' }, { title: '确认订单' }, { title: '模拟支付' }]} />
          {error && <Alert className="checkout-alert" type="error" message={error} showIcon />}
          {quoteExpired && step > 0 && step < 3 && <Alert className="checkout-alert" type="warning" message="本次报价已过期，请刷新后继续" showIcon action={<Button loading={busy} onClick={() => void quotePremium(false)}>刷新报价</Button>} />}

          {policy ? (
            <Result status="success" title="模拟投保已完成" subTitle={<><p>已为 {policy.insured_name} 建立模拟保障记录。</p><p>模拟保单号：{policy.policy_number}</p><p>这是一份流程体验记录，不产生实际保险保障。</p></>} extra={<Button type="primary" size="large" onClick={onComplete}>前往我的保单 <ArrowRightOutlined /></Button>} />
          ) : step === 0 ? (
            <div className="checkout-step">
              <div className="checkout-step-title"><span>01</span><div><h2>这份保障，为谁准备？</h2><p>选择被保险人，并设置本次模拟保障方案。</p></div></div>
              <div className="checkout-field-label">被保险人 <Button type="link" disabled={busy || memberBusy} icon={<PlusOutlined />} onClick={() => { setMemberError(null); setMemberOpen(true); }}>添加成员</Button></div>
              {members.length ? <div className="checkout-member-grid">{members.map((item) => <button type="button" key={item.id} disabled={busy || memberBusy} className={`checkout-member ${memberId === item.id ? 'is-selected' : ''}`} onClick={() => { setMemberId(item.id); invalidateQuote(); }} aria-pressed={memberId === item.id}><span className="checkout-member__avatar"><UserOutlined /></span><span><strong>{item.name}</strong><small>{RELATIONS.find((relation) => relation.value === item.relation)?.label} · {item.birth_date}</small></span>{memberId === item.id && <CheckCircleOutlined />}</button>)}</div> : <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="先添加一位被保险人，开始保费试算"><Button disabled={busy || memberBusy} onClick={() => setMemberOpen(true)} icon={<PlusOutlined />}>添加家庭成员</Button></Empty>}
              <div className="checkout-field-label">模拟保额</div>
              <Radio.Group disabled={busy || memberBusy} className="checkout-coverage" value={coverage} onChange={(event) => { setCoverage(event.target.value); invalidateQuote(); }} optionType="button" buttonStyle="solid" options={[{ label: '10 万', value: 100000 }, { label: '30 万', value: 300000 }, { label: '50 万', value: 500000 }, { label: '100 万', value: 1000000 }]} />
              <div className="checkout-field-label">是否有基本医保</div>
              <Radio.Group disabled={busy || memberBusy} value={socialSecurity} onChange={(event) => { setSocialSecurity(event.target.value); invalidateQuote(); }} options={[{ label: '有医保', value: true }, { label: '无医保', value: false }]} />
              <div className="checkout-explainer"><FileProtectOutlined /><p>当前提供统一的模拟保额和一年保障期限，仅用于体验投保流程。实际可选保额、缴费方式和保障期限，以承保公司为准。</p></div>
              <div className="checkout-step-actions"><Button type="primary" size="large" icon={<ArrowRightOutlined />} iconPosition="end" disabled={!memberId || memberBusy} loading={busy} onClick={() => void quotePremium()}>获取模拟报价</Button></div>
            </div>
          ) : step === 1 ? (
            <div className="checkout-step">
              <div className="checkout-step-title"><span>02</span><div><h2>如实告知，保障更安心</h2><p>请确认投保人信息，并仔细阅读以下内容。</p></div></div>
              <div className="checkout-holder-fields"><div><label htmlFor="holder-name">投保人姓名</label><Input disabled={busy} id="holder-name" value={holderName} onChange={(event) => setHolderName(event.target.value)} maxLength={40} size="large" placeholder="请输入投保人姓名" autoComplete="name" /></div><div><label htmlFor="holder-phone">联系手机</label><Input disabled={busy} id="holder-phone" value={holderPhone} onChange={(event) => setHolderPhone(event.target.value)} maxLength={11} size="large" placeholder="11 位手机号码" inputMode="tel" autoComplete="tel" /></div></div>
              <div className="checkout-disclosure"><h3>投保须知</h3><ol><li>请确认被保险人年龄及职业符合产品的投保要求。</li><li>保障责任、责任免除、等待期和续保条件，以完整保险条款为准。</li><li>当前试算与支付均为模拟；正式投保须完成保险公司核保、实名认证及合同确认。</li></ol><Checkbox disabled={busy} checked={accepted} onChange={(event) => setAccepted(event.target.checked)}>我已阅读以上说明，了解本次操作为模拟投保。</Checkbox></div>
              <div className="checkout-health"><h3>健康告知确认</h3><p>以下为通用演示确认，不能替代保险公司的完整健康问卷。若存在健康异常、既往病史，或对投保条件不确定，请先向承保公司核实。</p><Radio.Group disabled={busy} value={health} onChange={(event) => setHealth(event.target.value)}><Radio value={true}>已核实投保条件，确认符合要求</Radio><Radio value={false}>有健康异常，或尚不确定是否符合</Radio></Radio.Group>{health === false && <Alert type="warning" showIcon message="请先完成专业核保咨询" description="当前情况暂不能继续自助投保。请联系承保公司核实健康告知和可承保范围后，再继续办理。" />}</div>
              <div className="checkout-step-actions"><Button size="large" disabled={busy} onClick={() => { setStep(0); setError(null); }}>上一步</Button><Button type="primary" size="large" disabled={busy || health !== true || !accepted || quoteExpired} onClick={confirmDisclosure}>核对订单 <ArrowRightOutlined /></Button></div>
            </div>
          ) : step === 2 ? (
            <div className="checkout-step">
              <div className="checkout-step-title"><span>03</span><div><h2>再核对一次，安心更进一步</h2><p>确认信息无误后，创建模拟投保订单。</p></div></div>
              <dl className="checkout-review"><div><dt>投保产品</dt><dd>{product.name}</dd></div><div><dt>承保公司</dt><dd>{product.insurer}</dd></div><div><dt>被保险人</dt><dd>{quote?.insured_name || '—'}</dd></div><div><dt>投保人</dt><dd>{holderName}</dd></div><div><dt>联系电话</dt><dd>{holderPhone}</dd></div><div><dt>模拟保额</dt><dd>{Number(quote?.coverage_amount || coverage).toLocaleString('zh-CN')} 元</dd></div><div><dt>基本医保</dt><dd>{quote?.has_social_security ? '有' : '无'}</dd></div><div><dt>模拟保障期限</dt><dd>一年（实际以保险合同为准）</dd></div><div><dt>模拟年缴保费</dt><dd className="checkout-review__price">¥ {money(quote?.premium_amount || 0)}</dd></div></dl>
              <p className="checkout-muted">报价有效至 {quote ? new Date(quote.expires_at).toLocaleString('zh-CN', { hour12: false }) : '—'}。模拟价格不代表保险公司的正式报价。</p>
              <div className="checkout-step-actions"><Button size="large" disabled={busy} onClick={() => { setStep(1); setError(null); }}>修改信息</Button><Button type="primary" size="large" disabled={quoteExpired} loading={busy} onClick={() => void submitOrder()}>确认并创建订单 <ArrowRightOutlined /></Button></div>
            </div>
          ) : (
            <div className="checkout-step checkout-payment">
              <span className="checkout-payment__icon"><LockOutlined /></span><h2>订单已创建</h2><p>完成模拟支付，查看你的模拟保单。</p><span className="checkout-muted">订单编号：{order?.order_number}</span><strong className="checkout-payment__amount"><small>¥</small>{money(order?.premium_amount || 0)}</strong><Alert type="info" showIcon message="本次操作不会扣款" description="点击后将生成一份模拟保单，供你体验保单管理、续保提醒与理赔报案流程。" /><div className="checkout-step-actions"><Button size="large" disabled={busy} onClick={onComplete}>稍后处理</Button><Button type="primary" size="large" loading={busy} onClick={() => void simulatePayment()}>确认模拟支付</Button></div>
            </div>
          )}
        </section>

        <aside className="checkout-summary"><span className="checkout-summary__eyebrow">YOUR PROTECTION</span><SafetyCertificateOutlined className="checkout-summary__icon" /><Tag>{CATEGORY_LABELS[product.category]}</Tag><h2>{product.name}</h2><p>{product.insurer}</p><div className="checkout-summary__divider" /><ul>{product.highlights.slice(0, 3).map((highlight) => <li key={highlight}><CheckCircleOutlined />{highlight}</li>)}</ul><div className="checkout-summary__fact"><span>适合人群</span><strong>{product.target_group}</strong></div><div className="checkout-summary__fact"><span>被保险人</span><strong>{quote?.insured_name || member?.name || '待选择'}</strong></div><div className="checkout-summary__price"><span>{quote ? '模拟年缴保费' : '参考年缴保费'}</span><strong><small>¥</small>{money(quote?.premium_amount ?? product.min_premium)}{!quote && <em>起</em>}</strong></div><small className="checkout-summary__note">一份清晰的保障，从充分了解开始。</small></aside>
      </div>

      <Modal title="添加家庭成员" open={memberOpen} onCancel={() => { if (!memberBusy) setMemberOpen(false); }} footer={null} forceRender>
        <p className="checkout-muted">仅需填写基本信息，用于匹配投保年龄和保费试算。</p>
        {memberError && <Alert type="error" showIcon message={memberError} />}
        <Form form={memberForm} layout="vertical" onFinish={addMember} initialValues={{ relation: 'self', gender: 'male' }} requiredMark={false} disabled={memberBusy || busy}>
          <Form.Item name="name" label="姓名" rules={[{ required: true, whitespace: true, message: '请输入姓名' }, { min: 1, max: 40, message: '姓名需为 1–40 个字符' }]}><Input placeholder="请输入成员姓名" /></Form.Item>
          <Form.Item name="relation" label="与我的关系" rules={[{ required: true }]}><Select options={RELATIONS} /></Form.Item>
          <Form.Item name="birth_date" label="出生日期" rules={[{ required: true, message: '请选择出生日期' }, { validator: (_, value: string) => !value || (value >= '1900-01-01' && value <= localDate()) ? Promise.resolve() : Promise.reject(new Error('请填写 1900 年至今天之间的日期')) }]}><DateField min="1900-01-01" max={localDate()} /></Form.Item>
          <Form.Item name="gender" label="性别" rules={[{ required: true }]}><Radio.Group options={[{ label: '男', value: 'male' }, { label: '女', value: 'female' }]} /></Form.Item>
          <Button type="primary" htmlType="submit" loading={memberBusy} block size="large">保存并选择</Button>
        </Form>
      </Modal>
    </div>
  );
}




