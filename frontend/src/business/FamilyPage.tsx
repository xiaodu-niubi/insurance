import { DateField } from './DateField';
import { DeleteOutlined, EditOutlined, HeartOutlined, PlusOutlined, TeamOutlined } from '@ant-design/icons';
import { Alert, Button, Form, Input, Modal, Popconfirm, Radio, Select, message } from 'antd';
import { useEffect, useRef, useState } from 'react';
import * as business from './api';
import { ServiceEmpty, ServiceError, ServiceFootnote, ServiceHeading, ServiceLoading, type ServicePageProps } from './ServiceUI';
import { ageFromDate, dateText, errorText, localToday, RELATION_LABELS } from './serviceFormatting';

type Member = Awaited<ReturnType<typeof business.listMembers>>[number];
type MemberInput = { name: string; relation: 'self' | 'spouse' | 'child' | 'parent' | 'other'; birth_date: string; gender: 'male' | 'female' };

export function FamilyPage({ onBrowse }: ServicePageProps) {
  const [members, setMembers] = useState<Member[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [revision, setRevision] = useState(0);
  const [editing, setEditing] = useState<Member | null>(null);
  const [open, setOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const saveLock = useRef(false);
  const [deleting, setDeleting] = useState<number | null>(null);
  const [formError, setFormError] = useState('');
  const [form] = Form.useForm<MemberInput>();
  const [messageApi, contextHolder] = message.useMessage();

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError('');
    business.listMembers().then((data) => { if (active) setMembers(data); }).catch((reason) => { if (active) setError(errorText(reason)); }).finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [revision]);

  function showForm(member: Member | null) {
    setEditing(member);
    setFormError('');
    form.resetFields();
    form.setFieldsValue(member ? { name: member.name, relation: member.relation, birth_date: member.birth_date, gender: member.gender } : { relation: members.some((item) => item.relation === 'self') ? 'spouse' : 'self', gender: 'female' });
    setOpen(true);
  }

  async function save(values: MemberInput) {
    if (saveLock.current) return;
    saveLock.current = true;
    setSaving(true);
    setFormError('');
    try {
      const data = { ...values, name: values.name.trim() };
      if (editing) await business.updateMember(editing.id, data);
      else await business.createMember(data);
      setOpen(false);
      setRevision((value) => value + 1);
      void messageApi.success(editing ? '家人信息已更新' : '已添加家庭成员');
    } catch (reason) { setFormError(errorText(reason)); }
    finally { saveLock.current = false; setSaving(false); }
  }

  async function remove(id: number) {
    setDeleting(id);
    try {
      await business.deleteMember(id);
      setMembers((current) => current.filter((member) => member.id !== id));
      void messageApi.success('家庭成员已删除');
    } catch (reason) { void messageApi.error(errorText(reason)); }
    finally { setDeleting(null); }
  }

  return <section className="service-page">
    {contextHolder}
    <ServiceHeading eyebrow="FAMILY PROTECTION" title="把在意的人，放在一起" description="维护家人的基本信息，投保时直接选择，让每一份关心都有归属。" action={<Button type="primary" size="large" icon={<PlusOutlined />} onClick={() => showForm(null)}>添加家庭成员</Button>} />
    <div className="service-family-banner"><div className="service-family-banner__icon"><HeartOutlined /></div><div><strong>一个家庭，一起安心</strong><p>从年龄与家庭角色出发，逐步为每个人建立自己的保障。</p></div><div className="service-family-count"><b>{members.length}</b><span>位家庭成员</span></div></div>
    <div className="service-section-title"><h2>我的家人 <span>{members.length}</span></h2><span>基本信息仅用于投保资料填写</span></div>
    {error ? <ServiceError error={error} onRetry={() => setRevision((value) => value + 1)} /> : loading ? <ServiceLoading /> : members.length ? <div className="service-member-grid">
      {members.map((member, index) => <article className="service-member-card" key={member.id}>
        <div className="service-member-card__top"><div className={`service-avatar service-avatar--${index % 4}`}>{member.name.slice(0, 1)}</div><span className="service-pill">{RELATION_LABELS[member.relation]}</span></div>
        <h3>{member.name}</h3><p>{ageFromDate(member.birth_date)} 周岁 <span>·</span> {member.gender === 'male' ? '男' : '女'}</p>
        <dl><div><dt>出生日期</dt><dd>{dateText(`${member.birth_date}T00:00:00`)}</dd></div><div><dt>加入时间</dt><dd>{dateText(member.created_at)}</dd></div></dl>
        <div className="service-member-card__actions"><Button type="text" icon={<EditOutlined />} onClick={() => showForm(member)}>编辑信息</Button><Popconfirm title="删除这位家庭成员？" description="已有订单、保单关联的成员需保留，系统会校验。" onConfirm={() => remove(member.id)} okText="确认删除" cancelText="保留"><Button type="text" aria-label={`删除${member.name}`} icon={<DeleteOutlined />} loading={deleting === member.id} /></Popconfirm></div>
      </article>)}
      <button className="service-add-member" onClick={() => showForm(null)}><PlusOutlined /><strong>添加一位家人</strong><span>让关心更完整</span></button>
    </div> : <ServiceEmpty icon={<TeamOutlined />} title="从第一位家人开始" description="添加自己、配偶、子女或父母，投保时就能快速选择被保险人。" action={<Button type="primary" icon={<PlusOutlined />} onClick={() => showForm(null)}>添加家庭成员</Button>} />}
    <div className="service-note"><HeartOutlined /><p>家人的信息会影响可投保年龄与保费试算。请按实际情况填写；出生日期用于年龄判断，不需要在这里提交身份证件。</p></div>
    <ServiceFootnote onBrowse={onBrowse} />
    <Modal open={open} title={editing ? '编辑家庭成员' : '添加家庭成员'} onCancel={() => { if (!saving) setOpen(false); }} footer={null} width={480} forceRender>
      <p className="service-modal-intro">完善基本信息，为后续投保做好准备。</p>
      {formError && <Alert type="error" showIcon message={formError} className="service-error" />}
      <Form form={form} layout="vertical" onFinish={save} requiredMark={false} disabled={saving}>
        <Form.Item name="name" label="姓名" rules={[{ required: true, whitespace: true, message: '请输入成员姓名' }, { max: 40, message: '姓名请控制在 40 个字符以内' }]}><Input placeholder="请输入真实姓名" size="large" maxLength={40} /></Form.Item>
        <Form.Item name="relation" label="与我的关系" rules={[{ required: true, message: '请选择关系' }]}><Select size="large" options={Object.entries(RELATION_LABELS).map(([value, label]) => ({ value, label, disabled: value === 'self' && members.some((member) => member.relation === 'self' && member.id !== editing?.id) }))} /></Form.Item>
        <Form.Item name="birth_date" label="出生日期" rules={[{ required: true, message: '请选择出生日期' }, { validator: (_, value: string) => !value || (value <= localToday() && value >= '1900-01-01') ? Promise.resolve() : Promise.reject(new Error('请选择 1900 年至今天之间的出生日期')) }]}><DateField size="large" min="1900-01-01" max={localToday()} /></Form.Item>
        <Form.Item name="gender" label="性别" rules={[{ required: true, message: '请选择性别' }]}><Radio.Group options={[{ label: '女', value: 'female' }, { label: '男', value: 'male' }]} /></Form.Item>
        <div className="service-modal-actions"><Button onClick={() => setOpen(false)} disabled={saving}>取消</Button><Button type="primary" htmlType="submit" loading={saving}>保存成员</Button></div>
      </Form>
    </Modal>
  </section>;
}


