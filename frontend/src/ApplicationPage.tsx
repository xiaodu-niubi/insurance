import { Alert, Button, Result, Spin } from 'antd';
import { useEffect, useState } from 'react';
import { ApiError, getInsurancePlan } from './api';
import { CheckoutPage } from './business/CheckoutPage';
import type { AuthSession } from './types';

type Plan = { insured_profile?: { member_id?: number }; items: Array<{ id: string; product_id: number; status: string }> };
interface ApplicationPageProps {
  session: AuthSession;
  onBack: () => void;
  onComplete: () => void;
  onSessionExpired: () => void;
}

export function ApplicationPage({ session, onBack, onComplete, onSessionExpired }: ApplicationPageProps) {
  const params = new URLSearchParams(window.location.search);
  const productId = Number(params.get('product_id'));
  const planId = params.get('plan_id');
  const itemId = params.get('item_id');
  const [plan, setPlan] = useState<Plan | null>(null);
  const [loading, setLoading] = useState(!!planId);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    if (!planId) return;
    let alive = true;
    getInsurancePlan(session.user.id, planId).then(value => {
      if (alive) setPlan(value as Plan);
    }).catch(reason => {
      if (!alive) return;
      if (reason instanceof ApiError && reason.status === 401) onSessionExpired();
      else setError(reason instanceof Error ? reason.message : '方案读取失败');
    }).finally(() => { if (alive) setLoading(false); });
    return () => { alive = false; };
  }, [planId, session.user.id, onSessionExpired]);
  if (loading) return <Spin fullscreen tip="正在读取推荐方案" />;
  const item = plan?.items.find(candidate => candidate.id === itemId);
  if (error || !Number.isInteger(productId) || productId <= 0 || (planId && (!item || item.product_id !== productId)) || (!planId && itemId)) {
    return <Result status="warning" title="暂时无法进入投保" subTitle={error || '产品或方案项信息不正确，请从顾问方案卡片重新进入。'} extra={<Button onClick={onBack}>返回顾问</Button>} />;
  }
  if (item?.status === 'insured') return <Result status="success" title="该方案项已完成模拟投保" extra={<Button onClick={onComplete}>查看我的保单</Button>} />;
  if (item?.status === 'applying') return <Result status="info" title="该方案项已有待处理订单" subTitle="请在我的保单中继续模拟支付或取消订单后重新投保。" extra={<Button onClick={onComplete}>查看我的订单</Button>} />;
  return <>
    {planId ? <Alert type="info" showIcon message="本次投保关联推荐方案，完成模拟支付后会同步更新方案状态。" /> : null}
    <CheckoutPage productId={productId} planItemId={item?.id} preferredMemberId={plan?.insured_profile?.member_id} onBack={onBack} onComplete={onComplete} />
  </>;
}
