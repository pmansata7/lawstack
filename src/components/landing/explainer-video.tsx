type ExplainerVideoProps = {
  src: string;
  poster: string;
  title: string;
  description?: string;
  /** Secondary line under the caption (e.g. privacy note separate from video metadata). */
  captionNote?: string;
  className?: string;
};

export function ExplainerVideo({
  src,
  poster,
  title,
  description,
  captionNote,
  className,
}: ExplainerVideoProps) {
  const hasCaption = Boolean(description || captionNote);

  return (
    <figure className={className}>
      <div className="surface-card-lg overflow-hidden p-1.5 sm:p-2">
        <video
          className="block w-full rounded-[1.15rem] bg-navy-950"
          controls
          playsInline
          preload="none"
          poster={poster}
          width={1920}
          height={1080}
        >
          <source src={src} type="video/mp4" />
        </video>
      </div>
      <figcaption className="sr-only">{title}</figcaption>
      {hasCaption ? (
        <div className="mt-3 space-y-1 text-center sm:mt-4">
          {description ? (
            <p className="text-[13px] font-medium text-ink-600">{description}</p>
          ) : null}
          {captionNote ? (
            <p className="text-[12px] leading-relaxed text-ink-500">{captionNote}</p>
          ) : null}
        </div>
      ) : null}
    </figure>
  );
}