// Art is loaded independently of pointer handling, so the bench can render while it decodes.
export function loadIllustration(name, onLoad) {
  const image = new Image();
  image.decoding = 'async';
  image.addEventListener('load', onLoad, { once: true });
  image.src = `/art/${name}.webp`;
  return image;
}
