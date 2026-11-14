import { ExternalLink, MessageCircle, Phone, ShieldCheck, Store as StoreIcon } from 'lucide-react';
import React from 'react';
import { useLanguage } from '../../context/LanguageContext';
import { Store } from '../../services/store';
import { useIsInstalledApp } from '../../utils/appEnvironment';
import { Logo } from './Logo';

interface PortalFooterProps {
  portal: 'rider' | 'partner';
}

export const PortalFooter: React.FC<PortalFooterProps> = ({ portal }) => {
  const { lang } = useLanguage();
  const isInstalledApp = useIsInstalledApp();
  if (isInstalledApp) return null;

  const siteSettings = Store.getSiteSettings();
  const hotline = siteSettings.hotline_number || siteSettings.contact_number || '01813097020';
  const whatsapp = siteSettings.whatsapp_number || '01813097020';
  const waDigits = whatsapp.replace(/\D/g, '').slice(-11);

  const isRider = portal === 'rider';

  return (
    <footer className="app-hide-footer bg-white border-t border-slate-200/80 pt-8 pb-24 md:pb-6 mt-auto text-slate-600">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-6">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          {/* Brand Summary */}
          <div className="space-y-2.5">
            <Logo size="md" showTagline />
            <p className="text-xs text-slate-500 max-w-sm leading-relaxed">
              {isRider
                ? lang === 'bn'
                  ? 'PenguFood রাইডার পোর্টাল — দ্রুত, নিরাপদ ও নির্ভরযোগ্য ডেলিভারি পার্টনার সেবা।'
                  : 'PenguFood Rider Portal — Fast, reliable, and efficient delivery partner service.'
                : lang === 'bn'
                ? 'PenguFood রেস্তোরাঁ পার্টনার পোর্টাল — অনলাইন অর্ডার, মেন্যু ও আয় ব্যবস্থাপনা।'
                : 'PenguFood Restaurant Partner Portal — Online order, menu, and earnings management.'}
            </p>
          </div>

          {/* Portal Links */}
          <div>
            <h4 className="text-xs font-bold text-[#202124] uppercase tracking-wider mb-3">
              {lang === 'bn' ? 'গুরুত্বপূর্ণ লিংক' : 'Quick Links'}
            </h4>
            <ul className="space-y-2 text-xs text-slate-500">
              <li>
                <a
                  href="https://pengufood.com"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 hover:text-[#FF6B1A] transition-colors font-medium"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                  <span>{lang === 'bn' ? 'মূল ওয়েবসাইট (pengufood.com)' : 'Main Website (pengufood.com)'}</span>
                </a>
              </li>
              <li>
                <a
                  href={isRider ? 'https://partner.pengufood.com' : 'https://rider.pengufood.com'}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 hover:text-[#FF6B1A] transition-colors font-medium"
                >
                  <StoreIcon className="w-3.5 h-3.5" />
                  <span>
                    {isRider
                      ? lang === 'bn'
                        ? 'রেস্তোরাঁ পার্টনার পোর্টাল'
                        : 'Restaurant Partner Portal'
                      : lang === 'bn'
                      ? 'ডেলিভারি রাইডার পোর্টাল'
                      : 'Delivery Rider Portal'}
                  </span>
                </a>
              </li>
            </ul>
          </div>

          {/* Support & Contact */}
          <div>
            <h4 className="text-xs font-bold text-[#202124] uppercase tracking-wider mb-3">
              {lang === 'bn' ? 'সহায়তা ও যোগাযোগ' : 'Support & Contact'}
            </h4>
            <div className="flex flex-wrap items-center gap-2">
              <a
                href={`tel:${hotline}`}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold transition-colors"
              >
                <Phone className="w-3.5 h-3.5 text-[#FF6B1A]" />
                <span className="font-mono">{hotline}</span>
              </a>
              <a
                href={`https://wa.me/88${waDigits}`}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-50 hover:bg-emerald-100 text-emerald-700 text-xs font-semibold transition-colors"
              >
                <MessageCircle className="w-3.5 h-3.5" />
                <span>WhatsApp</span>
              </a>
            </div>
            <div className="mt-2.5 inline-flex items-center gap-1.5 text-[11px] text-emerald-700 font-semibold">
              <ShieldCheck className="w-3.5 h-3.5" />
              <span>{lang === 'bn' ? 'ভেরিফায়েড পার্টনার প্ল্যাটফর্ম' : 'Verified Partner Platform'}</span>
            </div>
          </div>
        </div>

        <div className="pt-4 border-t border-slate-100 flex flex-col sm:flex-row items-center justify-between text-xs text-slate-400 gap-2">
          <p>© {new Date().getFullYear()} PenguFood. All rights reserved.</p>
          <span className="text-[11px] font-medium text-slate-400">
            {isRider ? 'rider.pengufood.com' : 'partner.pengufood.com'}
          </span>
        </div>
      </div>
    </footer>
  );
};
