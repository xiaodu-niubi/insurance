import { CloseOutlined, SwapOutlined } from '@ant-design/icons';
import { Button, Modal, Switch } from 'antd';
import { useState } from 'react';
import { CATEGORY_LABELS } from '../categoryLabels';
import type { Product } from '../types';

export function ComparePanel({ products, onRemove, onClear, onView }: { products: Product[]; onRemove: (id: number) => void; onClear: () => void; onView: (product: Product) => void }) {
  const [open, setOpen] = useState(false);
  const [differencesOnly, setDifferencesOnly] = useState(false);
  const rows: Array<{ label: string; get: (p: Product) => string }> = [
    { label: '保险类型', get: p => CATEGORY_LABELS[p.category] }, { label: '承保公司', get: p => p.insurer },
    { label: '参考年保费', get: p => `¥${Number(p.min_premium).toLocaleString('zh-CN')} 起` },
    { label: '适用人群', get: p => p.target_group }, { label: '产品亮点', get: p => p.highlights.join(' / ') },
    { label: '产品说明', get: p => p.description }, { label: '条款文件名', get: p => p.clause_name },
  ];
  if (!products.length) return null;
  return <><aside className="compare-tray" aria-label="产品对比栏"><div className="compare-tray__label"><SwapOutlined /><span>产品对比<small>已选 {products.length} / 3</small></span></div><div className="compare-tray__items">{products.map(p => <div key={p.id}><span>{p.name}</span><button aria-label={`移除对比${p.name}`} onClick={() => onRemove(p.id)}><CloseOutlined /></button></div>)}{products.length < 3 && <span className="compare-placeholder">再选一款，比较更清晰</span>}</div><button className="reset-filter" onClick={onClear}>清空</button><Button type="primary" disabled={products.length < 2} onClick={() => setOpen(true)}>开始对比</Button></aside><Modal open={open && products.length >= 2} title="把保障放在一起，清晰比较" width={1060} onCancel={() => setOpen(false)} footer={<Button onClick={() => setOpen(false)}>继续选产品</Button>}><div className="compare-options"><span>展示产品公开信息，具体责任以合同为准。</span><label><Switch size="small" checked={differencesOnly} onChange={setDifferencesOnly} /> 只看不同项</label></div><div className="compare-table-wrap"><table className="compare-table"><thead><tr><th>比较维度</th>{products.map(p => <th key={p.id}>{p.name}</th>)}</tr></thead><tbody>{rows.filter(r => !differencesOnly || new Set(products.map(r.get)).size > 1).map(r => <tr key={r.label}><th>{r.label}</th>{products.map(p => <td key={p.id}>{r.get(p) || '暂无信息'}</td>)}</tr>)}<tr><th>进一步了解</th>{products.map(p => <td key={p.id}><Button onClick={() => { setOpen(false); onView(p); }}>查看详情</Button></td>)}</tr></tbody></table></div>{new Set(products.map(p => p.category)).size > 1 && <p className="catalog-footnote">当前包含不同险种，保障目的不同，不宜只按保费高低判断优劣。</p>}</Modal></>;
}
