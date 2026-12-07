import React, { useState, useEffect } from 'react';
import { BookOpen, Calendar, User, ArrowRight, Tag } from 'lucide-react';
import { api } from '../services/api';
import { BlogPost } from '../types';
import { applyViewMeta } from '../utils/metaManager';

interface BlogViewProps {
  onNavigate: (view: string, param?: string) => void;
}

export const BlogView: React.FC<BlogViewProps> = ({ onNavigate }) => {
  const [posts, setPosts] = useState<BlogPost[]>([]);
  const [selectedCategory, setSelectedCategory] = useState<string>('all');

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'smooth' });
    api.getBlogPosts().then((res) => {
      setPosts(res.posts.filter((p) => p.status === 'published') || []);
    });
  }, []);

  const categories = ['all', ...Array.from(new Set(posts.map((p) => p.category)))];

  const filtered = selectedCategory === 'all'
    ? posts
    : posts.filter((p) => p.category.toLowerCase() === selectedCategory.toLowerCase());

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-10">
      <div className="text-center max-w-xl mx-auto space-y-3">
        <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold uppercase tracking-wider bg-indigo-50 text-indigo-700">
          <BookOpen className="w-3.5 h-3.5" />
          SuzitMart Tech Insights
        </span>
        <h1 className="text-3xl sm:text-4xl font-black text-slate-900 tracking-tight">
          Tech Journal & Hardware Guides
        </h1>
        <p className="text-xs text-slate-500">
          Audio sound curve breakdowns, mechanical keyboard switch guides, and smartphone comparisons.
        </p>

        {/* Categories */}
        <div className="flex flex-wrap justify-center gap-2 pt-2">
          {categories.map((c) => (
            <button
              key={c}
              onClick={() => setSelectedCategory(c)}
              className={`px-3.5 py-1.5 rounded-full text-xs font-bold capitalize transition-colors cursor-pointer ${
                selectedCategory === c
                  ? 'bg-indigo-600 text-white shadow-xs'
                  : 'bg-white text-slate-600 border border-slate-200 hover:border-slate-300'
              }`}
            >
              {c}
            </button>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-8">
        {filtered.map((post) => (
          <div
            key={post.id}
            onClick={() => onNavigate('blog-detail', post.slug)}
            className="bg-white rounded-3xl border border-slate-200 overflow-hidden flex flex-col justify-between group hover:border-indigo-500 hover:shadow-xl transition-all cursor-pointer"
          >
            <div>
              <div className="aspect-video overflow-hidden bg-slate-100">
                <img
                  src={post.featuredImage}
                  alt={post.title}
                  className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                />
              </div>

              <div className="p-6 space-y-2.5">
                <span className="text-[10px] font-extrabold uppercase tracking-wider text-indigo-600 bg-indigo-50 px-2.5 py-0.5 rounded-full">
                  {post.category}
                </span>

                <h3 className="font-extrabold text-base text-slate-900 leading-snug group-hover:text-indigo-600 transition-colors">
                  {post.title}
                </h3>

                <p className="text-xs text-slate-500 leading-relaxed line-clamp-3">
                  {post.excerpt}
                </p>
              </div>
            </div>

            <div className="p-6 pt-0 border-t border-slate-100 flex items-center justify-between text-xs text-slate-400 mt-4">
              <span className="flex items-center gap-1.5">
                <User className="w-3.5 h-3.5" />
                {post.authorName}
              </span>
              <span className="font-bold text-indigo-600 flex items-center gap-1 group-hover:translate-x-1 transition-transform">
                Read guide →
              </span>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};

interface BlogPostDetailViewProps {
  slug: string;
  onNavigate: (view: string, param?: string) => void;
}

export const BlogPostDetailView: React.FC<BlogPostDetailViewProps> = ({ slug, onNavigate }) => {
  const [post, setPost] = useState<BlogPost | null>(null);

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'smooth' });
    api.getBlogPost(slug).then((res) => {
      if (res.post) setPost(res.post);
    });
  }, [slug]);

  useEffect(() => {
    if (!post) return;
    const seo = post.seo as (BlogPost['seo'] & { metaDescription?: string }) | undefined;
    applyViewMeta('blog-detail', {
      param: post.slug,
      title: seo?.title || `${post.title} | SuzitMart`,
      description: seo?.metaDescription || seo?.description || post.excerpt,
      canonicalPath: `/blog/${post.slug}`,
      canonicalUrl: seo?.canonicalUrl,
      robots: seo?.robots,
      ogTitle: seo?.ogTitle,
      ogDescription: seo?.ogDescription,
      ogImage: seo?.ogImage || post.featuredImage,
    });
  }, [post]);

  if (!post) {
    return <div className="py-20 text-center text-slate-400">Loading guide...</div>;
  }

  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-10 space-y-8">
      <button
        onClick={() => onNavigate('blog')}
        className="text-xs font-bold text-indigo-600 hover:text-indigo-800 cursor-pointer"
      >
        ← Back to Tech Journal
      </button>

      <div className="space-y-4">
        <span className="text-xs font-extrabold uppercase tracking-wider text-indigo-600 bg-indigo-50 px-3 py-1 rounded-full">
          {post.category}
        </span>
        <h1 className="text-3xl sm:text-4xl font-black text-slate-900 leading-tight">
          {post.title}
        </h1>
        <div className="flex items-center gap-4 text-xs text-slate-500 border-b border-slate-200 pb-4">
          <span>By <strong>{post.authorName}</strong></span>
          <span>•</span>
          <span>{new Date(post.publishedAt).toLocaleDateString()}</span>
          <span>•</span>
          <span>5 min read</span>
        </div>
      </div>

      <div className="aspect-21/9 rounded-3xl overflow-hidden bg-slate-100 shadow-md">
        <img src={post.featuredImage} alt={post.title} className="w-full h-full object-cover" />
      </div>

      <div className="prose max-w-none text-slate-800 text-sm leading-relaxed space-y-4">
        <p className="font-semibold text-base text-slate-900">{post.excerpt}</p>
        <div className="whitespace-pre-line">{post.content}</div>
      </div>

      {post.tags && post.tags.length > 0 && (
        <div className="pt-6 border-t border-slate-200 flex items-center gap-2">
          <Tag className="w-4 h-4 text-slate-400" />
          {post.tags.map((t) => (
            <span key={t} className="text-xs bg-slate-100 text-slate-700 px-2.5 py-1 rounded-full">
              #{t}
            </span>
          ))}
        </div>
      )}
    </div>
  );
};
