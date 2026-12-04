import { CustomerServiceOutlined, HeartOutlined, LogoutOutlined, SafetyCertificateOutlined, UserOutlined } from '@ant-design/icons';
import { Button, ConfigProvider, Dropdown, Result, Spin, message } from 'antd';
import zhCN from 'antd/locale/zh_CN';
import 'dayjs/locale/zh-cn';
import { useCallback, useEffect, useRef, useState } from 'react';
import { AdvisorPage } from './AdvisorPage';
import { ApplicationPage } from './ApplicationPage';
import { AuthModal } from './AuthModal';
import { clearLegacySession } from './auth';
import { HomePage } from './HomePage';
import * as business from './business/api';
import { ComparePanel } from './business/ComparePanel';
import { ProductDetail } from './business/ProductDetail';
import { CheckoutPage } from './business/CheckoutPage';
import { FamilyPage } from './business/FamilyPage';
import { PoliciesPage } from './business/PoliciesPage';
import { ClaimsPage } from './business/ClaimsPage';
import { KnowledgePage } from './business/KnowledgePage';
import type { AuthSession, Product } from './types';
import './business/mall.css';

function navigate(path: string) {
  if (`${window.location.pathname}${window.location.search}` === path) return;
  window.history.pushState({}, '', path);
  window.dispatchEvent(new PopStateEvent('popstate'));
  window.scrollTo({ top: 0, behavior: 'instant' });
}
const NAV = [{ path: '/', name: '首页' }, { path: '/products', name: '保险产品' }, { path: '/family', name: '家庭保障' }, { path: '/policies', name: '我的保单' }, { path: '/claims', name: '理赔服务' }, { path: '/knowledge', name: '保险课堂' }];
const PROTECTED = ['/family', '/policies', '/claims', '/favorites', '/checkout', '/advisor', '/apply'];

export default function App() {
  const [location, setLocation] = useState(window.location.pathname + window.location.search);
  const locationRef = useRef(location);
  const path = location.split('?')[0];
  const agentLocation = path === '/advisor' || path === '/apply' ? location : null;
  const [session, setSession] = useState<AuthSession | null>(null);
  const [checkedAgentLocation, setCheckedAgentLocation] = useState<string | null>(null);
  const authGeneration = useRef(0);
  const [authChecking, setAuthChecking] = useState(true);
  const [authError, setAuthError] = useState<string | null>(null);
  const [authOpen, setAuthOpen] = useState(false);
  const [products, setProducts] = useState<Product[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);
  const [favorites, setFavorites] = useState<number[]>([]);
  const [comparing, setComparing] = useState<number[]>([]);
  const [selectedProduct, setSelectedProduct] = useState<Product | null>(null);
  const pendingFavorite = useRef<number | null>(null);
  const favoriteBusy = useRef(new Set<number>());
  const [toast, toastContext] = message.useMessage();
  useEffect(() => {
    clearLegacySession();
    const update = () => {
      const nextLocation = window.location.pathname + window.location.search;
      if (nextLocation === locationRef.current) return;
      locationRef.current = nextLocation;
      setLocation(nextLocation);
      setCheckedAgentLocation(null);
    };
    window.addEventListener('popstate', update);
    return () => window.removeEventListener('popstate', update);
  }, []);
  useEffect(() => {
    let alive = true;
    const generation = authGeneration.current;
    setAuthChecking(true);
    setAuthError(null);
    business.getMe().then(next => {
      if (!alive || generation !== authGeneration.current) return;
      setSession(next);
      setCheckedAgentLocation(agentLocation);
    }).catch(reason => {
      if (!alive || generation !== authGeneration.current) return;
      setSession(null);
      setCheckedAgentLocation(agentLocation);
      if (!(reason instanceof business.BusinessApiError && reason.status === 401)) setAuthError(reason instanceof Error ? reason.message : '账号服务连接失败');
    }).finally(() => { if (alive && generation === authGeneration.current) setAuthChecking(false); });
    return () => { alive = false; };
  }, [reloadKey, agentLocation]);
  useEffect(() => {
    let alive = true;
    setLoading(true); setError(null);
    business.listBusinessProducts().then(next => { if (alive) setProducts(next); }).catch(reason => {
      if (alive) setError(reason instanceof Error ? reason.message : '产品加载失败');
    }).finally(() => { if (alive) setLoading(false); });
    return () => { alive = false; };
  }, [reloadKey]);
  useEffect(() => {
    let alive = true;
    if (!session) { setFavorites([]); return; }
    business.listFavorites().then(ids => { if (alive) setFavorites(ids); }).catch(reason => { if (alive) void toast.error(reason.message || '收藏读取失败'); });
    return () => { alive = false; };
  }, [session, toast]);
  useEffect(() => { if (!authChecking && !session && !authError && (!agentLocation || checkedAgentLocation === agentLocation) && PROTECTED.includes(path)) setAuthOpen(true); }, [path, authChecking, session, authError, agentLocation, checkedAgentLocation]);
  const sessionExpired = useCallback(() => {
    authGeneration.current += 1;
    setSession(null);
    setAuthChecking(false);
    setAuthError(null);
    setAuthOpen(true);
  }, []);
  useEffect(() => {
    window.addEventListener('business-session-expired', sessionExpired);
    return () => window.removeEventListener('business-session-expired', sessionExpired);
  }, [sessionExpired]);

  function authenticated(next: AuthSession) {
    const generation = ++authGeneration.current;
    setSession(next); setAuthChecking(false); setAuthOpen(false); setAuthError(null);
    const currentPath = window.location.pathname;
    setCheckedAgentLocation(currentPath === '/advisor' || currentPath === '/apply' ? currentPath + window.location.search : null);
    const pending = pendingFavorite.current;
    pendingFavorite.current = null;
    if (pending !== null) business.addFavorite(pending).then(() => business.listFavorites()).then(ids => { if (generation === authGeneration.current) setFavorites(ids); }).catch(reason => void toast.error(reason.message));
  }
  async function logout() {
    try { await business.logout(); authGeneration.current += 1; setSession(null); setCheckedAgentLocation(null); setAuthChecking(false); setAuthOpen(false); setFavorites([]); pendingFavorite.current = null; clearLegacySession(); navigate('/'); void toast.success('已退出登录'); }
    catch (reason) { void toast.error(reason instanceof Error ? reason.message : '退出失败，请重试'); }
  }
  async function toggleFavorite(id: number) {
    if (!session) { pendingFavorite.current = id; setAuthOpen(true); return; }
    if (favoriteBusy.current.has(id)) return;
    favoriteBusy.current.add(id);
    const generation = authGeneration.current;
    const exists = favorites.includes(id);
    try {
      await (exists ? business.removeFavorite(id) : business.addFavorite(id));
      if (generation !== authGeneration.current) return;
      setFavorites(previous => exists ? previous.filter(item => item !== id) : [...new Set([...previous, id])]);
      void toast.success(exists ? '已取消收藏' : '已加入我的收藏');
    } catch (reason) { void toast.error(reason instanceof Error ? reason.message : '收藏更新失败'); }
    finally { favoriteBusy.current.delete(id); }
  }
  function toggleCompare(id: number) {
    if (comparing.includes(id)) setComparing(ids => ids.filter(item => item !== id));
    else if (comparing.length >= 3) void toast.info('一次最多对比 3 款产品，请先移除一款');
    else setComparing(ids => [...ids, id]);
  }
  function apply(product: Product) { setSelectedProduct(null); navigate(`/checkout?product_id=${product.id}`); }
  function consult() {
    pendingFavorite.current = null;
    navigate('/advisor');
  }
  const agentReady = !!session && !authChecking && checkedAgentLocation === agentLocation;
  if (path === '/advisor' && session && agentReady) return <AdvisorPage key={session.user.id} session={session} onBack={() => navigate('/')} onSessionExpired={sessionExpired} onApplyProduct={target => navigate(`/apply?${new URLSearchParams({ product_id: target.productId, plan_id: target.planId, item_id: target.itemId })}`)} />;
  if (path === '/apply' && session && agentReady) return <ApplicationPage key={`${session.user.id}:${location}`} session={session} onBack={() => navigate('/advisor')} onComplete={() => navigate('/policies')} onSessionExpired={sessionExpired} />;
  const needLogin = PROTECTED.includes(path) && (!session || (!!agentLocation && !agentReady));
  const isCatalog = ['/', '/products', '/favorites', '/advisor', '/apply'].includes(path);
  return <>
    <ConfigProvider locale={zhCN} theme={{ token: { colorPrimary: '#235c47', colorInfo: '#235c47', borderRadius: 8 } }}>
    <div className="mall">
    {toastContext}
    <div className="mall-topline"><div><span>安心保 · 认真对待每一份托付</span><span>清晰选保障，从容过生活</span></div></div>
    <header className="mall-header"><div className="mall-header__inner"><a className="mall-brand" href="/" onClick={e => { e.preventDefault(); navigate('/'); }}><span className="mall-brand__icon"><SafetyCertificateOutlined /></span><span><strong>安心保</strong><small>ANXIN INSURANCE</small></span></a><nav className="mall-nav" aria-label="主导航">{NAV.map(n => <a key={n.path} href={n.path} className={path === n.path ? 'is-active' : ''} aria-current={path === n.path ? 'page' : undefined} onClick={e => { e.preventDefault(); navigate(n.path); }}>{n.name}</a>)}</nav><div className="mall-actions"><button className="advisor-entry" onClick={consult}><CustomerServiceOutlined /><span>让顾问帮我选</span><span className="ai-label">AI</span></button>{session ? <Dropdown trigger={['click']} menu={{ items: [{ key: 'favorites', icon: <HeartOutlined />, label: '我的收藏' }, { key: 'logout', icon: <LogoutOutlined />, label: '退出登录' }], onClick: ({ key }) => key === 'logout' ? void logout() : navigate('/favorites') }}><button className="account-button" aria-label="账户菜单"><span className="user-avatar">{(session.user.displayName || session.user.username).slice(0, 1)}</span><span>{session.user.displayName || session.user.username}</span></button></Dropdown> : <button className="account-button" onClick={() => { pendingFavorite.current = null; setAuthOpen(true); }}><UserOutlined /><span>登录 / 注册</span></button>}</div></div></header>
    <main className="mall-main">
      {needLogin ? <div className="login-gate">{authChecking || (!!agentLocation && checkedAgentLocation !== agentLocation) ? <Spin size="large" tip="正在确认登录状态"><div style={{ height: 100 }} /></Spin> : authError ? <Result status="warning" title="暂时无法确认登录状态" subTitle={authError} extra={<Button onClick={() => setReloadKey(k => k + 1)}>重试连接</Button>} /> : <Result icon={<SafetyCertificateOutlined />} title="登录，开启你的安心保障空间" subTitle={agentLocation ? "登录你的账号后，即可进入智能顾问。" : "保存家庭档案、管理保单与理赔，让每一份保障都有处安放。"} extra={<Button size="large" type="primary" onClick={() => setAuthOpen(true)}>登录 / 注册</Button>} />}</div> : isCatalog ? <HomePage key={location} mode={path === '/favorites' ? 'favorites' : path === '/products' ? 'products' : 'home'} products={products} loading={loading} error={error} favorites={favorites} comparing={comparing} onReload={() => setReloadKey(k => k + 1)} onNavigate={navigate} onView={setSelectedProduct} onFavorite={id => void toggleFavorite(id)} onCompare={toggleCompare} /> : path === '/family' ? <FamilyPage key={session?.user.id} onBrowse={() => navigate('/products')} /> : path === '/policies' ? <PoliciesPage key={session?.user.id} onBrowse={() => navigate('/products')} /> : path === '/claims' ? <ClaimsPage key={session?.user.id} onBrowse={() => navigate('/products')} /> : path === '/knowledge' ? <KnowledgePage key={location} onNavigate={navigate} /> : path === '/checkout' ? <CheckoutPage key={`${session?.user.id}:${location}`} productId={Number(new URLSearchParams(window.location.search).get('product_id'))} onBack={() => navigate('/products')} onComplete={() => navigate('/policies')} /> : <Result status="404" title="这里还没有内容" subTitle="回到首页，继续探索适合的保障。" extra={<Button onClick={() => navigate('/')}>返回首页</Button>} />}
    </main>
    <footer className="mall-footer"><div><a className="mall-brand" href="/" onClick={e => { e.preventDefault(); navigate('/'); }}><span className="mall-brand__icon"><SafetyCertificateOutlined /></span><span><strong>安心保</strong><small>让每一份关爱，都有着落</small></span></a><div className="footer-links"><button onClick={() => navigate('/products')}>探索产品</button><button onClick={() => navigate('/policies')}>保单服务</button><button onClick={() => navigate('/knowledge')}>保险课堂</button></div></div><p>产品信息仅供参考，实际保障以保险合同为准。本平台当前提供模拟投保、模拟支付及报案登记，不收取保费，不生成正式保险合同。</p><span className="footer-bottom">ANXIN INSURANCE · 认真选择，安心生活</span></footer>
    <AuthModal open={authOpen} onCancel={() => { setAuthOpen(false); pendingFavorite.current = null; if (agentLocation) navigate('/'); }} onSuccess={authenticated} />
    <ProductDetail product={selectedProduct} onClose={() => setSelectedProduct(null)} onApply={apply} onFavorite={id => void toggleFavorite(id)} isFavorite={!!selectedProduct && favorites.includes(selectedProduct.id)} />
    {isCatalog && <ComparePanel products={comparing.map(id => products.find(p => p.id === id)).filter((p): p is Product => !!p)} onRemove={toggleCompare} onClear={() => setComparing([])} onView={setSelectedProduct} />}
    </div>
    </ConfigProvider>
  </>;
}


