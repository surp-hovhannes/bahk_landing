// Astro fetches detail data during SSR, before Playwright can intercept it with page.route.
const nativeFetch = globalThis.fetch;
globalThis.fetch = async (input, init) => {
  const url = new URL(input instanceof Request ? input.url : input);
  if (url.href === 'https://api.fastandpray.app/api/icons/101/') {
    return Response.json({
      id: 101,
      title: 'Nativity of Christ',
      thumbnail_url: '/test-images/thumbnail.svg',
      image: '/test-images/original.svg',
    });
  }
  return nativeFetch(input, init);
};
