import {
  Check,
  CheckCircle2,
  Copy,
  Download,
  ExternalLink,
  Layers,
  Loader2,
  Plus,
  Printer,
  QrCode,
  RefreshCw,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import QRCode from 'qrcode';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useLanguage } from '../../context/LanguageContext';
import {
  buildRestaurantMenuQrUrl,
  QrPremiumClient,
  RestaurantQrBundleResponse,
} from '../../services/qrPremiumClient';
import { Restaurant, RestaurantTable } from '../../types';

interface AdminQrGeneratorUtilityProps {
  restaurants: Restaurant[];
  initialRestaurantId?: string;
  onSubscriptionChanged?: () => void;
  compact?: boolean;
}

export const AdminQrGeneratorUtility: React.FC<AdminQrGeneratorUtilityProps> = ({
  restaurants,
  initialRestaurantId,
  onSubscriptionChanged,
  compact = false,
}) => {
  const { lang } = useLanguage();
  const [selectedRestId, setSelectedRestId] = useState<string>(() => {
    if (initialRestaurantId) return initialRestaurantId;
    return restaurants[0]?.id || '';
  });
  const [restFilterQuery, setRestFilterQuery] = useState('');
  const [bundle, setBundle] = useState<RestaurantQrBundleResponse | null>(null);
  const [loadingBundle, setLoadingBundle] = useState(false);

  // QR data URLs keyed by table id (plus '__master__' for restaurant base URL)
  const [qrDataUrls, setQrDataUrls] = useState<Record<string, string>>({});
  const [qrSvgUrls, setQrSvgUrls] = useState<Record<string, string>>({});

  // Single table creation
  const [tableLabelInput, setTableLabelInput] = useState('');
  const [tableCapacityInput, setTableCapacityInput] = useState('4');
  const [savingTable, setSavingTable] = useState(false);

  // Batch physical table creation
  const [batchPrefix, setBatchPrefix] = useState('Table');
  const [batchStart, setBatchStart] = useState('1');
  const [batchCount, setBatchCount] = useState('6');
  const [generatingBatch, setGeneratingBatch] = useState(false);

  // Activation & UI feedback
  const [activatingPlan, setActivatingPlan] = useState<string | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);

  useEffect(() => {
    if (initialRestaurantId) {
      setSelectedRestId(initialRestaurantId);
    } else if (!selectedRestId && restaurants[0]?.id) {
      setSelectedRestId(restaurants[0].id);
    }
  }, [initialRestaurantId, restaurants, selectedRestId]);

  const filteredRestaurants = useMemo(() => {
    const q = restFilterQuery.trim().toLowerCase();
    if (!q) return restaurants;
    return restaurants.filter(
      (r) =>
        (r.name || '').toLowerCase().includes(q) ||
        (r.name_bn || '').toLowerCase().includes(q) ||
        (r.id || '').toLowerCase().includes(q) ||
        (r.account_phone || '').toLowerCase().includes(q)
    );
  }, [restaurants, restFilterQuery]);

  const selectedRestaurant = useMemo(
    () =>
      restaurants.find((r) => r.id === selectedRestId) ||
      filteredRestaurants[0] ||
      restaurants[0] ||
      null,
    [restaurants, filteredRestaurants, selectedRestId]
  );

  const loadRestaurantBundle = useCallback(async () => {
    if (!selectedRestaurant?.id) return;
    setLoadingBundle(true);
    try {
      const res = await QrPremiumClient.fetchRestaurantBundle(
        selectedRestaurant.id,
        selectedRestaurant.name_bn || selectedRestaurant.name
      );
      if (res) setBundle(res);
    } finally {
      setLoadingBundle(false);
    }
  }, [selectedRestaurant?.id, selectedRestaurant?.name, selectedRestaurant?.name_bn]);

  useEffect(() => {
    loadRestaurantBundle();
  }, [loadRestaurantBundle]);

  const tables = useMemo(() => bundle?.tables || [], [bundle?.tables]);
  const tablesSignature = useMemo(
    () =>
      `${selectedRestaurant?.id || ''}::${tables
        .map((t) => `${t.id}:${t.table_number}:${t.table_status}`)
        .join('|')}`,
    [selectedRestaurant?.id, tables]
  );

  const subscription = bundle?.subscription;
  const isSubscriptionActive =
    subscription?.status === 'active' &&
    subscription?.qr_ordering_enabled &&
    (!subscription?.expires_at ||
      new Date(subscription.expires_at).getTime() > Date.now());

  const masterMenuUrl = selectedRestaurant
    ? buildRestaurantMenuQrUrl(selectedRestaurant.id)
    : '';

  // Render crisp QR PNG & SVG images for Master Menu QR + every Table QR
  useEffect(() => {
    let active = true;
    if (!selectedRestaurant) {
      setQrDataUrls({});
      setQrSvgUrls({});
      return;
    }

    const renderAll = async () => {
      const pngMap: Record<string, string> = {};
      const svgMap: Record<string, string> = {};

      const entries: Array<{ key: string; url: string }> = [
        { key: '__master__', url: buildRestaurantMenuQrUrl(selectedRestaurant.id) },
        ...tables.map((t) => ({
          key: t.id,
          url: buildRestaurantMenuQrUrl(selectedRestaurant.id, t.table_number),
        })),
      ];

      for (const entry of entries) {
        try {
          const svgStr = await QRCode.toString(entry.url, {
            type: 'svg',
            width: 320,
            margin: 2,
            color: { dark: '#111827', light: '#FFFFFF' },
          });
          svgMap[entry.key] = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svgStr)}`;
        } catch {
          // ignore
        }
        try {
          pngMap[entry.key] = await QRCode.toDataURL(entry.url, {
            width: 380,
            margin: 2,
            color: { dark: '#111827', light: '#FFFFFF' },
          });
        } catch {
          if (svgMap[entry.key]) pngMap[entry.key] = svgMap[entry.key];
        }
      }

      if (active) {
        setQrDataUrls(pngMap);
        setQrSvgUrls(svgMap);
      }
    };

    renderAll();
    return () => {
      active = false;
    };
  }, [selectedRestaurant, tables, tablesSignature]);

  const copyUrl = (key: string, url: string) => {
    if (typeof navigator !== 'undefined' && navigator.clipboard) {
      navigator.clipboard.writeText(url);
    }
    setCopiedKey(key);
    setTimeout(() => setCopiedKey(null), 1600);
  };

  const handleAddSingleTable = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedRestaurant) return;
    setSavingTable(true);
    setStatusMessage(null);
    try {
      const res = await QrPremiumClient.manageTable({
        restaurantId: selectedRestaurant.id,
        action: 'add',
        tableNumber: tableLabelInput.trim() || undefined,
        capacity: Number(tableCapacityInput) || 4,
      });
      if (res.success) {
        setTableLabelInput('');
        setStatusMessage({
          type: 'success',
          text: lang === 'bn' ? res.messageBn : res.messageEn,
        });
        await loadRestaurantBundle();
      } else {
        setStatusMessage({
          type: 'error',
          text: lang === 'bn' ? res.messageBn : res.messageEn,
        });
      }
    } finally {
      setSavingTable(false);
    }
  };

  const handleBatchGenerateTables = async () => {
    if (!selectedRestaurant) return;
    const startNum = Math.max(1, parseInt(batchStart, 10) || 1);
    const totalCount = Math.min(30, Math.max(1, parseInt(batchCount, 10) || 4));
    const prefix = batchPrefix.trim() || 'Table';

    setGeneratingBatch(true);
    setStatusMessage(null);
    try {
      const existingLower = new Set(
        tables.map((t) => t.table_number.trim().toLowerCase())
      );
      let createdCount = 0;

      for (let i = 0; i < totalCount; i++) {
        const num = startNum + i;
        const padded = num < 10 ? `0${num}` : String(num);
        const label = `${prefix} ${padded}`;
        if (existingLower.has(label.toLowerCase())) {
          continue;
        }
        const res = await QrPremiumClient.manageTable({
          restaurantId: selectedRestaurant.id,
          action: 'add',
          tableNumber: label,
          capacity: Number(tableCapacityInput) || 4,
        });
        if (res.success) {
          createdCount++;
          existingLower.add(label.toLowerCase());
        }
      }

      await loadRestaurantBundle();
      setStatusMessage({
        type: 'success',
        text:
          createdCount > 0
            ? lang === 'bn'
              ? `${createdCount}টি নতুন ফিজিক্যাল টেবিল QR তৈরি হয়েছে।`
              : `Generated ${createdCount} new physical table QR codes.`
            : lang === 'bn'
            ? 'এই রেঞ্জের সব টেবিল আগে থেকেই তৈরি আছে।'
            : 'All tables in this range already exist.',
      });
    } finally {
      setGeneratingBatch(false);
    }
  };

  const handleTableAction = async (
    tableId: string,
    action: 'delete' | 'toggle_status'
  ) => {
    if (!selectedRestaurant) return;
    const res = await QrPremiumClient.manageTable({
      restaurantId: selectedRestaurant.id,
      action,
      tableId,
    });
    if (res.success) {
      await loadRestaurantBundle();
      setStatusMessage({
        type: 'success',
        text: lang === 'bn' ? res.messageBn : res.messageEn,
      });
    } else {
      setStatusMessage({
        type: 'error',
        text: lang === 'bn' ? res.messageBn : res.messageEn,
      });
    }
  };

  const handleActivateQr = async (
    action: 'activate_1m' | 'activate_6m' | 'activate_1y'
  ) => {
    if (!selectedRestaurant) return;
    setActivatingPlan(action);
    try {
      const res = await QrPremiumClient.adminManageSubscription({
        restaurantId: selectedRestaurant.id,
        restaurantName: selectedRestaurant.name_bn || selectedRestaurant.name,
        action,
        adminActor: 'PenguFood Admin',
      });
      setStatusMessage({
        type: res.success ? 'success' : 'error',
        text: lang === 'bn' ? res.messageBn : res.messageEn,
      });
      await loadRestaurantBundle();
      onSubscriptionChanged?.();
    } finally {
      setActivatingPlan(null);
    }
  };

  const handleDownloadQrImage = (key: string, label: string) => {
    if (!selectedRestaurant) return;
    const imgSrc = qrDataUrls[key] || qrSvgUrls[key];
    if (!imgSrc) return;
    const isSvg = imgSrc.startsWith('data:image/svg+xml');
    const safeRest = (selectedRestaurant.name || selectedRestaurant.id).replace(/\s+/g, '_');
    const safeLabel = label.replace(/\s+/g, '_');
    const link = document.createElement('a');
    link.href = imgSrc;
    link.download = `${safeRest}_${safeLabel}_QR.${isSvg ? 'svg' : 'png'}`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const printViaHiddenIframe = (html: string) => {
    if (typeof document === 'undefined') return;
    const blob = new Blob([html], { type: 'text/html' });
    const url = URL.createObjectURL(blob);
    const iframe = document.createElement('iframe');
    iframe.style.position = 'fixed';
    iframe.style.right = '0';
    iframe.style.bottom = '0';
    iframe.style.width = '0';
    iframe.style.height = '0';
    iframe.style.border = '0';
    iframe.src = url;
    document.body.appendChild(iframe);
    setTimeout(() => {
      URL.revokeObjectURL(url);
      iframe.remove();
    }, 20000);
  };

  const handlePrintSingleCard = (
    key: string,
    badgeLabel: string,
    targetUrl: string
  ) => {
    if (!selectedRestaurant) return;
    const imgSrc = qrDataUrls[key] || qrSvgUrls[key];
    if (!imgSrc) return;
    const restTitle = selectedRestaurant.name_bn || selectedRestaurant.name;
    const html = `
      <!DOCTYPE html>
      <html>
        <head>
          <meta charset="utf-8" />
          <title>Print QR - ${restTitle} (${badgeLabel})</title>
          <style>
            @page { size: A5 portrait; margin: 12mm; }
            body { font-family: system-ui, -apple-system, sans-serif; color: #111827; margin: 0; padding: 24px; display: flex; justify-content: center; align-items: center; min-height: 90vh; }
            .tent { width: 340px; border: 2px solid #111827; border-top: 8px solid #FF6B1A; border-radius: 16px; padding: 28px 24px; text-align: center; box-sizing: border-box; }
            .rest { font-size: 22px; font-weight: 900; margin: 0 0 4px; color: #111827; }
            .sub { font-size: 11px; font-weight: 700; color: #64748b; text-transform: uppercase; letter-spacing: 0.08em; margin-bottom: 14px; }
            .badge { display: inline-block; background: #111827; color: #ffffff; padding: 6px 18px; border-radius: 8px; font-size: 15px; font-weight: 800; letter-spacing: 0.04em; margin-bottom: 16px; }
            .qr-wrap { background: #ffffff; border: 1px solid #e2e8f0; border-radius: 12px; padding: 12px; display: inline-block; }
            img { width: 220px; height: 220px; display: block; }
            .cta { font-size: 13px; font-weight: 800; color: #FF6B1A; margin-top: 16px; }
            .url { font-family: monospace; font-size: 9px; color: #64748b; margin-top: 8px; word-break: break-all; }
          </style>
        </head>
        <body>
          <div class="tent">
            <div class="rest">${restTitle}</div>
            <div class="sub">Digital Table Menu</div>
            <div class="badge">${badgeLabel}</div>
            <div class="qr-wrap">
              <img src="${imgSrc}" alt="${badgeLabel} QR" />
            </div>
            <div class="cta">Scan QR Code to View Menu & Order</div>
            <div class="url">${targetUrl}</div>
          </div>
          <script>window.onload = () => { setTimeout(() => window.print(), 150); };</script>
        </body>
      </html>
    `;
    printViaHiddenIframe(html);
  };

  const handlePrintAllTablesSheet = () => {
    if (!selectedRestaurant) return;
    const printableTables = tables.filter((t) => t.table_status === 'active');
    const sourceList = printableTables.length > 0 ? printableTables : tables;
    if (sourceList.length === 0) return;

    const restTitle = selectedRestaurant.name_bn || selectedRestaurant.name;
    const cardsHtml = sourceList
      .map((tbl) => {
        const imgSrc = qrDataUrls[tbl.id] || qrSvgUrls[tbl.id] || '';
        const url = buildRestaurantMenuQrUrl(selectedRestaurant.id, tbl.table_number);
        return `
          <div class="card">
            <div class="rest">${restTitle}</div>
            <div class="sub">Digital Menu • ID: ${selectedRestaurant.id}</div>
            <div class="badge">${tbl.table_number}</div>
            <div class="qr-box"><img src="${imgSrc}" alt="${tbl.table_number}" /></div>
            <div class="cta">Scan Camera to Order</div>
            <div class="url">${url}</div>
          </div>
        `;
      })
      .join('');

    const html = `
      <!DOCTYPE html>
      <html>
        <head>
          <meta charset="utf-8" />
          <title>Print All Table QRs - ${restTitle}</title>
          <style>
            @page { size: A4 portrait; margin: 10mm; }
            body { font-family: system-ui, -apple-system, sans-serif; color: #111827; margin: 0; padding: 8px; }
            .header { text-align: center; margin-bottom: 12px; padding-bottom: 8px; border-bottom: 1px solid #e2e8f0; }
            .header h1 { margin: 0; font-size: 16px; font-weight: 900; }
            .header p { margin: 2px 0 0; font-size: 11px; color: #64748b; }
            .grid { display: grid; grid-template-columns: repeat(2, 1fr); gap: 12px; }
            .card { border: 1.5px dashed #94a3b8; border-top: 5px solid #FF6B1A; border-radius: 12px; padding: 14px 12px; text-align: center; page-break-inside: avoid; break-inside: avoid; }
            .rest { font-size: 15px; font-weight: 900; color: #111827; margin-bottom: 2px; }
            .sub { font-size: 9px; font-weight: 700; color: #64748b; text-transform: uppercase; margin-bottom: 8px; }
            .badge { display: inline-block; background: #111827; color: #fff; font-size: 12px; font-weight: 800; padding: 4px 12px; border-radius: 6px; margin-bottom: 10px; }
            .qr-box { display: inline-block; padding: 6px; border: 1px solid #e2e8f0; border-radius: 8px; background: #fff; }
            .qr-box img { width: 156px; height: 156px; display: block; }
            .cta { font-size: 11px; font-weight: 800; color: #FF6B1A; margin-top: 8px; }
            .url { font-family: monospace; font-size: 8px; color: #64748b; margin-top: 4px; word-break: break-all; }
          </style>
        </head>
        <body>
          <div class="header">
            <h1>${restTitle} — Physical Table QR Cut Sheet (${sourceList.length} Tables)</h1>
            <p>Cut along dashed lines for table tents, acrylic stands, or waterproof table stickers</p>
          </div>
          <div class="grid">${cardsHtml}</div>
          <script>window.onload = () => { setTimeout(() => window.print(), 200); };</script>
        </body>
      </html>
    `;
    printViaHiddenIframe(html);
  };

  if (restaurants.length === 0) {
    return (
      <div className="bg-white rounded-2xl border border-slate-200/90 p-8 text-center space-y-2">
        <QrCode className="w-8 h-8 text-slate-300 mx-auto" />
        <p className="text-sm font-bold text-slate-700">
          {lang === 'bn' ? 'কোনো রেস্তোরাঁ পাওয়া যায়নি।' : 'No restaurants available yet.'}
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {/* Restaurant Selector & Master Menu URL Bar */}
      <div
        className={`bg-white rounded-2xl border border-slate-200/90 ${
          compact ? 'p-4' : 'p-5'
        } space-y-4`}
      >
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
          <div className="flex-1 grid grid-cols-1 sm:grid-cols-12 gap-3">
            <div className="sm:col-span-5">
              <label className="block text-[11px] font-extrabold uppercase tracking-wider text-slate-500 mb-1">
                {lang === 'bn' ? 'রেস্তোরাঁ খুঁজুন (নাম / আইডি)' : 'Search Restaurant (Name / ID)'}
              </label>
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={restFilterQuery}
                  onChange={(e) => setRestFilterQuery(e.target.value)}
                  placeholder={lang === 'bn' ? 'নাম বা ID লিখুন...' : 'Filter by name or ID...'}
                  className="w-full pl-8 pr-3 py-2.5 rounded-xl bg-slate-50 border border-slate-200 text-xs font-semibold"
                />
              </div>
            </div>

            <div className="sm:col-span-7">
              <label className="block text-[11px] font-extrabold uppercase tracking-wider text-slate-500 mb-1">
                {lang === 'bn' ? 'রেস্তোরাঁ নির্বাচন করুন' : 'Select Target Restaurant'}
              </label>
              <select
                value={selectedRestaurant?.id || ''}
                onChange={(e) => setSelectedRestId(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 border border-slate-200 text-xs font-extrabold text-[#202124] cursor-pointer"
              >
                {filteredRestaurants.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.name_bn || r.name} — ID: {r.id}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={loadRestaurantBundle}
              className="px-3 py-2.5 rounded-xl border border-slate-200 hover:bg-slate-50 text-xs font-bold text-slate-700 inline-flex items-center gap-1.5 cursor-pointer"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loadingBundle ? 'animate-spin' : ''}`} />
              <span>{lang === 'bn' ? 'রিফ্রেশ' : 'Refresh'}</span>
            </button>

            <button
              type="button"
              disabled={tables.length === 0}
              onClick={handlePrintAllTablesSheet}
              className="px-4 py-2.5 rounded-xl bg-[#202124] hover:bg-slate-800 disabled:opacity-45 text-white text-xs font-black inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Printer className="w-4 h-4 text-[#FF6B1A]" />
              <span>
                {lang === 'bn'
                  ? `সব টেবিল একসাথে প্রিন্ট (${tables.length})`
                  : `Print All Tables Sheet (${tables.length})`}
              </span>
            </button>
          </div>
        </div>

        {/* Selected Restaurant Summary + ID-Based Master Menu QR */}
        {selectedRestaurant && (
          <div className="p-4 rounded-xl bg-slate-50 border border-slate-200/80 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
            <div className="flex items-start gap-3.5 min-w-0">
              {qrDataUrls.__master__ || qrSvgUrls.__master__ ? (
                <img
                  src={qrDataUrls.__master__ || qrSvgUrls.__master__}
                  alt="Master Restaurant QR"
                  className="w-20 h-20 rounded-xl bg-white p-1.5 border border-slate-200 shrink-0 object-contain"
                />
              ) : (
                <div className="w-20 h-20 rounded-xl bg-white border border-slate-200 flex items-center justify-center shrink-0">
                  <Loader2 className="w-5 h-5 animate-spin text-[#FF6B1A]" />
                </div>
              )}

              <div className="min-w-0 space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <h3 className="text-sm font-black text-[#202124]">
                    {selectedRestaurant.name_bn || selectedRestaurant.name}
                  </h3>
                  <span className="px-2 py-0.5 rounded bg-white border border-slate-200 font-mono text-[10px] font-bold text-slate-700">
                    ID: {selectedRestaurant.id}
                  </span>
                  <span
                    className={`px-2 py-0.5 rounded text-[10px] font-black uppercase ${
                      isSubscriptionActive
                        ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                        : 'bg-amber-50 text-amber-800 border border-amber-200'
                    }`}
                  >
                    {isSubscriptionActive
                      ? lang === 'bn'
                        ? 'QR Ordering সক্রিয়'
                        : 'QR Ordering Active'
                      : lang === 'bn'
                      ? 'QR Ordering নিষ্ক্রিয়'
                      : 'QR Ordering Inactive'}
                  </span>
                </div>

                <p className="text-[11px] font-semibold text-slate-500">
                  {lang === 'bn'
                    ? 'মাস্টার মেন্যু URL (কাউন্টার / মেইন স্টিকার):'
                    : 'Direct Restaurant Menu URL (Counter / Window QR):'}
                </p>

                <div className="flex flex-wrap items-center gap-1.5">
                  <code className="px-2.5 py-1 rounded-lg bg-white border border-slate-200 text-[11px] font-mono text-slate-800 truncate max-w-full sm:max-w-md">
                    {masterMenuUrl}
                  </code>
                  <button
                    type="button"
                    onClick={() => copyUrl('__master__', masterMenuUrl)}
                    className="px-2.5 py-1 rounded-lg bg-white hover:bg-slate-100 border border-slate-200 text-[11px] font-bold text-slate-700 inline-flex items-center gap-1 cursor-pointer"
                  >
                    {copiedKey === '__master__' ? (
                      <Check className="w-3 h-3 text-emerald-600" />
                    ) : (
                      <Copy className="w-3 h-3" />
                    )}
                    <span>{copiedKey === '__master__' ? 'Copied' : 'Copy'}</span>
                  </button>
                  <a
                    href={masterMenuUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="px-2.5 py-1 rounded-lg bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 text-[11px] font-bold text-emerald-800 inline-flex items-center gap-1"
                  >
                    <span>Open</span>
                    <ExternalLink className="w-3 h-3" />
                  </a>
                  <button
                    type="button"
                    onClick={() => handleDownloadQrImage('__master__', 'Main_Menu')}
                    className="px-2.5 py-1 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer"
                  >
                    <Download className="w-3 h-3" />
                    <span>PNG</span>
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      handlePrintSingleCard('__master__', 'MAIN MENU', masterMenuUrl)
                    }
                    className="px-2.5 py-1 rounded-lg bg-orange-50 hover:bg-orange-100 border border-orange-200 text-[#FF6B1A] text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer"
                  >
                    <Printer className="w-3 h-3" />
                    <span>Print</span>
                  </button>
                </div>
              </div>
            </div>

            {!isSubscriptionActive && (
              <div className="shrink-0 flex flex-wrap items-center gap-1.5 border-t lg:border-t-0 pt-3 lg:pt-0 border-slate-200">
                <span className="text-[11px] font-bold text-slate-600 mr-1">
                  {lang === 'bn' ? 'অর্ডারিং চালু:' : 'Activate:'}
                </span>
                {[
                  { action: 'activate_1m' as const, label: '1m (30d)' },
                  { action: 'activate_6m' as const, label: '6m (180d)' },
                  { action: 'activate_1y' as const, label: '1y (365d)' },
                ].map((opt) => (
                  <button
                    key={opt.action}
                    type="button"
                    disabled={activatingPlan !== null}
                    onClick={() => handleActivateQr(opt.action)}
                    className="px-2.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white text-[11px] font-extrabold cursor-pointer"
                  >
                    {activatingPlan === opt.action ? '...' : opt.label}
                  </button>
                ))}
              </div>
            )}
          </div>
        )}
      </div>

      {statusMessage && (
        <div
          className={`p-3 rounded-xl border text-xs font-bold flex items-center justify-between ${
            statusMessage.type === 'success'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
              : 'bg-rose-50 border-rose-200 text-rose-700'
          }`}
        >
          <span className="flex items-center gap-1.5">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>{statusMessage.text}</span>
          </span>
          <button
            type="button"
            onClick={() => setStatusMessage(null)}
            className="cursor-pointer opacity-70 hover:opacity-100"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Create Single Table + Batch Generate Physical Tables */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <form
          onSubmit={handleAddSingleTable}
          className="lg:col-span-6 bg-white p-4 rounded-2xl border border-slate-200/90 space-y-3"
        >
          <div className="flex items-center justify-between">
            <h4 className="text-xs font-black uppercase tracking-wider text-slate-700">
              {lang === 'bn' ? 'একক টেবিল QR তৈরি করুন' : 'Create Single Physical Table QR'}
            </h4>
          </div>
          <div className="flex flex-col sm:flex-row items-stretch sm:items-end gap-2.5">
            <div className="flex-1">
              <label className="block text-[11px] font-bold text-slate-600 mb-1">
                {lang === 'bn' ? 'টেবিলের নাম / নম্বর' : 'Table Label / Number'}
              </label>
              <input
                type="text"
                value={tableLabelInput}
                onChange={(e) => setTableLabelInput(e.target.value)}
                placeholder="Table 05 / VIP 01"
                className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 text-xs font-bold"
              />
            </div>
            <div className="w-full sm:w-24">
              <label className="block text-[11px] font-bold text-slate-600 mb-1">
                {lang === 'bn' ? 'আসন' : 'Seats'}
              </label>
              <input
                type="number"
                min={1}
                max={30}
                value={tableCapacityInput}
                onChange={(e) => setTableCapacityInput(e.target.value)}
                className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 text-xs font-mono tabular-nums font-bold"
              />
            </div>
            <button
              type="submit"
              disabled={savingTable || !selectedRestaurant}
              className="px-4 py-2.5 rounded-xl bg-[#FF6B1A] hover:bg-[#e55a0e] disabled:opacity-50 text-white text-xs font-black inline-flex items-center justify-center gap-1.5 cursor-pointer shrink-0"
            >
              {savingTable ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Plus className="w-3.5 h-3.5" />
              )}
              <span>{lang === 'bn' ? 'QR তৈরি করুন' : 'Create QR'}</span>
            </button>
          </div>
        </form>

        <div className="lg:col-span-6 bg-white p-4 rounded-2xl border border-slate-200/90 space-y-3">
          <div className="flex items-center justify-between">
            <h4 className="text-xs font-black uppercase tracking-wider text-slate-700 flex items-center gap-1.5">
              <Layers className="w-3.5 h-3.5 text-[#FF6B1A]" />
              <span>
                {lang === 'bn'
                  ? 'একাধিক টেবিল ব্যাচ জেনারেটর'
                  : 'Batch Physical Table Generator'}
              </span>
            </h4>
          </div>
          <div className="grid grid-cols-3 sm:grid-cols-12 gap-2.5 items-end">
            <div className="col-span-1 sm:col-span-4">
              <label className="block text-[11px] font-bold text-slate-600 mb-1">
                Prefix
              </label>
              <input
                type="text"
                value={batchPrefix}
                onChange={(e) => setBatchPrefix(e.target.value)}
                className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 text-xs font-bold"
              />
            </div>
            <div className="col-span-1 sm:col-span-2">
              <label className="block text-[11px] font-bold text-slate-600 mb-1">
                Start
              </label>
              <input
                type="number"
                min={1}
                max={500}
                value={batchStart}
                onChange={(e) => setBatchStart(e.target.value)}
                className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 text-xs font-mono tabular-nums font-bold"
              />
            </div>
            <div className="col-span-1 sm:col-span-2">
              <label className="block text-[11px] font-bold text-slate-600 mb-1">
                Count
              </label>
              <input
                type="number"
                min={1}
                max={30}
                value={batchCount}
                onChange={(e) => setBatchCount(e.target.value)}
                className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 text-xs font-mono tabular-nums font-bold"
              />
            </div>
            <div className="col-span-3 sm:col-span-4">
              <button
                type="button"
                disabled={generatingBatch || !selectedRestaurant}
                onClick={handleBatchGenerateTables}
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#202124] hover:bg-slate-800 disabled:opacity-50 text-white text-xs font-black inline-flex items-center justify-center gap-1.5 cursor-pointer"
              >
                {generatingBatch ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <QrCode className="w-3.5 h-3.5 text-[#FF6B1A]" />
                )}
                <span>
                  {lang === 'bn' ? 'ব্যাচ তৈরি করুন' : 'Generate Batch'}
                </span>
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Physical Table QR Cards Grid */}
      {selectedRestaurant && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
          {tables.map((tbl: RestaurantTable) => {
            const uniqueMenuUrl = buildRestaurantMenuQrUrl(
              selectedRestaurant.id,
              tbl.table_number
            );
            const imgSrc = qrDataUrls[tbl.id] || qrSvgUrls[tbl.id];
            return (
              <div
                key={tbl.id}
                className={`bg-white p-4 rounded-2xl border flex flex-col justify-between space-y-3 ${
                  tbl.table_status === 'active'
                    ? 'border-slate-200/90'
                    : 'border-slate-200/50 opacity-65'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <h4 className="text-sm font-black text-[#202124]">
                      {tbl.table_number}
                    </h4>
                    <p className="text-[11px] text-slate-500 font-semibold tabular-nums">
                      {tbl.capacity} Seats • {tbl.scan_count || 0} Scans
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleTableAction(tbl.id, 'toggle_status')}
                    className={`px-2 py-0.5 rounded text-[10px] font-black uppercase cursor-pointer border ${
                      tbl.table_status === 'active'
                        ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                        : 'bg-slate-100 text-slate-600 border-slate-200'
                    }`}
                  >
                    {tbl.table_status}
                  </button>
                </div>

                <div className="bg-slate-50 rounded-xl p-3 flex flex-col items-center border border-slate-200/70">
                  {imgSrc ? (
                    <img
                      src={imgSrc}
                      alt={`${selectedRestaurant.name} ${tbl.table_number} QR`}
                      className="w-36 h-36 object-contain bg-white p-1.5 rounded-lg border border-slate-200/60"
                    />
                  ) : (
                    <div className="w-36 h-36 flex flex-col items-center justify-center text-slate-400 gap-1">
                      <Loader2 className="w-5 h-5 animate-spin text-[#FF6B1A]" />
                      <span className="text-[10px] font-semibold">Rendering QR...</span>
                    </div>
                  )}

                  <div className="mt-2 w-full flex items-center gap-1">
                    <span className="flex-1 font-mono text-[10px] text-slate-600 bg-white border border-slate-200 rounded px-2 py-1 truncate">
                      {uniqueMenuUrl}
                    </span>
                    <button
                      type="button"
                      onClick={() => copyUrl(tbl.id, uniqueMenuUrl)}
                      title="Copy Unique Table URL"
                      className="p-1.5 rounded bg-white border border-slate-200 text-slate-600 hover:bg-slate-100 cursor-pointer shrink-0"
                    >
                      {copiedKey === tbl.id ? (
                        <Check className="w-3 h-3 text-emerald-600" />
                      ) : (
                        <Copy className="w-3 h-3" />
                      )}
                    </button>
                  </div>
                </div>

                <div className="space-y-1.5">
                  <div className="grid grid-cols-2 gap-1.5">
                    <button
                      type="button"
                      onClick={() =>
                        handleDownloadQrImage(tbl.id, tbl.table_number)
                      }
                      className="py-2 px-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-[11px] font-bold flex items-center justify-center gap-1 cursor-pointer"
                    >
                      <Download className="w-3.5 h-3.5" />
                      <span>Download</span>
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        handlePrintSingleCard(tbl.id, tbl.table_number, uniqueMenuUrl)
                      }
                      className="py-2 px-2.5 rounded-xl bg-orange-50 hover:bg-orange-100 text-[#FF6B1A] border border-orange-200 text-[11px] font-bold flex items-center justify-center gap-1 cursor-pointer"
                    >
                      <Printer className="w-3.5 h-3.5" />
                      <span>Print Card</span>
                    </button>
                  </div>

                  <div className="flex items-center gap-1.5">
                    <a
                      href={uniqueMenuUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="flex-1 py-1.5 px-2.5 rounded-xl bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200 text-[11px] font-bold flex items-center justify-center gap-1"
                    >
                      <ExternalLink className="w-3 h-3" />
                      <span>{lang === 'bn' ? 'মেন্যু দেখুন' : 'Test Menu URL'}</span>
                    </a>
                    <button
                      type="button"
                      onClick={() => handleTableAction(tbl.id, 'delete')}
                      title="Delete Table"
                      className="p-2 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-600 border border-rose-200 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
