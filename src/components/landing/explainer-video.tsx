type ExplainerVideoProps = {
  src: string;
  poster: string;
  title: string;
  description?: string;
  className?: string;
};

export function ExplainerVideo({
  src,
  poster,
  title,
  description,
  className,
}: ExplainerVideoProps) {
  return (
    <figure className={className}>
      <div className="surface-card-lg overflow-hidden p-1.5 sm:p-2">
        <video
          className="block w-full rounded-[1.15rem] bg-navy-950"
          controls
          playsInline
          preload="metadata"
          poster={poster}
          width={1920}
          height={1080}
        >
          <source src={src} type="video/mp4" />
        </video>
      </div>
      <figcaption className="sr-only">{title}</figcaption>
      {description ? (
        <p className="mt-3 text-center text-[13px] text-ink-500 sm:mt-4">
          {description}
        </p>
      ) : null}
    </figure>
  );
}