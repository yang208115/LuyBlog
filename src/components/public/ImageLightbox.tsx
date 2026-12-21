import { ChevronLeft, ChevronRight, X } from "lucide-react";
import { useEffect, useRef, useSyncExternalStore } from "react";
import { createPortal } from "react-dom";

const subscribeNoop = () => () => {};
const getClientSnapshot = () => true;
const getServerSnapshot = () => false;

export function ImageLightbox({
  images,
  index,
  onClose,
  onIndexChange,
}: {
  images: string[];
  index: number | null;
  onClose: () => void;
  onIndexChange: (nextIndex: number) => void;
}) {
  const isClient = useSyncExternalStore(subscribeNoop, getClientSnapshot, getServerSnapshot);
  const currentImage = index !== null ? images[index] : undefined;
  const isOpen = index !== null && Boolean(currentImage);
  const ignoreBackdropClickRef = useRef(false);

  useEffect(() => {
    if (!isOpen || index === null) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        onClose();
      }
      if (e.key === "ArrowLeft") {
        e.preventDefault();
        if (index > 0) onIndexChange(index - 1);
      }
      if (e.key === "ArrowRight") {
        e.preventDefault();
        if (index < images.length - 1) onIndexChange(index + 1);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [images.length, index, isOpen, onClose, onIndexChange]);

  useEffect(() => {
    if (!isOpen || typeof document === "undefined") return;
    ignoreBackdropClickRef.current = false;

    const prevOverflow = document.body.style.overflow;
    const prevPaddingRight = document.body.style.paddingRight;
    const scrollbarWidth = window.innerWidth - document.documentElement.clientWidth;

    document.body.style.overflow = "hidden";
    if (scrollbarWidth > 0) {
      const currentPaddingRight = Number.parseFloat(window.getComputedStyle(document.body).paddingRight) || 0;
      document.body.style.paddingRight = `${currentPaddingRight + scrollbarWidth}px`;
    }

    return () => {
      document.body.style.overflow = prevOverflow;
      document.body.style.paddingRight = prevPaddingRight;
      ignoreBackdropClickRef.current = false;
    };
  }, [isOpen]);

  if (!isClient || typeof document === "undefined" || index === null || !currentImage) return null;

  return createPortal(
    <div
      className="fixed inset-0 z-[60] flex items-center justify-center overscroll-contain bg-[#0d0f16]/90 p-4 backdrop-blur-md"
      role="dialog"
      aria-modal="true"
      aria-label="图片预览"
      onPointerDown={(e) => {
        ignoreBackdropClickRef.current = e.target !== e.currentTarget;
      }}
      onClick={(e) => {
        const shouldIgnore = ignoreBackdropClickRef.current;
        ignoreBackdropClickRef.current = false;
        e.stopPropagation();
        if (!shouldIgnore && e.target === e.currentTarget) {
          onClose();
        }
      }}
    >
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          ignoreBackdropClickRef.current = false;
          onClose();
        }}
        aria-label="关闭灯箱"
        className="absolute top-4 right-4 z-10 cursor-pointer rounded-full bg-white/10 p-2 text-white transition-colors hover:bg-white/20"
      >
        <X className="h-5 w-5" />
      </button>

      {images.length > 1 && index > 0 && (
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            ignoreBackdropClickRef.current = false;
            onIndexChange(index - 1);
          }}
          aria-label="上一张"
          className="absolute left-4 z-10 cursor-pointer rounded-full bg-white/10 p-2.5 text-white transition-colors hover:bg-white/20"
        >
          <ChevronLeft className="h-5 w-5" />
        </button>
      )}

      <img
        src={currentImage}
        alt=""
        className="max-h-[88vh] max-w-[92vw] rounded-xl border border-white/10 object-contain shadow-2xl"
      />

      {images.length > 1 && index < images.length - 1 && (
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            ignoreBackdropClickRef.current = false;
            onIndexChange(index + 1);
          }}
          aria-label="下一张"
          className="absolute right-4 z-10 cursor-pointer rounded-full bg-white/10 p-2.5 text-white transition-colors hover:bg-white/20"
        >
          <ChevronRight className="h-5 w-5" />
        </button>
      )}

      {images.length > 1 && (
        <span className="absolute bottom-4 rounded-full bg-black/50 px-3 py-1 font-mono text-xs text-white">
          {index + 1} / {images.length}
        </span>
      )}
    </div>,
    document.body,
  );
}
