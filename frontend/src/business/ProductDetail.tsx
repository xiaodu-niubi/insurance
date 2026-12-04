import { ArrowRightOutlined, CheckOutlined, FileProtectOutlined, HeartFilled, HeartOutlined, SafetyCertificateOutlined } from '@ant-design/icons';
import { Button, Drawer, Tag } from 'antd';
import { CATEGORY_LABELS } from '../categoryLabels';
import type { Product } from '../types';
import './checkout.css';

interface ProductDetailProps {
  product: Product | null;
  onClose: () => void;
  onApply: (product: Product) => void;
  onFavorite: (id: number) => void;
  isFavorite: boolean;
}

export function ProductDetail({ product, onClose, onApply, onFavorite, isFavorite }: ProductDetailProps) {
  return (
    <Drawer open={product !== null} onClose={onClose} width={600} title="了解这份保障" className="detail-drawer" footer={product && <div className="detail-actions"><Button size="large" onClick={() => onFavorite(product.id)} icon={isFavorite ? <HeartFilled /> : <HeartOutlined />}>{isFavorite ? '已收藏' : '收藏产品'}</Button><Button type="primary" size="large" onClick={() => onApply(product)} icon={<ArrowRightOutlined />} iconPosition="end">开始自助投保</Button></div>}>
      {product && <>
        <div className="detail-cover">
          <Tag color="green">{CATEGORY_LABELS[product.category]}</Tag>
          <span className="detail-cover__insurer">{product.insurer}</span>
          <h1>{product.name}</h1>
          <p>{product.description}</p>
          <div className="detail-premium"><span>参考年缴保费</span><strong><small>¥</small>{Number(product.min_premium).toLocaleString('zh-CN', { minimumFractionDigits: 2 })}</strong><span>起 / 年</span></div>
        </div>
        <section className="detail-section"><h3><SafetyCertificateOutlined /> 保障亮点</h3><ul className="detail-highlights">{product.highlights.map((highlight) => <li key={highlight}><CheckOutlined /><span>{highlight}</span></li>)}</ul></section>
        <section className="detail-section"><h3>投保前，先了解这些</h3><dl className="detail-facts"><div><dt>承保公司</dt><dd>{product.insurer}</dd></div><div><dt>适合人群</dt><dd>{product.target_group}</dd></div><div><dt>产品类型</dt><dd>{CATEGORY_LABELS[product.category]}</dd></div><div><dt>保费说明</dt><dd>展示价格为起步参考价，实际保费与被保险人信息、保障方案及承保公司试算结果有关。</dd></div></dl></section>
        <section className="detail-clause"><FileProtectOutlined /><div><h3>条款与投保须知</h3><p>{product.clause_name || '具体条款以承保公司提供的文件为准'}</p><small>投保前请向承保公司核实完整条款，重点关注保障责任、责任免除、等待期及续保条件。</small></div></section>
        <p className="detail-disclaimer">当前自助流程用于模拟投保体验，模拟报价与保单不构成保险合同，也不产生真实扣款。</p>
      </>}
    </Drawer>
  );
}
