import { ArrowRightOutlined, LockOutlined, MailOutlined, SafetyCertificateOutlined, UserOutlined } from '@ant-design/icons';
import { Alert, Button, Form, Input, Modal, Segmented } from 'antd';
import { useEffect, useState } from 'react';

import { login, register } from './api';
import type { AuthSession } from '../types';
import './checkout.css';

interface BusinessAuthModalProps {
  open: boolean;
  onCancel: () => void;
  onSuccess: (session: AuthSession) => void;
}

interface AuthFormValues {
  username: string;
  password: string;
  displayName: string;
  email: string;
}

export function BusinessAuthModal({ open, onCancel, onSuccess }: BusinessAuthModalProps) {
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [form] = Form.useForm<AuthFormValues>();

  useEffect(() => {
    if (open) setError(null);
  }, [open]);

  async function submit(values: AuthFormValues) {
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      const session = mode === 'register'
        ? await register({ ...values, username: values.username.trim(), displayName: values.displayName.trim(), email: values.email.trim() })
        : await login({ username: values.username.trim(), password: values.password });
      form.resetFields();
      onSuccess(session);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : '操作失败，请重试');
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal open={open} title={null} footer={null} width={450} onCancel={() => { if (!busy) onCancel(); }} closable={!busy} maskClosable={!busy} destroyOnHidden centered zIndex={1400}>
      <div className="business-auth">
        <span className="business-auth__mark"><SafetyCertificateOutlined /></span>
        <span className="business-auth__eyebrow">ANXIN · FOR YOUR FAMILY</span>
        <h2>{mode === 'login' ? '欢迎回到安心保' : '开启你的安心生活'}</h2>
        <p>一处管理，照顾每一份重要的保障。</p>
        <Segmented<'login' | 'register'> block value={mode} options={[{ label: '账号登录', value: 'login' }, { label: '注册账号', value: 'register' }]} onChange={(value) => { setMode(value); setError(null); }} disabled={busy} />
        {error && <Alert type="error" showIcon message={error} />}
        <Form form={form} layout="vertical" onFinish={submit} requiredMark={false} disabled={busy}>
          <Form.Item name="username" label="用户名" rules={[{ required: true, whitespace: true, message: '请输入用户名' }, { min: 3, max: 40, message: '用户名需为 3–40 个字符' }]}>
            <Input prefix={<UserOutlined />} size="large" placeholder="请输入用户名" autoComplete="username" />
          </Form.Item>
          {mode === 'register' && <>
            <Form.Item name="displayName" label="称呼" rules={[{ required: true, whitespace: true, message: '请输入你的称呼' }, { max: 30, message: '称呼最多 30 个字符' }]}>
              <Input size="large" placeholder="我们该如何称呼你" autoComplete="nickname" />
            </Form.Item>
            <Form.Item name="email" label="邮箱" rules={[{ required: true, type: 'email', message: '请输入有效的邮箱地址' }]}>
              <Input prefix={<MailOutlined />} size="large" placeholder="用于账号资料" autoComplete="email" />
            </Form.Item>
          </>}
          <Form.Item name="password" label="密码" rules={[{ required: true, message: '请输入密码' }, { min: 8, max: 128, message: '密码需为 8–128 位' }]}>
            <Input.Password prefix={<LockOutlined />} size="large" placeholder={mode === 'register' ? '设置至少 8 位密码' : '请输入密码'} autoComplete={mode === 'register' ? 'new-password' : 'current-password'} />
          </Form.Item>
          <Button htmlType="submit" type="primary" size="large" block loading={busy} icon={<ArrowRightOutlined />} iconPosition="end">{mode === 'login' ? '登录安心保' : '创建账号'}</Button>
        </Form>
        <div className="business-auth__note"><LockOutlined /> 你的家庭资料仅在当前账号下可见</div>
      </div>
    </Modal>
  );
}

