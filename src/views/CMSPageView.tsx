import React, { useState, useEffect } from 'react';
import { FileText, ShieldCheck } from 'lucide-react';
import { api } from '../services/api';
import { CMSPage } from '../types';
import { applyViewMeta } from '../utils/metaManager';

interface CMSPageViewProps {
  slug: string;
  onNavigate: (view: string, param?: string) => void;
}

export const CMSPageView: React.FC<CMSPageViewProps> = ({ slug }) => {
  const [page, setPage] = useState<CMSPage | null>(null);

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'smooth' });
    api.getCMSPage(slug).then((res) => {
      if (res.page) setPage(res.page);
    });
  }, [slug]);

  useEffect(() => {
    if (!page) return;
    const seo = page.seo as (CMSPage['seo'] & { metaDescription?: string }) | undefined;
    applyViewMeta('page', {
      param: page.slug,
      title: seo?.title || `${page.title} | SuzitMart`,
      description: seo?.metaDescription || seo?.description,
      canonicalPath: `/page/${page.slug}`,
      canonicalUrl: seo?.canonicalUrl,
      robots: seo?.robots,
      ogTitle: seo?.ogTitle,
      ogDescription: seo?.ogDescription,
    });
  }, [page]);

  if (!page) {
    return <div className="py-20 text-center text-slate-400">Loading page...</div>;
  }

  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-10 space-y-8">
      <div className="border-b border-slate-200 pb-6 space-y-2">
        <h1 className="text-3xl font-black text-slate-900 tracking-tight">{page.title}</h1>
        <p className="text-xs text-slate-400">
          Last updated on {new Date(page.updatedAt).toLocaleDateString()}
        </p>
      </div>

      <div className="prose max-w-none text-slate-800 text-sm leading-relaxed space-y-4">
        <div className="whitespace-pre-line">{page.content}</div>
      </div>
    </div>
  );
};
