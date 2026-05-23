/* ============================================================
   이미지 프리로더
   ============================================================
   - 사용: preloadImages([...urls], (loaded, total) => { ... })
   - 모든 이미지를 미리 로드해서 브라우저 캐시에 올림
   - 실패한 이미지는 그냥 넘김 (게임 진행에 치명적이지 않음)
   ============================================================ */

export function preloadImages(urls, onProgress) {
  let loaded = 0;
  const total = urls.length;
  onProgress?.(loaded, total);

  const promises = urls.map(url =>
    new Promise(resolve => {
      const img = new Image();
      const done = () => {
        loaded++;
        onProgress?.(loaded, total);
        resolve();
      };
      img.onload  = done;
      img.onerror = done;
      img.src = url;
    })
  );
  return Promise.all(promises);
}
