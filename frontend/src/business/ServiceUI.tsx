import { ArrowRightOutlined, ReloadOutlined, SafetyCertificateOutlined } from '@ant-design/icons';
import { Alert, Button, Skeleton } from 'antd';
import type { ReactNode } from 'react';
import './service-pages.css';

export interface ServicePageProps {
  onBrowse: () => void;
}

export function ServiceHeading({ eyebrow, title, description, action }: { eyebrow: string; title: string; description: string; action?: ReactNode }) {
  return <div className="service-heading"><div><span className="service-eyebrow">{eyebrow}</span><h1>{title}</h1><p>{description}</p></div>{action}</div>;
}

export function ServiceLoading() {
  return <div className="service-loading" aria-label="正在加载"><Skeleton active paragraph={{ rows: 4 }} /><Skeleton active paragraph={{ rows: 4 }} /></div>;
}

export function ServiceError({ error, onRetry }: { error: string; onRetry: () => void }) {
  return <Alert className="service-error" showIcon type="error" message="暂时无法加载" description={error} action={<Button icon={<ReloadOutlined />} onClick={onRetry}>重试</Button>} />;
}

export function ServiceEmpty({ title, description, action, icon }: { title: string; description: string; action?: ReactNode; icon?: ReactNode }) {
  return <div className="service-empty"><div className="service-empty__icon">{icon ?? <SafetyCertificateOutlined />}</div><h3>{title}</h3><p>{description}</p>{action}</div>;
}

export function ServiceFootnote({ onBrowse }: ServicePageProps) {
  return <div className="service-footnote"><div><SafetyCertificateOutlined /><span>保障，从了解开始。看看适合自己和家人的产品。</span></div><Button type="link" onClick={onBrowse}>浏览保险产品 <ArrowRightOutlined /></Button></div>;
}
