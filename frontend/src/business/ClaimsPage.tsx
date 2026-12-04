import { DateField } from './DateField';
import { ArrowRightOutlined, CheckCircleOutlined, FileDoneOutlined, FileTextOutlined, PhoneOutlined, PlusOutlined, SearchOutlined } from '@ant-design/icons';
import { Alert, Button, Drawer, Form, Input, InputNumber, Modal, Select, Tag, Timeline, message } from 'antd';
import { useEffect, useMemo, useRef, useState } from 'react';
import { CATEGORY_LABELS } from '../categoryLabels';
import type { InsuranceCategory } from '../types';
import * as business from './api';
import { ServiceEmpty, ServiceError, ServiceFootnote, ServiceHeading, ServiceLoading, type ServicePageProps } from './ServiceUI';
import { dateText, errorText, localToday, money } from './serviceFormatting';

type Claim = Awaited<ReturnType<typeof business.listClaims>>[number];
type Policy = Awaited<ReturnType<typeof business.listPolicies>>[number];
type ClaimInput = { policy_id: string; claim_type: InsuranceCategory; amount: number; incident_date: string; description: string; contact_phone: string };

const MATERIALS: Record<InsuranceCategory, string[]> = {
  medical: ['身份证明与保单信息', '门诊病历、出院小结及诊断证明', '医疗费用发票、费用明细及医保结算单'],
  accident: ['身份证明与保单信息', '事故经过说明及相关证明', '病历、诊断证明与医疗费用凭证'],
  critical_illness: ['身份证明与保单信息', '确诊病历、诊断证明及检查报告', '病理报告及保险公司要求的其他材料'],
  life: ['申请人及被保险人身份证明', '保险合同约定的保险事故证明', '受益人身份证明及关系证明'],
};

export function ClaimsPage({ onBrowse }: ServicePageProps) {
  const [claims, setClaims] = useState<Claim[]>([]);
  const [policies, setPolicies] = useState<Policy[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [revision, setRevision] = useState(0);
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState<InsuranceCategory | 'all'>('all');
  const [open, setOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState('');
  const [selected, setSelected] = useState<Claim | null>(null);
  const [form] = Form.useForm<ClaimInput>();
  const policyId = Form.useWatch('policy_id', form);
  const selectedPolicy = policies.find((policy) => policy.id === policyId);
  const submitLock = useRef(false);
  const submission = useRef({ key: '', payload: '' });
  const [messageApi, contextHolder] = message.useMessage();

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError('');
    Promise.all([business.listClaims(), business.listPolicies()]).then(([nextClaims, nextPolicies]) => { if (active) { setClaims(nextClaims); setPolicies(nextPolicies); } }).catch((reason) => { if (active) setError(errorText(reason)); }).finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [revision]);

  const filtered = useMemo(() => claims.filter((claim) => `${claim.product_name} ${claim.insured_name} ${claim.claim_number}`.toLocaleLowerCase().includes(query.trim().toLocaleLowerCase()) && (category === 'all' || claim.claim_type === category)), [claims, query, category]);

  function startClaim() {
    form.resetFields();
    setFormError('');
    submission.current = { key: crypto.randomUUID(), payload: '' };
    if (policies.length === 1) form.setFieldsValue({ policy_id: policies[0].id, claim_type: policies[0].category });
    setOpen(true);
  }

  async function submit(values: ClaimInput) {
    if (submitLock.current) return;
    submitLock.current = true;
    setSaving(true);
    setFormError('');
    try {
      const input = { ...values, description: values.description.trim(), contact_phone: values.contact_phone.trim() };
      const payload = JSON.stringify(input);
      if (submission.current.payload && submission.current.payload !== payload) submission.current.key = crypto.randomUUID();
      submission.current.payload = payload;
      const claim = await business.createClaim(input, submission.current.key);
      setClaims((current) => [claim, ...current.filter(item => item.id !== claim.id)]);
      setSelected(claim);
      setOpen(false);
      void messageApi.success('报案已登记，可查看材料清单');
    } catch (reason) { setFormError(errorText(reason)); }
    finally { submitLock.current = false; setSaving(false); }
  }

  return <section className="service-page">
    {contextHolder}
    <ServiceHeading eyebrow="CLAIMS SERVICE" title="需要的时候，有序应对" description="登记出险信息、查看材料清单，每一步都清楚明白。" action={<Button type="primary" size="large" icon={<PlusOutlined />} disabled={loading || !!error} onClick={startClaim}>理赔报案</Button>} />
    <div className="service-claim-guide">
      <div><span className="service-guide-number">01</span><div><strong>登记出险信息</strong><p>选择保单，说明事故经过</p></div><ArrowRightOutlined /></div>
      <div><span className="service-guide-number">02</span><div><strong>准备申请材料</strong><p>按清单整理证明与单据</p></div><ArrowRightOutlined /></div>
      <div><span className="service-guide-number">03</span><div><strong>联系承保公司</strong><p>正式申请以保险公司受理为准</p></div><CheckCircleOutlined /></div>
    </div>
    <div className="service-workspace">
      <div className="service-section-title"><h2>我的报案 <span>{claims.length}</span></h2><span className="service-demo-label">模拟报案记录</span></div>
      <div className="service-filters"><Input allowClear prefix={<SearchOutlined />} placeholder="搜索产品、被保险人或报案号" aria-label="搜索报案" value={query} onChange={(event) => setQuery(event.target.value)} /><Select value={category} onChange={setCategory} aria-label="按报案类型筛选" options={[{ value: 'all', label: '全部报案类型' }, ...Object.entries(CATEGORY_LABELS).map(([value, label]) => ({ value, label }))]} /></div>
      {error ? <ServiceError error={error} onRetry={() => setRevision((value) => value + 1)} /> : loading ? <ServiceLoading /> : filtered.length ? <div className="service-policy-list">{filtered.map((claim) => <article key={claim.id} className="service-policy-card service-claim-card">
        <div className="service-policy-card__head"><span className="service-order-number"><FileTextOutlined /> {claim.claim_number}</span><span className="service-state service-state--amber">已登记</span></div>
        <div className="service-policy-card__body"><div className="service-policy-title"><span className="service-pill">{CATEGORY_LABELS[claim.claim_type]}</span><h3>{claim.product_name}</h3><p>被保险人 {claim.insured_name} · 出险日期 {dateText(`${claim.incident_date}T00:00:00`)}</p></div><div className="service-policy-price"><span>申请金额</span><strong><small>¥</small>{money(claim.amount)}</strong></div></div>
        <p className="service-claim-description">{claim.description}</p>
        <div className="service-policy-card__footer"><span>登记于 {dateText(claim.submitted_at)} · 尚未提交保险公司</span><Button onClick={() => setSelected(claim)}>查看报案与材料 <ArrowRightOutlined /></Button></div>
      </article>)}</div> : <ServiceEmpty icon={<FileDoneOutlined />} title={claims.length ? '没有符合条件的报案' : '还没有报案记录'} description={claims.length ? '试试其他关键词，或查看全部报案类型。' : '有需要时，选择保单即可登记出险情况，我们会为你整理材料清单。'} action={<Button type="primary" onClick={claims.length ? () => { setQuery(''); setCategory('all'); } : startClaim}>{claims.length ? '清除筛选' : '登记一份报案'}</Button>} />}
    </div>
    <div className="service-claims-help"><div><PhoneOutlined /><h3>正式理赔，需要哪些信息？</h3><p>请妥善保存原始医疗单据和事故证明，及时联系保单所载保险公司。具体时效、材料要求和赔付结果由承保公司按合同审核。</p></div><div><FileTextOutlined /><h3>这里的报案会如何处理？</h3><p>当前系统保存模拟报案及材料清单，未连接保险公司理赔接口，不接收材料文件，也不会自动审核或承诺赔付。</p></div></div>
    <ServiceFootnote onBrowse={onBrowse} />
    <Modal open={open} title="登记理赔报案" width={620} onCancel={() => { if (!saving) setOpen(false); }} footer={null} forceRender>
      {!policies.length ? <ServiceEmpty title="暂时没有可报案的保单" description="完成自助投保和模拟支付，生成有效模拟保单后即可体验报案流程。" action={<Button type="primary" onClick={() => { setOpen(false); onBrowse(); }}>去了解保险产品</Button>} /> : <>
        <p className="service-modal-intro">请如实填写信息。保单已到期仍可登记保障期内发生的事故；此次仅保存模拟报案，不会向保险公司提交。</p>
        {formError && <Alert className="service-error" type="error" showIcon message={formError} />}
        <Form form={form} layout="vertical" requiredMark={false} onFinish={submit} disabled={saving}>
          <Form.Item name="policy_id" label="选择保单" rules={[{ required: true, message: '请选择出险对应的保单' }]}><Select size="large" placeholder="选择出险对应的保单" options={policies.map((policy) => ({ value: policy.id, label: `${policy.insured_name} · ${policy.product_name} · ${policy.policy_number.slice(-8)}` }))} onChange={(id) => { const policy = policies.find((item) => item.id === id); form.setFieldsValue({ claim_type: policy?.category, incident_date: undefined }); }} /></Form.Item>
          <div className="service-form-columns"><Form.Item name="claim_type" label="报案类型" rules={[{ required: true, message: '请先选择保单' }]}><Select size="large" placeholder="根据保单类型选择" disabled={saving || !selectedPolicy} options={selectedPolicy ? [{ value: selectedPolicy.category, label: CATEGORY_LABELS[selectedPolicy.category] }] : []} /></Form.Item><Form.Item name="incident_date" label="出险日期" rules={[{ required: true, message: '请选择出险日期' }, { validator: (_, value: string) => !value || (value <= localToday() && (!selectedPolicy || (value >= selectedPolicy.effective_at.slice(0, 10) && value <= selectedPolicy.expires_at.slice(0, 10)))) ? Promise.resolve() : Promise.reject(new Error('出险日期须在保障期内，且不能晚于今天')) }]}><DateField size="large" min={selectedPolicy?.effective_at.slice(0, 10)} max={selectedPolicy && selectedPolicy.expires_at.slice(0, 10) < localToday() ? selectedPolicy.expires_at.slice(0, 10) : localToday()} /></Form.Item></div>
          <div className="service-form-columns"><Form.Item name="amount" label="申请金额（元）" rules={[{ required: true, message: '请输入申请金额' }, { type: 'number', min: 0.01, message: '申请金额须大于 0' }, { validator: (_, value: number) => !value || !selectedPolicy || value <= Number(selectedPolicy.coverage_amount) ? Promise.resolve() : Promise.reject(new Error('申请金额不能超过当前保单的参考保额')) }]}><InputNumber size="large" min={0.01} precision={2} max={selectedPolicy ? Number(selectedPolicy.coverage_amount) : 100000000} placeholder="填写实际申请金额" style={{ width: '100%' }} /></Form.Item><Form.Item name="contact_phone" label="联系手机" rules={[{ required: true, message: '请输入联系手机' }, { pattern: /^1[3-9]\d{9}$/, message: '请输入有效的 11 位手机号' }]}><Input size="large" inputMode="tel" placeholder="便于后续补充信息" maxLength={11} /></Form.Item></div>
          <Form.Item name="description" label="出险经过" rules={[{ required: true, whitespace: true, message: '请描述出险经过' }, { min: 10, max: 2000, message: '请填写 10 至 2000 个字符的事故说明' }]}><Input.TextArea rows={4} showCount maxLength={2000} placeholder="请简要说明出险时间、地点、经过及诊疗情况。" /></Form.Item>
          {selectedPolicy && <div className="service-material-preview"><strong>建议提前准备</strong><ul>{MATERIALS[selectedPolicy.category].map((item) => <li key={item}>{item}</li>)}</ul><span>材料无需在此上传，正式申请时请按承保公司要求提供。</span></div>}
          <div className="service-modal-actions"><Button disabled={saving} onClick={() => setOpen(false)}>暂不登记</Button><Button type="primary" htmlType="submit" loading={saving}>提交模拟报案</Button></div>
        </Form>
      </>}
    </Modal>
    <Drawer open={!!selected} onClose={() => setSelected(null)} title="报案详情" width={560} className="service-detail-drawer">
      {selected && <><Tag color="gold">模拟报案 · 已登记</Tag><h2 className="service-drawer-title">{selected.product_name}</h2><p className="service-modal-intro">{selected.claim_number}</p><dl className="service-detail-grid"><div><dt>被保险人</dt><dd>{selected.insured_name}</dd></div><div><dt>报案类型</dt><dd>{CATEGORY_LABELS[selected.claim_type]}</dd></div><div><dt>出险日期</dt><dd>{dateText(`${selected.incident_date}T00:00:00`)}</dd></div><div><dt>申请金额</dt><dd>¥{money(selected.amount)}</dd></div><div><dt>联系手机</dt><dd>{selected.contact_phone}</dd></div><div><dt>出险经过</dt><dd className="service-description-full">{selected.description}</dd></div></dl><h3 className="service-detail-subtitle">登记进度</h3><Timeline items={selected.timeline.map((item) => ({ color: '#36745f', children: <div><strong>{item.title}</strong><p className="service-timeline-description">{item.description}</p><span className="service-timeline-date">{dateText(item.at)}</span></div> }))} /><h3 className="service-detail-subtitle">材料准备清单</h3><ul className="service-material-list">{selected.required_materials.map((item) => <li key={item}><FileTextOutlined /><span>{item}</span></li>)}</ul><Alert type="info" showIcon message="尚未提交保险公司" description="这里仅保存报案记录。请联系承保公司完成正式申请；具体材料和理赔结论以保险合同及保险公司审核为准。" /></>}
    </Drawer>
  </section>;
}




