import { ARTICLES } from './knowledgeData';
import { ArrowLeftOutlined, ArrowRightOutlined, BookOutlined, SearchOutlined } from '@ant-design/icons';
import { Button, Empty, Input } from 'antd';
import { useState } from 'react';



export function KnowledgePage({ onNavigate }: { onNavigate: (path: string) => void }) {
  const articleId = new URLSearchParams(window.location.search).get('article');
  const article = ARTICLES.find(a => a.id === articleId);
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState('全部');
  if (article) return <article className="knowledge-article"><Button type="text" icon={<ArrowLeftOutlined />} onClick={() => onNavigate('/knowledge')}>返回保险课堂</Button><span className="eyebrow">{article.category} · {article.minutes} 分钟阅读</span><h1>{article.title}</h1><p className="article-lead">{article.summary}</p><div className="article-divider" />{article.sections.map(([title, body], i) => <section key={title}><span className="article-section-number">0{i + 1}</span><div><h2>{title}</h2><p>{body}</p></div></section>)}<div className="article-notice"><BookOutlined /> 本文为一般保险知识，不构成特定产品承保或理赔承诺。产品约定请以完整保险条款为准。</div><Button type="primary" size="large" onClick={() => onNavigate('/products')}>带着了解，去选保障 <ArrowRightOutlined /></Button></article>;
  const items = ARTICLES.filter(a => (category === '全部' || a.category === category) && `${a.title}${a.summary}`.includes(query.trim()));
  return <section className="knowledge-page"><div className="page-intro"><span className="eyebrow">THE INSURANCE NOTEBOOK</span><h1>多一分了解，多一分安心</h1><p>把复杂的保险知识，变成生活里用得上的小常识。</p></div><div className="catalog-controls"><div className="category-tabs" role="group" aria-label="知识分类">{['全部', '投保入门', '家庭保障', '理赔指南', '保单管理'].map(c => <button key={c} className={c === category ? 'is-active' : ''} aria-pressed={c === category} onClick={() => setCategory(c)}>{c}</button>)}</div><Input className="product-search" aria-label="搜索保险知识" prefix={<SearchOutlined />} placeholder="搜索保险知识" value={query} onChange={e => setQuery(e.target.value)} allowClear /></div><div className="article-preview-grid">{items.map((a, i) => <button className={`article-preview article-preview--${i % 3}`} key={a.id} onClick={() => onNavigate(`/knowledge?article=${a.id}`)}><span className="article-number">0{ARTICLES.indexOf(a) + 1}</span><span className="article-label">{a.category} · {a.minutes} 分钟阅读</span><h3>{a.title}</h3><p>{a.summary}</p><span className="article-read">阅读全文 <ArrowRightOutlined /></span></button>)}</div>{!items.length && <Empty description="没有找到相关文章，试试其他关键词" />}</section>;
}
