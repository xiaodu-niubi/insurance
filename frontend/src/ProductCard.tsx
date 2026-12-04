import { ArrowRightOutlined, CheckOutlined, HeartFilled, HeartOutlined, SafetyCertificateOutlined, SwapOutlined } from '@ant-design/icons';
import { useState } from 'react';
import { CATEGORY_LABELS } from './categoryLabels';
import type { Product } from './types';

interface ProductCardProps {
  product: Product;
  onView: (product: Product) => void;
  onFavorite?: (id: number) => void;
  onCompare?: (id: number) => void;
  favorite?: boolean;
  comparing?: boolean;
}

export function ProductCard({ product, onView, onFavorite, onCompare, favorite, comparing }: ProductCardProps) {
  const [imageFailed, setImageFailed] = useState(false);
  return <article className={`insurance-card insurance-card--${product.category}`}>
    <div className="insurance-card__top"><span className="category-chip">{CATEGORY_LABELS[product.category]}</span>
      <button className={`icon-button ${favorite ? 'is-saved' : ''}`} aria-label={`${favorite ? '取消收藏' : '收藏'}${product.name}`} aria-pressed={!!favorite} onClick={() => onFavorite?.(product.id)}>{favorite ? <HeartFilled /> : <HeartOutlined />}</button>
    </div>
    <button className="insurance-card__intro" onClick={() => onView(product)}>
      <div className="insurance-card__text"><span className="insurer-name">{product.insurer}</span><h3>{product.name}</h3></div>
      <div className="insurance-card__image">{product.image_url && !imageFailed ? <img src={product.image_url} alt="" loading="lazy" referrerPolicy="no-referrer" onError={() => setImageFailed(true)} /> : <SafetyCertificateOutlined />}</div>
    </button>
    <p className="insurance-card__description">{product.description}</p>
    <div className="insurance-card__highlights">{product.highlights.slice(0, 3).map(item => <span key={item}><CheckOutlined /> {item}</span>)}</div>
    <p className="insurance-card__audience">适用人群 <span>{product.target_group}</span></p>
    <div className="insurance-card__price"><div><span className="price-label">参考年保费</span><strong><small>¥</small>{Number(product.min_premium).toLocaleString('zh-CN', { maximumFractionDigits: 2 })}</strong><span className="price-unit">起 / 年</span></div><button className="detail-button" onClick={() => onView(product)} aria-label={`查看${product.name}详情`}><ArrowRightOutlined /></button></div>
    <button className={`insurance-card__compare ${comparing ? 'is-selected' : ''}`} onClick={() => onCompare?.(product.id)} aria-pressed={!!comparing}>{comparing ? <CheckOutlined /> : <SwapOutlined />}{comparing ? '已加入对比' : '加入对比'}</button>
  </article>;
}
