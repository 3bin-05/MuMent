import * as React from "react";

export interface OptimizedPictureProps
  extends Omit<React.ImgHTMLAttributes<HTMLImageElement>, "src" | "srcSet"> {
  /** Fallback image URL (WebP or standard raster). */
  src: string;
  /** Optional AVIF source or responsive `srcSet` string. */
  avifSrcSet?: string;
  /** Optional responsive WebP `srcSet` string. */
  webpSrcSet?: string;
  sizes?: string;
  width: number;
  height: number;
}

/**
 * Renders a `<picture>` element with AVIF preference and WebP fallback while
 * preserving the inner `<img>` layout behavior via `display: contents`.
 */
export const OptimizedPicture = React.forwardRef<HTMLImageElement, OptimizedPictureProps>(
  function OptimizedPicture(
    {
      src,
      avifSrcSet,
      webpSrcSet,
      sizes,
      width,
      height,
      decoding = "async",
      alt = "",
      ...imgProps
    },
    ref,
  ) {
    return (
      <picture className="contents">
        {avifSrcSet ? <source type="image/avif" srcSet={avifSrcSet} sizes={sizes} /> : null}
        {webpSrcSet ? <source type="image/webp" srcSet={webpSrcSet} sizes={sizes} /> : null}
        <img
          ref={ref}
          src={src}
          srcSet={webpSrcSet}
          sizes={sizes}
          width={width}
          height={height}
          decoding={decoding}
          alt={alt}
          {...imgProps}
        />
      </picture>
    );
  },
);
