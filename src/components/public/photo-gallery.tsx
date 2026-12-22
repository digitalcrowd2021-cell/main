import { useEffect, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { ChevronLeft, ChevronRight, Images, X } from "lucide-react";
import { API_BASE_URL } from "@/lib/api-transport";
import { Reveal } from "./public-sections";

type PublicGalleryItem = {
  id: string;
  title: string;
  description: string | null;
  category: string;
  event_date: string | null;
  is_featured: boolean;
  thumb_url: string;
  image_url: string;
};

type PublicGalleryResponse = {
  categories: string[];
  items: PublicGalleryItem[];
};

const CATEGORIES = [
  "Grand Opening Ceremony",
  "Society Office",
  "Board Meetings",
  "Member Meetings",
  "Community Activities",
  "Society Events",
  "Staff & Team",
  "Special Occasions",
];

function resolveGalleryImgSrc(pathWithApi: string) {
  return `${API_BASE_URL}${pathWithApi.replace(/^\/api/, "")}`;
}

export function AboutPhotoGallery() {
  const [selectedCategory, setSelectedCategory] = useState("all");
  const [lightboxIndex, setLightboxIndex] = useState<number | null>(null);
  const touchStartX = useRef<number | null>(null);

  const query = useQuery<PublicGalleryResponse>({
    queryKey: ["public-gallery"],
    enabled: typeof window !== "undefined",
    staleTime: 60_000,
    retry: 0,
    queryFn: async () => {
      const res = await fetch(`${API_BASE_URL}/public/gallery`, {
        headers: { Accept: "application/json" },
      });
      if (!res.ok) throw new Error("Unable to load gallery");
      return res.json();
    },
  });

  const allItems = query.data?.items ?? [];
  const categories = query.data?.categories ?? CATEGORIES;
  const visibleItems =
    selectedCategory === "all"
      ? allItems
      : allItems.filter((item) => item.category === selectedCategory);

  const activeItem = lightboxIndex !== null ? visibleItems[lightboxIndex] ?? null : null;

  useEffect(() => {
    if (lightboxIndex === null) return;
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") setLightboxIndex(null);
      else if (e.key === "ArrowLeft") {
        setLightboxIndex((prev) =>
          prev === null || visibleItems.length === 0
            ? null
            : (prev - 1 + visibleItems.length) % visibleItems.length,
        );
      } else if (e.key === "ArrowRight") {
        setLightboxIndex((prev) =>
          prev === null || visibleItems.length === 0 ? null : (prev + 1) % visibleItems.length,
        );
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [lightboxIndex, visibleItems.length]);

  return (
    <section id="journey-gallery" className="border-t border-[#E3E0F4] bg-white px-4 py-14 sm:px-6">
      <div className="mx-auto flex max-w-[1360px] flex-col gap-8">
        <Reveal>
          <div className="flex flex-col gap-2 text-center">
            <h2
              className="text-[clamp(1.625rem,3vw,2.25rem)] font-bold text-[#19274E]"
              style={{ fontFamily: "'Mulish', sans-serif" }}
            >
              Our Journey in Pictures
            </h2>
            <p className="mx-auto max-w-2xl text-[16px] leading-[24px] text-[#464555]">
              Celebrating our milestones, community initiatives and the journey of Unity.
            </p>
          </div>
        </Reveal>

        {/* Category Filter Pills */}
        <div
          role="tablist"
          aria-label="Gallery category filters"
          className="flex flex-wrap items-center justify-center gap-2"
        >
          <button
            type="button"
            role="tab"
            aria-selected={selectedCategory === "all"}
            onClick={() => {
              setSelectedCategory("all");
              setLightboxIndex(null);
            }}
            className={`min-h-[40px] rounded-full px-4 py-1.5 text-xs font-semibold transition-colors ${
              selectedCategory === "all"
                ? "bg-[#4F46E5] text-white shadow-xs"
                : "border border-[#E3E0F4] bg-[#F6F7FB] text-[#19274E] hover:bg-[#E2DFFF]"
            }`}
          >
            All Photos
          </button>
          {categories.map((cat) => (
            <button
              key={cat}
              type="button"
              role="tab"
              aria-selected={selectedCategory === cat}
              onClick={() => {
                setSelectedCategory(cat);
                setLightboxIndex(null);
              }}
              className={`min-h-[40px] rounded-full px-4 py-1.5 text-xs font-semibold transition-colors ${
                selectedCategory === cat
                  ? "bg-[#4F46E5] text-white shadow-xs"
                  : "border border-[#E3E0F4] bg-[#F6F7FB] text-[#19274E] hover:bg-[#E2DFFF]"
              }`}
            >
              {cat}
            </button>
          ))}
        </div>

        {/* Photo Grid */}
        {visibleItems.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-[#C7C4D8] bg-[#F6F7FB] px-6 py-12 text-center">
            <Images className="mx-auto mb-3 size-8 text-[#4F46E5]/70" aria-hidden="true" />
            <p className="text-base font-semibold text-[#19274E]">
              {selectedCategory === "all"
                ? "Official society photographs will appear here as milestones are published."
                : `No published photographs in "${selectedCategory}" yet.`}
            </p>
            <p className="mt-1 text-xs text-[#464555]">
              Managed by Super Admin under Website Management → Photo Gallery.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
            {visibleItems.map((item, idx) => (
              <Reveal key={item.id} delayMs={Math.min(idx * 45, 240)}>
                <button
                  type="button"
                  onClick={() => setLightboxIndex(idx)}
                  className="group flex h-full w-full flex-col overflow-hidden rounded-2xl border border-[#E3E0F4] bg-[#F6F7FB] text-left shadow-xs transition-all duration-200 hover:-translate-y-1 hover:border-[#4F46E5]/50 hover:shadow-md"
                >
                  <div className="relative aspect-[4/3] w-full overflow-hidden bg-[#EFF1F5]">
                    <img
                      src={resolveGalleryImgSrc(item.thumb_url)}
                      alt={item.title}
                      loading="lazy"
                      decoding="async"
                      className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
                    />
                  </div>
                  <div className="flex flex-1 flex-col gap-1 p-4">
                    <span className="text-[11px] font-semibold uppercase tracking-wide text-[#4F46E5]">
                      {item.category}
                    </span>
                    <h3
                      className="line-clamp-1 text-sm font-bold text-[#19274E]"
                      style={{ fontFamily: "'Mulish', sans-serif" }}
                    >
                      {item.title}
                    </h3>
                    {item.description && (
                      <p className="line-clamp-2 text-xs leading-5 text-[#464555]">
                        {item.description}
                      </p>
                    )}
                  </div>
                </button>
              </Reveal>
            ))}
          </div>
        )}
      </div>

      {/* Lightbox Modal */}
      {activeItem && lightboxIndex !== null && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={activeItem.title}
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#091940]/90 p-3 backdrop-blur-xs sm:p-6"
          onClick={() => setLightboxIndex(null)}
          onTouchStart={(e) => {
            touchStartX.current = e.touches[0]?.clientX ?? null;
          }}
          onTouchEnd={(e) => {
            if (touchStartX.current === null || visibleItems.length <= 1) return;
            const endX = e.changedTouches[0]?.clientX ?? touchStartX.current;
            const diff = touchStartX.current - endX;
            if (Math.abs(diff) > 45) {
              setLightboxIndex((prev) => {
                if (prev === null) return null;
                return diff > 0
                  ? (prev + 1) % visibleItems.length
                  : (prev - 1 + visibleItems.length) % visibleItems.length;
              });
            }
            touchStartX.current = null;
          }}
        >
          <div
            className="uc-public-page-enter relative flex max-h-[92vh] w-full max-w-4xl flex-col overflow-hidden rounded-2xl bg-white shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-[#E3E0F4] px-4 py-3 sm:px-6">
              <div className="min-w-0">
                <p className="text-xs font-semibold text-[#4F46E5]">{activeItem.category}</p>
                <h3
                  className="truncate text-base font-bold text-[#19274E]"
                  style={{ fontFamily: "'Mulish', sans-serif" }}
                >
                  {activeItem.title}
                </h3>
              </div>
              <div className="flex shrink-0 items-center gap-3">
                <span className="text-xs font-semibold text-[#464555] tabular-nums">
                  {lightboxIndex + 1} / {visibleItems.length}
                </span>
                <button
                  type="button"
                  onClick={() => setLightboxIndex(null)}
                  aria-label="Close lightbox"
                  className="inline-flex h-11 w-11 items-center justify-center rounded-lg border border-[#E3E0F4] text-[#19274E] hover:bg-[#F6F7FB]"
                >
                  <X className="size-5" aria-hidden="true" />
                </button>
              </div>
            </div>

            <div className="relative flex flex-1 items-center justify-center bg-[#19274E] p-2 sm:p-4">
              <img
                src={resolveGalleryImgSrc(activeItem.image_url)}
                alt={activeItem.title}
                className="max-h-[65vh] w-auto max-w-full rounded-lg object-contain"
              />
              {visibleItems.length > 1 && (
                <>
                  <button
                    type="button"
                    aria-label="Previous photograph"
                    onClick={() =>
                      setLightboxIndex(
                        (lightboxIndex - 1 + visibleItems.length) % visibleItems.length,
                      )
                    }
                    className="absolute left-3 top-1/2 flex h-11 w-11 -translate-y-1/2 items-center justify-center rounded-full bg-white/90 text-[#19274E] shadow-md transition hover:bg-white"
                  >
                    <ChevronLeft className="size-5" aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    aria-label="Next photograph"
                    onClick={() =>
                      setLightboxIndex((lightboxIndex + 1) % visibleItems.length)
                    }
                    className="absolute right-3 top-1/2 flex h-11 w-11 -translate-y-1/2 items-center justify-center rounded-full bg-white/90 text-[#19274E] shadow-md transition hover:bg-white"
                  >
                    <ChevronRight className="size-5" aria-hidden="true" />
                  </button>
                </>
              )}
            </div>

            {(activeItem.description || activeItem.event_date) && (
              <div className="border-t border-[#E3E0F4] bg-white px-4 py-3 text-sm text-[#464555] sm:px-6">
                {activeItem.description && <p>{activeItem.description}</p>}
                {activeItem.event_date && (
                  <p className="mt-1 text-xs font-medium text-[#19274E]">
                    Event Date: {activeItem.event_date}
                  </p>
                )}
              </div>
            )}
          </div>
        </div>
      )}
    </section>
  );
}
