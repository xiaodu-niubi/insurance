import { ArrowRightOutlined, BookOutlined, CheckCircleOutlined, FileProtectOutlined, HeartOutlined, MedicineBoxOutlined, SearchOutlined, TeamOutlined } from '@ant-design/icons';
import { Alert, Button, Empty, Input, Select, Skeleton } from 'antd';
import { useMemo, useState } from 'react';
import { ProductCard } from './ProductCard';
import type { InsuranceCategory, Product } from './types';
import { ARTICLES } from './business/knowledgeData';
import { HeroArtwork } from './business/HeroArtwork';

export interface HomePageProps {
  mode: 'home' | 'products' | 'favorites';
  products: Product[];
  loading: boolean;
  error: string | null;
  favorites: number[];
  comparing: number[];
  onReload: () => void;
  onNavigate: (path: string) => void;
  onView: (product: Product) => void;
  onFavorite: (id: number) => void;
  onCompare: (id: number) => void;
}
type Category = InsuranceCategory | 'all';
const categories: Array<{ value: Category; label: string }> = [
  { value: 'all', label: '全部产品' }, { value: 'medical', label: '医疗险' },
  { value: 'critical_illness', label: '重疾险' }, { value: 'accident', label: '意外险' }, { value: 'life', label: '寿险' },
];

export function HomePage(props: HomePageProps) {
  const { mode, products, loading, error, favorites, comparing, onReload, onNavigate, onView, onFavorite, onCompare } = props;
  const initialCategory = new URLSearchParams(window.location.search).get('category');
  const [category, setCategory] = useState<Category>(categories.some(c => c.value === initialCategory) ? initialCategory as Category : 'all');
  const [search, setSearch] = useState('');
  const [insurer, setInsurer] = useState('all');
  const [budget, setBudget] = useState('all');
  const [sort, setSort] = useState('default');
  const insurers = Array.from(new Set(products.map(p => p.insurer)));
  const filtered = useMemo(() => {
    let result = products.filter(p => (mode !== 'favorites' || favorites.includes(p.id)) && (category === 'all' || p.category === category) && (insurer === 'all' || p.insurer === insurer) && (budget === 'all' || (budget === '1000+' ? Number(p.min_premium) > 1000 : Number(p.min_premium) <= Number(budget))) && `${p.name} ${p.insurer} ${p.description} ${p.highlights.join(' ')}`.toLowerCase().includes(search.trim().toLowerCase()));
    if (sort !== 'default') result = [...result].sort((a, b) => sort === 'price-asc' ? Number(a.min_premium) - Number(b.min_premium) : Number(b.min_premium) - Number(a.min_premium));
    return result;
  }, [products, mode, favorites, category, insurer, budget, search, sort]);
  const displayed = mode === 'home' && category === 'all' && !search && insurer === 'all' && budget === 'all' && sort === 'default' ? filtered.slice(0, 6) : filtered;
  function reset() { setCategory('all'); setSearch(''); setInsurer('all'); setBudget('all'); setSort('default'); }
  return <>
    {mode === 'home' ? <>
      <section className="home-hero"><div className="home-hero__copy"><span className="eyebrow"><span /> 让保障回归生活</span><h1>生活有万种可能<br />安心，是共同的选择<span>。</span></h1><p>从一份适合自己的保障，到全家人的长久安心。<br />清晰比较，从容选择，让每一份关爱都有着落。</p><div className="hero-buttons"><Button size="large" type="primary" onClick={() => onNavigate('/products')}>发现适合的保障 <ArrowRightOutlined /></Button><button className="text-link" onClick={() => onNavigate('/family')}>管理家庭保障 <ArrowRightOutlined /></button></div><div className="hero-assurances"><span><CheckCircleOutlined /> 产品信息透明</span><span><CheckCircleOutlined /> 自主对比选择</span><span><CheckCircleOutlined /> 保单统一管理</span></div></div><HeroArtwork /></section>
      <section className="quick-services" aria-label="常用服务">{[
        { title: '家庭保障', text: '为在乎的人，建一份档案', path: '/family', icon: <TeamOutlined />, tone: 'green' },
        { title: '我的保单', text: '保障和续保提醒，一目了然', path: '/policies', icon: <FileProtectOutlined />, tone: 'sand' },
        { title: '理赔服务', text: '线上报案，随时查看进度', path: '/claims', icon: <HeartOutlined />, tone: 'rose' },
        { title: '保险课堂', text: '读懂保险，做自己的明白人', path: '/knowledge', icon: <BookOutlined />, tone: 'blue' },
      ].map(s => <button key={s.path} className="quick-service" onClick={() => onNavigate(s.path)}><span className={`service-icon service-icon--${s.tone}`}>{s.icon}</span><span><strong>{s.title}</strong><small>{s.text}</small></span><ArrowRightOutlined className="shortcut-arrow" /></button>)}</section>
    </> : <section className="page-intro"><span className="eyebrow">{mode === 'favorites' ? 'YOUR COLLECTION' : 'FIND YOUR PROTECTION'}</span><h1>{mode === 'favorites' ? '心仪的保障，慢慢选' : '每一种需要，都值得好好保障'}</h1><p>{mode === 'favorites' ? '收藏感兴趣的产品，放在一起比较，再做适合自己的决定。' : '从保障责任、适用人群和预算出发，找到适合自己的那一份。'}</p></section>}
    <section className="catalog-section" id="products">
      <div className="section-heading"><div><span className="eyebrow">{mode === 'favorites' ? 'SAVED FOR LATER' : 'THOUGHTFULLY SELECTED'}</span><h2>{mode === 'favorites' ? '我的收藏' : mode === 'home' ? '好保障，认真选' : '保险产品'}</h2><p>保障没有标准答案，适合自己的才是好选择。</p></div>{mode === 'home' ? <button className="text-link" onClick={() => onNavigate('/products')}>探索全部产品 <ArrowRightOutlined /></button> : <span className="result-count">共 <strong>{filtered.length}</strong> 款产品</span>}</div>
      <div className="catalog-controls"><div className="category-tabs" role="group" aria-label="保险类型">{categories.map(c => <button key={c.value} className={category === c.value ? 'is-active' : ''} aria-pressed={category === c.value} onClick={() => setCategory(c.value)}>{c.label}</button>)}</div><Input className="product-search" aria-label="搜索产品或保险公司" placeholder="搜索产品、保险公司" prefix={<SearchOutlined />} value={search} onChange={e => setSearch(e.target.value)} allowClear /></div>
      <div className="catalog-filters"><div><span className="filter-label">筛选</span><Select aria-label="承保公司" value={insurer} onChange={setInsurer} options={[{ label: '全部保险公司', value: 'all' }, ...insurers.map(i => ({ label: i, value: i }))]} /><Select aria-label="参考保费预算" value={budget} onChange={setBudget} options={[{ label: '不限保费预算', value: 'all' }, { label: '参考年保费 ≤ 300元', value: '300' }, { label: '参考年保费 ≤ 1,000元', value: '1000' }, { label: '参考年保费 > 1,000元', value: '1000+' }]} />{(search || insurer !== 'all' || budget !== 'all' || category !== 'all') && <button className="reset-filter" onClick={reset}>重置</button>}</div><Select className="sort-control" aria-label="产品排序" value={sort} onChange={setSort} options={[{ label: '默认排序', value: 'default' }, { label: '参考保费从低到高', value: 'price-asc' }, { label: '参考保费从高到低', value: 'price-desc' }]} /></div>
      {error ? <Alert type="error" showIcon message="暂时无法加载产品" description={error} action={<Button onClick={onReload}>重新加载</Button>} /> : loading ? <div className="insurance-grid">{[1,2,3].map(i => <div className="insurance-card card-loading" key={i}><Skeleton active paragraph={{ rows: 6 }} /></div>)}</div> : displayed.length ? <div className="insurance-grid">{displayed.map(product => <ProductCard key={product.id} product={product} onView={onView} onFavorite={onFavorite} onCompare={onCompare} favorite={favorites.includes(product.id)} comparing={comparing.includes(product.id)} />)}</div> : <div className="empty-panel"><Empty description={mode === 'favorites' && !favorites.length ? '还没有收藏，去发现喜欢的保障吧' : '没有找到符合条件的产品，试试调整筛选'} /><Button onClick={mode === 'favorites' && !favorites.length ? () => onNavigate('/products') : reset}>{mode === 'favorites' && !favorites.length ? '去选产品' : '重置筛选'}</Button></div>}
      <p className="catalog-footnote">保费为产品起始参考价格，不代表个人实际投保价格。具体保障、投保资格及保费以承保公司核保与合同为准。</p>
    </section>
    {mode === 'home' && <><section className="care-banner"><span className="care-banner__icon"><MedicineBoxOutlined /></span><div><span className="eyebrow">从选购，到每一次需要</span><h2>买好保险，只是安心的开始</h2><p>管理保单、设置续保提醒、提交理赔报案，让保障不止停留在纸面。</p></div><Button size="large" onClick={() => onNavigate('/policies')}>进入我的保障 <ArrowRightOutlined /></Button></section><section className="knowledge-preview"><div className="section-heading"><div><span className="eyebrow">A LITTLE KNOWLEDGE, MORE PEACE OF MIND</span><h2>保险这件事，慢慢弄明白</h2></div><button className="text-link" onClick={() => onNavigate('/knowledge')}>走进保险课堂 <ArrowRightOutlined /></button></div><div className="article-preview-grid">{ARTICLES.slice(0, 3).map((a, i) => <button key={a.id} className={`article-preview article-preview--${i}`} onClick={() => onNavigate(`/knowledge?article=${a.id}`)}><span className="article-number">0{i + 1}</span><span className="article-label">{a.category} · {a.minutes} 分钟阅读</span><h3>{a.title}</h3><p>{a.summary}</p><span className="article-read">读一读 <ArrowRightOutlined /></span></button>)}</div></section></>}
  </>;
}
