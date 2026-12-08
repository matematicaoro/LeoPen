import React, { useEffect, useMemo, useRef, useState } from 'react';
import type { PDFDocumentProxy } from 'pdfjs-dist';
import { Bookmark, Plus, Trash2 } from 'lucide-react';
import type { AnnotationItem, LessonPage, StrokeAnnotation } from '../types/lesson';
import { isHighlighterAnnotation, isShapeAnnotation, pointsToPressureSvgPath, pointsToSmoothSvgPath } from '../utils/geometry';
import { HighlighterShapeSvg } from './HighlighterShapeSvg';

const EMPTY_ANNOTATIONS: AnnotationItem[] = [];

interface ThumbnailCardProps {
  page: LessonPage;
  pdfDocProxy: PDFDocumentProxy | null;
  annotations: AnnotationItem[];
  isActive: boolean;
  size: 'compact' | 'grid';
  canEditPages?: boolean;
  canDeletePage?: boolean;
  onSelect: () => void;
  onToggleBookmark?: (pageIndex: number) => void;
  onInsertPageAfter?: (pageIndex: number) => void;
  onDeletePage?: (pageIndex: number) => void;
}

const ThumbnailCard: React.FC<ThumbnailCardProps> = React.memo(({
  page,
  pdfDocProxy,
  annotations,
  isActive,
  size,
  canEditPages = false,
  canDeletePage = false,
  onSelect,
  onToggleBookmark,
  onInsertPageAfter,
  onDeletePage,
}) => {
  const cardRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [isNearView, setIsNearView] = useState<boolean>(page.index < 8);

  useEffect(() => {
    const el = cardRef.current;
    if (!el || typeof IntersectionObserver === 'undefined') {
      setIsNearView(true);
      return;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          setIsNearView(entry.isIntersecting);
        }
      },
      { rootMargin: '350px 0px' }
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    if (page.template !== 'pdf' || !pdfDocProxy || !page.pdfPageNumber) return;
    const canvas = canvasRef.current;
    if (!canvas) return;

    if (!isNearView) {
      if (canvas.width !== 0 || canvas.height !== 0) {
        canvas.width = 0;
        canvas.height = 0;
      }
      return;
    }

    let cancelled = false;
    let renderTask: { cancel: () => void; promise: Promise<void> } | null = null;

    const timer = window.setTimeout(() => {
      (async () => {
        try {
          const pdfPage = await pdfDocProxy.getPage(page.pdfPageNumber!);
          if (cancelled) return;
          const baseVp = pdfPage.getViewport({ scale: 1 });
          const targetW = size === 'grid' ? 200 : 112;
          const scale = (targetW / baseVp.width) * 1.25;
          const viewport = pdfPage.getViewport({ scale });

          canvas.width = Math.floor(viewport.width);
          canvas.height = Math.floor(viewport.height);

          const ctx = canvas.getContext('2d');
          if (!ctx) return;

          renderTask = pdfPage.render({
            canvasContext: ctx,
            viewport,
            canvas,
          }) as unknown as { cancel: () => void; promise: Promise<void> };
          await renderTask.promise;
        } catch {
          // ignore cancel during rapid scroll
        }
      })();
    }, page.index < 8 ? 0 : 75);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
      if (renderTask && typeof renderTask.cancel === 'function') {
        try {
          renderTask.cancel();
        } catch {
          // ignore
        }
      }
    };
  }, [pdfDocProxy, page.template, page.index, page.pdfPageNumber, size, isNearView]);

  const highlighters = annotations.filter(isHighlighterAnnotation);
  const foreground = annotations.filter((a) => !isHighlighterAnnotation(a));
  const shapeCount = annotations.filter(isShapeAnnotation).length;
  const isBookmarked = Boolean(page.bookmarkTitle);

  const renderMiniTemplate = () => {
    if (page.template === 'pdf' || page.template === 'blank') return null;
    if (page.template === 'lined') {
      const lines: number[] = [];
      for (let y = 90; y < page.height - 40; y += 42) lines.push(y);
      return (
        <svg
          className="pointer-events-none absolute inset-0 h-full w-full"
          viewBox={`0 0 ${page.width} ${page.height}`}
        >
          <line x1={72} y1={0} x2={72} y2={page.height} stroke="#F5B7B1" strokeWidth={2} />
          {lines.map((y) => (
            <line key={y} x1={0} y1={y} x2={page.width} y2={y} stroke="#DCE3EE" strokeWidth={1.5} />
          ))}
        </svg>
      );
    }
    if (page.template === 'cartesian') {
      const cx = page.width / 2;
      const cy = page.height / 2;
      return (
        <svg
          className="pointer-events-none absolute inset-0 h-full w-full"
          viewBox={`0 0 ${page.width} ${page.height}`}
        >
          <line x1={28} y1={cy} x2={page.width - 28} y2={cy} stroke="#64748B" strokeWidth={2.5} />
          <line x1={cx} y1={28} x2={cx} y2={page.height - 28} stroke="#64748B" strokeWidth={2.5} />
        </svg>
      );
    }
    const step = page.template === 'millimeter' ? 30 : 37.8;
    const pid = `thumb_grid_${size}_${page.index}_${page.template}`;
    return (
      <svg
        className="pointer-events-none absolute inset-0 h-full w-full"
        viewBox={`0 0 ${page.width} ${page.height}`}
      >
        <defs>
          <pattern id={pid} width={step} height={step} patternUnits="userSpaceOnUse">
            <path d={`M ${step} 0 L 0 0 0 ${step}`} fill="none" stroke="#E2E8F0" strokeWidth={1.4} />
          </pattern>
        </defs>
        <rect width={page.width} height={page.height} fill={`url(#${pid})`} />
      </svg>
    );
  };

  const renderAnnotationsSvg = (minStrokeWidth: number) => (
    <svg
      className="pointer-events-none absolute inset-0 h-full w-full"
      viewBox={`0 0 ${page.width} ${page.height}`}
    >
      <g style={{ mixBlendMode: 'multiply' }}>
        {highlighters.map((hl) => {
          if (hl.kind === 'stroke') {
            return (
              <path
                key={hl.id}
                d={pointsToSmoothSvgPath(hl.points)}
                fill="none"
                stroke={hl.color}
                strokeWidth={hl.width}
                strokeLinecap="round"
                strokeLinejoin="round"
                opacity={0.45}
              />
            );
          }
          if (hl.kind === 'latex' || hl.kind === 'image') return null;
          return <HighlighterShapeSvg key={hl.id} ann={hl} minWidth={minStrokeWidth} />;
        })}
      </g>
      {foreground.map((ann) => {
        if (ann.kind === 'image') {
          return (
            <image
              key={ann.id}
              href={ann.dataUrl}
              x={ann.x}
              y={ann.y}
              width={ann.w}
              height={ann.h}
              preserveAspectRatio="none"
            />
          );
        }
        if (ann.kind === 'latex') {
          return (
            <g key={ann.id}>
              <rect
                x={ann.x}
                y={ann.y}
                width={ann.boxW}
                height={ann.boxH}
                rx={4}
                fill="rgba(29, 78, 216, 0.08)"
                stroke={ann.color}
                strokeWidth={2}
              />
              <text
                x={ann.x + ann.boxW / 2}
                y={ann.y + ann.boxH / 2 + 8}
                textAnchor="middle"
                fill={ann.color}
                fontSize={Math.max(22, ann.fontSize)}
                fontFamily="serif"
                fontStyle="italic"
              >
                fx
              </text>
            </g>
          );
        }
        if (ann.kind === 'stroke') {
          return (
            <path
              key={ann.id}
              d={pointsToPressureSvgPath(ann.points, Math.max(minStrokeWidth, ann.width))}
              fill={ann.color}
            />
          );
        }
        if (ann.kind === 'line') {
          return (
            <line
              key={ann.id}
              x1={ann.x1}
              y1={ann.y1}
              x2={ann.x2}
              y2={ann.y2}
              stroke={ann.color}
              strokeWidth={Math.max(minStrokeWidth, ann.width)}
              strokeLinecap="round"
            />
          );
        }
        if (ann.kind === 'circle') {
          return (
            <circle
              key={ann.id}
              cx={ann.cx}
              cy={ann.cy}
              r={ann.r}
              fill="none"
              stroke={ann.color}
              strokeWidth={Math.max(minStrokeWidth, ann.width)}
            />
          );
        }
        if (ann.kind === 'rect') {
          const rotDeg = (ann.rotation * 180) / Math.PI;
          return (
            <rect
              key={ann.id}
              x={ann.cx - ann.w / 2}
              y={ann.cy - ann.h / 2}
              width={ann.w}
              height={ann.h}
              transform={`rotate(${rotDeg} ${ann.cx} ${ann.cy})`}
              fill="none"
              stroke={ann.color}
              strokeWidth={Math.max(minStrokeWidth, ann.width)}
            />
          );
        }
        const rotDeg = (ann.rotation * 180) / Math.PI;
        return (
          <ellipse
            key={ann.id}
            cx={ann.cx}
            cy={ann.cy}
            rx={ann.rx}
            ry={ann.ry}
            transform={`rotate(${rotDeg} ${ann.cx} ${ann.cy})`}
            fill="none"
            stroke={ann.color}
            strokeWidth={Math.max(minStrokeWidth, ann.width)}
          />
        );
      })}
    </svg>
  );

  if (size === 'compact') {
    return (
      <div
        ref={cardRef}
        className={`group flex w-full flex-col items-center rounded-lg border p-2 text-left transition-colors ${
          isActive
            ? 'border-blue-600 bg-blue-50/70'
            : 'border-slate-200 bg-white hover:border-slate-300 hover:bg-slate-50'
        }`}
      >
        <button
          type="button"
          onClick={onSelect}
          className="relative w-32 shrink-0 overflow-hidden rounded border border-slate-200 bg-white shadow-sm focus:outline-none"
          style={{ aspectRatio: `${page.width} / ${page.height}` }}
        >
          {page.template === 'pdf' && (
            <canvas ref={canvasRef} className="absolute inset-0 h-full w-full" />
          )}
          {isNearView && renderMiniTemplate()}
          {isNearView && renderAnnotationsSvg(3)}
          {page.template !== 'pdf' && (
            <span className="pointer-events-none absolute bottom-1 left-1 rounded bg-slate-900/70 px-1 py-0.5 text-[8px] font-medium text-white">
              Foglio
            </span>
          )}
          {isBookmarked && (
            <span
              title={page.bookmarkTitle}
              className="pointer-events-none absolute right-1 top-1 rounded bg-amber-500 px-1 py-0.5 text-[8px] font-bold text-white"
            >
              ★
            </span>
          )}
        </button>

        <div className="mt-1.5 flex w-full items-center justify-between gap-1 text-[11px]">
          <button
            type="button"
            onClick={onSelect}
            className={`truncate text-left font-semibold ${isActive ? 'text-blue-900' : 'text-slate-800'}`}
            title={page.bookmarkTitle || `Pagina ${page.index + 1}`}
          >
            {page.index + 1}
            {page.bookmarkTitle ? ` · ${page.bookmarkTitle}` : ''}
          </button>
          <div className="flex shrink-0 items-center gap-0.5">
            {canEditPages && onToggleBookmark && (
              <button
                type="button"
                onClick={() => onToggleBookmark(page.index)}
                title={isBookmarked ? 'Modifica o rimuovi segnalibro' : 'Aggiungi segnalibro'}
                className={`rounded p-0.5 transition-colors ${
                  isBookmarked
                    ? 'text-amber-600 hover:bg-amber-100'
                    : 'text-slate-400 hover:bg-slate-200 hover:text-slate-700'
                }`}
              >
                <Bookmark className="h-3 w-3" fill={isBookmarked ? 'currentColor' : 'none'} />
              </button>
            )}
            {canEditPages && onInsertPageAfter && (
              <button
                type="button"
                onClick={() => onInsertPageAfter(page.index)}
                title={`Inserisci foglio dopo pagina ${page.index + 1}`}
                className="rounded p-0.5 text-slate-400 hover:bg-blue-100 hover:text-blue-700"
              >
                <Plus className="h-3 w-3" />
              </button>
            )}
            {canEditPages && canDeletePage && onDeletePage && (
              <button
                type="button"
                onClick={() => onDeletePage(page.index)}
                title={`Elimina foglio aggiunto (pag. ${page.index + 1})`}
                className="rounded p-0.5 text-slate-400 hover:bg-red-100 hover:text-red-700"
              >
                <Trash2 className="h-3 w-3" />
              </button>
            )}
            <span className="ml-0.5 font-mono text-[10px] text-slate-400 tabular-nums">
              {annotations.length}
              {shapeCount > 0 ? `/${shapeCount}f` : ''}
            </span>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div
      ref={cardRef}
      className={`group flex flex-col items-center rounded-xl border p-3 text-left transition-colors ${
        isActive
          ? 'border-blue-600 bg-blue-50/70'
          : 'border-slate-200 bg-white hover:border-slate-300 hover:bg-slate-50'
      }`}
    >
      <button
        type="button"
        onClick={onSelect}
        className="relative w-full overflow-hidden rounded-md border border-slate-200 bg-white shadow-sm focus:outline-none"
        style={{ aspectRatio: `${page.width} / ${page.height}` }}
      >
        {page.template === 'pdf' && (
          <canvas ref={canvasRef} className="absolute inset-0 h-full w-full" />
        )}
        {isNearView && renderMiniTemplate()}
        {isNearView && renderAnnotationsSvg(2.5)}
        {isBookmarked && (
          <span className="pointer-events-none absolute right-1.5 top-1.5 rounded bg-amber-500 px-1.5 py-0.5 text-[10px] font-semibold text-white">
            ★ {page.bookmarkTitle}
          </span>
        )}
      </button>

      <div className="mt-2.5 flex w-full items-center justify-between gap-1.5 text-xs">
        <button
          type="button"
          onClick={onSelect}
          className={`truncate font-semibold ${isActive ? 'text-blue-900' : 'text-slate-800'}`}
        >
          Pagina {page.index + 1}
        </button>
        <div className="flex shrink-0 items-center gap-1">
          {canEditPages && onToggleBookmark && (
            <button
              type="button"
              onClick={() => onToggleBookmark(page.index)}
              title={isBookmarked ? 'Gestisci segnalibro' : 'Aggiungi segnalibro'}
              className={`rounded p-1 ${
                isBookmarked ? 'text-amber-600 hover:bg-amber-100' : 'text-slate-400 hover:bg-slate-200 hover:text-slate-700'
              }`}
            >
              <Bookmark className="h-3.5 w-3.5" fill={isBookmarked ? 'currentColor' : 'none'} />
            </button>
          )}
          {canEditPages && onInsertPageAfter && (
            <button
              type="button"
              onClick={() => onInsertPageAfter(page.index)}
              title={`Inserisci foglio dopo pagina ${page.index + 1}`}
              className="rounded p-1 text-slate-400 hover:bg-blue-100 hover:text-blue-700"
            >
              <Plus className="h-3.5 w-3.5" />
            </button>
          )}
          {canEditPages && canDeletePage && onDeletePage && (
            <button
              type="button"
              onClick={() => onDeletePage(page.index)}
              title={`Elimina foglio aggiunto (pag. ${page.index + 1})`}
              className="rounded p-1 text-slate-400 hover:bg-red-100 hover:text-red-700"
            >
              <Trash2 className="h-3.5 w-3.5" />
            </button>
          )}
          <span className="font-mono text-[11px] text-slate-500 tabular-nums">
            {annotations.length}
          </span>
        </div>
      </div>
    </div>
  );
});

interface PageThumbnailsGridModalProps {
  isOpen: boolean;
  onClose: () => void;
  pages: LessonPage[];
  pdfDocProxy: PDFDocumentProxy | null;
  annotations: AnnotationItem[];
  activePageIndex: number;
  canEditPages?: boolean;
  onSelectPage: (index: number) => void;
  onToggleBookmark?: (pageIndex: number) => void;
  onInsertPageAfter?: (pageIndex: number) => void;
  onDeletePage?: (pageIndex: number) => void;
}

export const PageThumbnailsGridModal: React.FC<PageThumbnailsGridModalProps> = ({
  isOpen,
  onClose,
  pages,
  pdfDocProxy,
  annotations,
  activePageIndex,
  canEditPages = false,
  onSelectPage,
  onToggleBookmark,
  onInsertPageAfter,
  onDeletePage,
}) => {
  const [filterMode, setFilterMode] = useState<'all' | 'bookmarks'>('all');

  const annotationsByPage = useMemo(() => {
    const map = new Map<number, AnnotationItem[]>();
    for (const ann of annotations) {
      const list = map.get(ann.pageIndex);
      if (list) list.push(ann);
      else map.set(ann.pageIndex, [ann]);
    }
    return map;
  }, [annotations]);

  const bookmarkedPages = useMemo(
    () => pages.filter((p) => Boolean(p.bookmarkTitle)),
    [pages]
  );
  const visiblePages = filterMode === 'bookmarks' ? bookmarkedPages : pages;

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 p-2.5 sm:p-6 backdrop-blur-[1px]">
      <div className="flex max-h-[92dvh] w-full max-w-5xl flex-col rounded-xl border border-slate-200 bg-white shadow-xl">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-5 py-4">
          <div className="flex items-center gap-3">
            <h2 className="font-display text-base font-semibold text-slate-900">
              Miniature Pagine
            </h2>
            <span className="font-mono text-xs text-slate-500 tabular-nums">
              {pages.length} pagine totali
            </span>
          </div>
          <div className="flex items-center gap-3">
            <div className="flex items-center rounded-md border border-slate-200 bg-slate-100 p-0.5">
              <button
                type="button"
                onClick={() => setFilterMode('all')}
                className={`rounded px-2.5 py-1 text-xs font-medium whitespace-nowrap ${
                  filterMode === 'all' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Tutte ({pages.length})
              </button>
              <button
                type="button"
                onClick={() => setFilterMode('bookmarks')}
                className={`rounded px-2.5 py-1 text-xs font-medium whitespace-nowrap ${
                  filterMode === 'bookmarks' ? 'bg-white text-amber-800 shadow-sm' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Segnalibri ({bookmarkedPages.length})
              </button>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
            >
              Chiudi
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto p-5">
          {visiblePages.length === 0 ? (
            <div className="py-12 text-center text-sm text-slate-500">
              Nessun segnalibro presente. Clicca l&apos;icona segnalibro su qualsiasi pagina per aggiungerlo all&apos;indice rapido.
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4">
              {visiblePages.map((p) => (
                <ThumbnailCard
                  key={p.index}
                  page={p}
                  pdfDocProxy={pdfDocProxy}
                  annotations={annotationsByPage.get(p.index) ?? EMPTY_ANNOTATIONS}
                  isActive={activePageIndex === p.index}
                  size="grid"
                  canEditPages={canEditPages}
                  canDeletePage={p.template !== 'pdf' && pages.length > 1}
                  onSelect={() => {
                    onSelectPage(p.index);
                    onClose();
                  }}
                  onToggleBookmark={onToggleBookmark}
                  onInsertPageAfter={onInsertPageAfter}
                  onDeletePage={onDeletePage}
                />
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

interface SidebarThumbnailsListProps {
  pages: LessonPage[];
  pdfDocProxy: PDFDocumentProxy | null;
  annotations: AnnotationItem[];
  activePageIndex: number;
  canEditPages?: boolean;
  onSelectPage: (index: number) => void;
  onToggleBookmark?: (pageIndex: number) => void;
  onInsertPageAfter?: (pageIndex: number) => void;
  onDeletePage?: (pageIndex: number) => void;
}

export const SidebarThumbnailsList: React.FC<SidebarThumbnailsListProps> = React.memo(({
  pages,
  pdfDocProxy,
  annotations,
  activePageIndex,
  canEditPages = false,
  onSelectPage,
  onToggleBookmark,
  onInsertPageAfter,
  onDeletePage,
}) => {
  const [filterMode, setFilterMode] = useState<'all' | 'bookmarks'>('all');

  const annotationsByPage = useMemo(() => {
    const map = new Map<number, AnnotationItem[]>();
    for (const ann of annotations) {
      const list = map.get(ann.pageIndex);
      if (list) list.push(ann);
      else map.set(ann.pageIndex, [ann]);
    }
    return map;
  }, [annotations]);

  const bookmarkedPages = useMemo(
    () => pages.filter((p) => Boolean(p.bookmarkTitle)),
    [pages]
  );
  const visiblePages = filterMode === 'bookmarks' ? bookmarkedPages : pages;

  return (
    <div className="space-y-2.5">
      <div className="flex items-center rounded-md border border-slate-200 bg-slate-100 p-0.5">
        <button
          type="button"
          onClick={() => setFilterMode('all')}
          className={`flex-1 rounded px-2 py-1 text-[11px] font-medium whitespace-nowrap ${
            filterMode === 'all' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          Tutte ({pages.length})
        </button>
        <button
          type="button"
          onClick={() => setFilterMode('bookmarks')}
          className={`flex-1 rounded px-2 py-1 text-[11px] font-medium whitespace-nowrap ${
            filterMode === 'bookmarks' ? 'bg-white text-amber-800 shadow-xs' : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          Segnalibri ({bookmarkedPages.length})
        </button>
      </div>

      {visiblePages.length === 0 ? (
        <p className="rounded-lg border border-dashed border-slate-200 px-2.5 py-4 text-center text-[11px] text-slate-500">
          Nessun segnalibro. Usa l&apos;icona ★ per segnare i teoremi e gli esercizi chiave.
        </p>
      ) : (
        <div className="space-y-2">
          {visiblePages.map((p) => (
            <ThumbnailCard
              key={p.index}
              page={p}
              pdfDocProxy={pdfDocProxy}
              annotations={annotationsByPage.get(p.index) ?? EMPTY_ANNOTATIONS}
              isActive={activePageIndex === p.index}
              size="compact"
              canEditPages={canEditPages}
              canDeletePage={p.template !== 'pdf' && pages.length > 1}
              onSelect={() => onSelectPage(p.index)}
              onToggleBookmark={onToggleBookmark}
              onInsertPageAfter={onInsertPageAfter}
              onDeletePage={onDeletePage}
            />
          ))}
        </div>
      )}
    </div>
  );
});
