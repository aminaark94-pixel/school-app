/**
 * Converts one or more image data URLs (JPG/PNG) into a single clean PDF data URL
 * using html2pdf.js so parents can view or download one unified PDF.
 */
export async function imagesToPdfDataUrl(
  imageDataUrls: string[],
  title = 'Daily Diary & Classwork'
): Promise<string> {
  if (imageDataUrls.length === 0) {
    throw new Error('No images provided');
  }

  const container = document.createElement('div');
  container.style.width = '794px';
  container.style.background = '#ffffff';
  container.style.padding = '16px';
  container.style.boxSizing = 'border-box';

  imageDataUrls.forEach((src, index) => {
    const page = document.createElement('div');
    page.style.marginBottom = index < imageDataUrls.length - 1 ? '16px' : '0';
    if (index < imageDataUrls.length - 1) {
      page.style.pageBreakAfter = 'always';
    }

    if (index === 0 && title) {
      const heading = document.createElement('div');
      heading.textContent = title;
      heading.style.fontFamily = 'sans-serif';
      heading.style.fontSize = '14px';
      heading.style.fontWeight = '700';
      heading.style.color = '#0F172A';
      heading.style.marginBottom = '10px';
      page.appendChild(heading);
    }

    const img = document.createElement('img');
    img.src = src;
    img.style.width = '100%';
    img.style.height = 'auto';
    img.style.display = 'block';
    img.style.borderRadius = '8px';
    page.appendChild(img);

    container.appendChild(page);
  });

  // Wait for all images to decode so html2canvas captures them reliably
  await Promise.all(
    Array.from(container.querySelectorAll('img')).map(
      (img) =>
        new Promise<void>((resolve) => {
          if (img.complete) return resolve();
          img.onload = () => resolve();
          img.onerror = () => resolve();
        })
    )
  );

  const html2pdfModule = await import('html2pdf.js');
  const html2pdf = (html2pdfModule.default || html2pdfModule) as (el?: HTMLElement) => {
    set: (opt: object) => {
      from: (el: HTMLElement) => {
        outputPdf: (type: string) => Promise<string>;
      };
    };
  };

  const dataUri = await html2pdf()
    .set({
      margin: [8, 8, 8, 8],
      image: { type: 'jpeg', quality: 0.92 },
      html2canvas: { scale: 1.5, useCORS: true, logging: false },
      jsPDF: { unit: 'mm', format: 'a4', orientation: 'portrait' },
    })
    .from(container)
    .outputPdf('datauristring');

  return dataUri;
}
