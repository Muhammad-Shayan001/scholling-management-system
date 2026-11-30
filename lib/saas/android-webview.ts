'use client';

export function isAndroidWebView(): boolean {
  if (typeof window === 'undefined') return false;
  const ua = navigator.userAgent || '';
  return /wv|Android.*Version\/\d+/i.test(ua) || typeof (window as any).Android !== 'undefined';
}

export function downloadBlobSafely(blob: Blob, filename: string): void {
  if (typeof window === 'undefined') return;

  const androidBridge = (window as any).Android;
  if (androidBridge && typeof androidBridge.saveBase64File === 'function') {
    const reader = new FileReader();
    reader.onloadend = () => {
      const base64 = (reader.result as string)?.split(',')[1];
      if (base64) {
        androidBridge.saveBase64File(base64, filename, blob.type || 'application/pdf');
      }
    };
    reader.readAsDataURL(blob);
    return;
  }

  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.style.display = 'none';
  document.body.appendChild(a);
  a.click();
  setTimeout(() => {
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  }, 1000);
}
