import type { UiLanguage } from './settings';

export type ResolvedLanguage = 'en' | 'tr';

export function resolveLanguage(pref: UiLanguage): ResolvedLanguage {
  if (pref === 'en' || pref === 'tr') return pref;
  const navLang =
    typeof navigator !== 'undefined' && navigator.language
      ? navigator.language.toLowerCase()
      : 'en';
  return navLang.startsWith('tr') ? 'tr' : 'en';
}

const EN = {
  appName: 'PrintPilot Full Page Capture',
  appSubtitle: '100% Free • Open Source • Local-first',
  // Popup
  popupCapturing: 'Capturing full page...',
  popupPreparing: 'Preparing page...',
  popupFrameProgress: 'Capturing section {current} of {total}...',
  popupSaving: 'Assembling capture...',
  popupDone: 'Capture complete! Opening preview...',
  popupDoneAutoDownload: 'Capture complete! Saved to Downloads.',
  popupCancel: 'Cancel',
  popupRetry: 'Capture Full Page',
  popupRestrictedTitle: 'Cannot capture this page',
  popupRestrictedBody:
    'Chrome and Edge restrict extensions on internal browser pages (chrome://, edge://) and the Extension Web Store. Open any regular website and try again.',
  popupErrorTitle: 'Capture failed',
  popupAutoSendOn: 'Auto-send to PrintPilot: ON',
  popupAutoSendOff: 'Auto-send to PrintPilot: OFF',
  popupAutoDownloadOn: 'Auto-download: {format}',
  popupOpenOptions: 'Settings',
  // Viewer
  viewerLoading: 'Stitching full page screenshot...',
  viewerNotFound: 'Capture not found or expired. Take a new full-page screenshot to preview it here.',
  viewerDownloadPng: 'PNG',
  viewerDownloadJpg: 'JPG',
  viewerDownloadPdf: 'Download PDF',
  viewerCopyImage: 'Copy',
  viewerCopied: 'Copied to clipboard',
  viewerCopiedResized: 'Copied to clipboard (resized for Google Docs 25M px limit)',
  viewerSendPrintPilot: 'Send with PrintPilot',
  viewerSendingPrintPilot: 'Sending to PrintPilot...',
  viewerSentSuccess: 'Opened in PrintPilot Send window with PDF attached!',
  viewerZoomFit: 'Fit width',
  viewerZoomActual: '100%',
  viewerPagesLabel: '{count} PDF page(s)',
  viewerDimensionsLabel: '{w} × {h} px',
  viewerPaperSizeLabel: 'Paper size',
  viewerSmartSplitBadge: 'Smart split',
  viewerSettings: 'Settings',
  viewerDelete: 'Delete',
  viewerPrivacyNote: 'Processed 100% locally in your browser. Nothing is uploaded.',
  viewerMacHint: 'PrintPilot for Windows • macOS/Linux coming soon',
  // Editor
  editorToggle: 'Edit',
  editorToolSelect: 'Hand',
  editorToolCrop: 'Crop',
  editorToolBlur: 'Blur',
  editorToolHighlight: 'Highlight',
  editorToolArrow: 'Arrow',
  editorToolRect: 'Box',
  editorToolText: 'Text',
  editorApplyCrop: 'Apply crop',
  editorCancelCrop: 'Cancel',
  editorClearCrop: 'Uncrop',
  editorUndo: 'Undo',
  editorRedo: 'Redo',
  editorResetAll: 'Reset',
  editorSizeS: 'S',
  editorSizeM: 'M',
  editorSizeL: 'L',
  editorTextPlaceholder: 'Type note… (Enter to place, Esc to cancel)',
  editorHintCrop: 'Drag to select crop area, then click Apply crop.',
  editorHintBlur: 'Drag over sensitive text or numbers to pixelate.',
  editorHintHighlight: 'Drag to highlight text or sections.',
  editorHintArrow: 'Drag from start to target to draw an arrow.',
  editorHintRect: 'Drag to draw a callout box.',
  editorHintText: 'Click anywhere on the screenshot to add a text note.',
  // PrintPilot modal
  modalNotRunningTitle: 'PrintPilot desktop app not detected',
  modalNotRunningBody:
    'Send captured PDFs directly via Gmail, Microsoft 365, SMTP, or WhatsApp in one click — without saving or attaching files manually.',
  modalNotRunningAlreadyInstalled:
    'Already installed? Make sure PrintPilot is running in the background and click Retry.',
  modalDownloadPrintPilot: 'Get PrintPilot (Free Trial)',
  modalRetrySend: 'Retry Connection',
  modalDownloadPdfInstead: 'Download PDF Instead',
  modalClose: 'Close',
  // Options
  optionsTitle: 'Settings',
  optionsSubtitle: 'All features are 100% free, open-source, and processed locally on your device.',
  optionsSaved: 'Saved',
  optionsPdfHeading: 'PDF export',
  optionsPdfDesc: 'Applies when downloading a PDF or sending pages to PrintPilot.',
  optionsPaperSize: 'Paper size',
  optionsPaperSizeDesc: 'Specify the page size and orientation for exported PDFs.',
  optionsPaperGroupCommon: 'Most Common',
  optionsPaperGroupIso: 'ISO Standard',
  optionsPaperGroupUs: 'US / North America',
  optionsPaperGroupContinuous: 'Continuous',
  optionsMargins: 'Page margins',
  optionsMarginsDesc: 'Whitespace around captured content on each PDF page.',
  optionsMarginNone: 'None (0 mm)',
  optionsMarginSmall: 'Small (6 mm)',
  optionsMarginNormal: 'Normal (12.7 mm)',
  optionsSmartSplit: 'Smart page splitting',
  optionsSmartSplitDesc:
    'Analyzes pixel rows near page breaks to avoid slicing lines of text in half.',
  optionsFreeBadge: 'Free',
  optionsUrlDate: 'Add URL and date/time',
  optionsUrlDateDesc: 'Prints the source webpage URL and capture timestamp at the top of every PDF page.',
  optionsPageNumbers: 'Show page numbers',
  optionsPageNumbersDesc: 'Adds subtle page numbering (e.g. 1 / 4) to the bottom of multi-page PDFs.',
  optionsImageHeading: 'Image export',
  optionsImageDesc: 'Default format and quality when saving full-page screenshots as images.',
  optionsImageFormat: 'Image format',
  optionsImageFormatDesc:
    'PNG is lossless and matches what is on screen. JPG uses compression for smaller file sizes.',
  optionsJpegQuality: 'JPEG quality',
  optionsJpegQualityDesc: 'Higher quality produces sharper text with slightly larger file sizes.',
  optionsDownloadsHeading: 'Downloads & Clipboard',
  optionsDownloadsDesc: 'Where files are saved and what happens after a capture.',
  optionsDownloadDir: 'Directory',
  optionsDownloadDirDesc:
    'Subfolder inside your Downloads folder (e.g. "screencaptures"). Leave blank for the default Downloads folder. Invalid characters are removed automatically.',
  optionsDownloadDirPlaceholder: 'screencaptures',
  optionsSaveAs: 'Save as',
  optionsSaveAsDesc:
    'Show a "Save as" dialog when downloading captures. Automatically disabled during auto-downloads.',
  optionsSaveAsAutoNote: 'Disabled while auto-download is enabled.',
  optionsAutoDownload: 'Auto-download files',
  optionsAutoDownloadDesc:
    'Automatically download your capture instead of opening the preview tab. Incompatible with Chrome’s "Ask where to save each file before downloading" setting.',
  optionsAutoDownloadFormat: 'Auto-download format',
  optionsAutoDownloadFormatDesc: 'Choose whether auto-downloaded captures are saved as an image or PDF.',
  optionsAutoDownloadFormatImage: 'Image ({format})',
  optionsAutoDownloadFormatPdf: 'PDF document',
  optionsGoogleDocsLimit: 'Fit copies to Google Docs limits',
  optionsGoogleDocsLimitDesc:
    'When copying a screenshot to your clipboard, automatically resize it if it exceeds the Google Docs copy-paste limit (25,000,000 pixels).',
  optionsPrintPilotHeading: 'PrintPilot Desktop Integration',
  optionsPrintPilotDesc:
    'Connect with PrintPilot for Windows to send captured PDFs via Email or WhatsApp in one click.',
  optionsAutoSend: 'Automatically open PrintPilot Send window after capture',
  optionsAutoSendDesc:
    'When enabled, capturing a full page immediately builds the PDF and attaches it inside PrintPilot’s Send window.',
  optionsBridgeStatus: 'Desktop connection',
  optionsBridgeConnected: 'Connected to PrintPilot v{version}',
  optionsBridgeDisconnected: 'Not detected on {url}',
  optionsBridgeTest: 'Test connection',
  optionsBridgeChecking: 'Checking...',
  optionsBridgeUrl: 'Local bridge URL',
  optionsBridgeUrlDesc: 'Loopback address used to talk locally to PrintPilot (never leaves your PC).',
  optionsGetPrintPilot: 'Learn more about PrintPilot',
  optionsCaptureHeading: 'Capture & Interface',
  optionsIframeScroll: 'Scroll inner iframes & framesets',
  optionsIframeScrollDesc:
    'Optional permission: allows scrolling and capturing full content inside embedded iframes or framesets. Turning off revokes the permission.',
  optionsIframePermDenied: 'Permission was not granted; iframe scrolling remains off.',
  optionsCaptureDelay: 'Scroll settle delay',
  optionsCaptureDelayDesc:
    'Wait time between frames (ms). Increase slightly if heavy pages miss lazy-loaded images.',
  optionsLanguage: 'Language',
  optionsLanguageDesc: 'Choose extension interface language.',
  optionsLangAuto: 'Automatic (browser language)',
  optionsFooterOpenSource: 'Open Source (MIT) on GitHub',
} as const;

export type I18nKey = keyof typeof EN;

const TR: Record<I18nKey, string> = {
  appName: 'PrintPilot Tam Sayfa Yakalama',
  appSubtitle: '%100 Ücretsiz • Açık Kaynak • Yerel Çalışır',
  // Popup
  popupCapturing: 'Tam sayfa yakalanıyor...',
  popupPreparing: 'Sayfa hazırlanıyor...',
  popupFrameProgress: 'Bölüm yakalanıyor: {current} / {total}...',
  popupSaving: 'Görüntü birleştiriliyor...',
  popupDone: 'Yakalama tamamlandı! Önizleme açılıyor...',
  popupDoneAutoDownload: 'Yakalama tamamlandı! İndirilenler’e kaydedildi.',
  popupCancel: 'İptal',
  popupRetry: 'Tam Sayfayı Yakala',
  popupRestrictedTitle: 'Bu sayfa yakalanamıyor',
  popupRestrictedBody:
    'Chrome ve Edge, tarayıcı iç sayfalarında (chrome://, edge://) ve eklenti mağazasında eklentileri kısıtlar. Normal bir web sitesi açıp tekrar deneyin.',
  popupErrorTitle: 'Yakalama başarısız',
  popupAutoSendOn: 'PrintPilot’a otomatik gönder: AÇIK',
  popupAutoSendOff: 'PrintPilot’a otomatik gönder: KAPALI',
  popupAutoDownloadOn: 'Otomatik indirme: {format}',
  popupOpenOptions: 'Ayarlar',
  // Viewer
  viewerLoading: 'Tam sayfa görüntüsü birleştiriliyor...',
  viewerNotFound: 'Yakalama bulunamadı veya süresi doldu. Yeni bir tam sayfa görüntüsü yakalayın.',
  viewerDownloadPng: 'PNG',
  viewerDownloadJpg: 'JPG',
  viewerDownloadPdf: 'PDF İndir',
  viewerCopyImage: 'Kopyala',
  viewerCopied: 'Panoya kopyalandı',
  viewerCopiedResized: 'Panoya kopyalandı (Google Docs 25M piksel sınırına göre ölçeklendi)',
  viewerSendPrintPilot: 'PrintPilot ile Gönder',
  viewerSendingPrintPilot: 'PrintPilot’a gönderiliyor...',
  viewerSentSuccess: 'PDF eklendi ve PrintPilot Gönder penceresi açıldı!',
  viewerZoomFit: 'Genişliğe sığdır',
  viewerZoomActual: '%100',
  viewerPagesLabel: '{count} PDF sayfası',
  viewerDimensionsLabel: '{w} × {h} px',
  viewerPaperSizeLabel: 'Kağıt boyutu',
  viewerSmartSplitBadge: 'Akıllı bölme',
  viewerSettings: 'Ayarlar',
  viewerDelete: 'Sil',
  viewerPrivacyNote: '%100 tarayıcınızda yerel olarak işlenir. Hiçbir veri yüklenmez.',
  viewerMacHint: 'PrintPilot Windows içindir • macOS/Linux yakında',
  // Editor
  editorToggle: 'Düzenle',
  editorToolSelect: 'Seç',
  editorToolCrop: 'Kırp',
  editorToolBlur: 'Bulanıklaştır',
  editorToolHighlight: 'Vurgula',
  editorToolArrow: 'Ok',
  editorToolRect: 'Kutu',
  editorToolText: 'Metin',
  editorApplyCrop: 'Kırpmayı uygula',
  editorCancelCrop: 'İptal',
  editorClearCrop: 'Kırpmayı kaldır',
  editorUndo: 'Geri al',
  editorRedo: 'Yinele',
  editorResetAll: 'Sıfırla',
  editorSizeS: 'K',
  editorSizeM: 'O',
  editorSizeL: 'B',
  editorTextPlaceholder: 'Not yazın… (Enter ile ekle, Esc ile iptal)',
  editorHintCrop: 'Kırpılacak alanı sürükleyip seçin, ardından Kırpmayı uygula’ya basın.',
  editorHintBlur: 'Gizlemek istediğiniz hassas metin veya rakamların üzerine sürükleyin.',
  editorHintHighlight: 'Vurgulamak istediğiniz alanın üzerine sürükleyin.',
  editorHintArrow: 'Başlangıçtan hedefe doğru sürükleyerek ok çizin.',
  editorHintRect: 'İşaretlemek için dikdörtgen kutu çizin.',
  editorHintText: 'Metin notu eklemek için görüntüde herhangi bir yere tıklayın.',
  // PrintPilot modal
  modalNotRunningTitle: 'PrintPilot masaüstü uygulaması algılanamadı',
  modalNotRunningBody:
    'Yakaladığınız PDF’leri dosya kaydedip eklemekle uğraşmadan tek tıkla Gmail, Microsoft 365, SMTP veya WhatsApp üzerinden gönderin.',
  modalNotRunningAlreadyInstalled:
    'Zaten kurulu mu? PrintPilot’un arka planda çalıştığından emin olun ve Tekrar Dene’ye basın.',
  modalDownloadPrintPilot: 'PrintPilot’u İndir (Ücretsiz Dene)',
  modalRetrySend: 'Bağlantıyı Tekrar Dene',
  modalDownloadPdfInstead: 'Bunun Yerine PDF İndir',
  modalClose: 'Kapat',
  // Options
  optionsTitle: 'Ayarlar',
  optionsSubtitle: 'Tüm özellikler %100 ücretsizdir, açık kaynaktır ve cihazınızda yerel çalışır.',
  optionsSaved: 'Kaydedildi',
  optionsPdfHeading: 'PDF dışa aktarma',
  optionsPdfDesc: 'PDF indirirken veya PrintPilot’a gönderirken geçerlidir.',
  optionsPaperSize: 'Kağıt boyutu',
  optionsPaperSizeDesc: 'Dışa aktarılan PDF’lerin sayfa boyutunu ve yönünü seçin.',
  optionsPaperGroupCommon: 'En Yaygın',
  optionsPaperGroupIso: 'ISO Standart',
  optionsPaperGroupUs: 'ABD / Kuzey Amerika',
  optionsPaperGroupContinuous: 'Tek Sayfa',
  optionsMargins: 'Sayfa kenar boşlukları',
  optionsMarginsDesc: 'Her PDF sayfasında yakalanan içeriğin etrafındaki boşluk.',
  optionsMarginNone: 'Yok (0 mm)',
  optionsMarginSmall: 'Dar (6 mm)',
  optionsMarginNormal: 'Normal (12.7 mm)',
  optionsSmartSplit: 'Akıllı sayfa bölme',
  optionsSmartSplitDesc:
    'Sayfa geçişlerindeki piksel satırlarını analiz ederek metin satırlarının ortadan kesilmesini önler.',
  optionsFreeBadge: 'Ücretsiz',
  optionsUrlDate: 'URL ve tarih/saat ekle',
  optionsUrlDateDesc: 'Her PDF sayfasının üstüne kaynak web adresini ve yakalama tarihini yazar.',
  optionsPageNumbers: 'Sayfa numaralarını göster',
  optionsPageNumbersDesc: 'Çok sayfalı PDF’lerin altına sayfa numarası (örn. 1 / 4) ekler.',
  optionsImageHeading: 'Görsel dışa aktarma',
  optionsImageDesc: 'Tam sayfa ekran görüntüsünü görsel olarak kaydederken kullanılan ayarlar.',
  optionsImageFormat: 'Görsel formatı',
  optionsImageFormatDesc:
    'PNG kayıpsızdır ve ekrandakiyle birebir aynıdır. JPG sıkıştırma kullanarak daha küçük dosya boyutu üretir.',
  optionsJpegQuality: 'JPEG kalitesi',
  optionsJpegQualityDesc: 'Daha yüksek kalite daha keskin metin ve biraz daha büyük dosya boyutu üretir.',
  optionsDownloadsHeading: 'İndirmeler ve Pano',
  optionsDownloadsDesc: 'Dosyaların nereye kaydedileceği ve yakalama sonrasında ne olacağı.',
  optionsDownloadDir: 'İndirme alt klasörü',
  optionsDownloadDirDesc:
    'İndirilenler klasörünüzün altında alt klasör belirtin (örn. "screencaptures"). Boş bırakırsanız doğrudan İndirilenler’e kaydeder. Geçersiz karakterler otomatik temizlenir.',
  optionsDownloadDirPlaceholder: 'screencaptures',
  optionsSaveAs: 'Farklı kaydet',
  optionsSaveAsDesc:
    'Dosya indirirken "Farklı kaydet" penceresini gösterir. Otomatik indirme açıkken devre dışı bırakılır.',
  optionsSaveAsAutoNote: 'Otomatik indirme açıkken devre dışıdır.',
  optionsAutoDownload: 'Dosyaları otomatik indir',
  optionsAutoDownloadDesc:
    'Önizleme sekmesini açmak yerine yakalamayı doğrudan indirir. Tarayıcının "İndirmeden önce her dosyanın nereye kaydedileceğini sor" ayarıyla uyumsuzdur.',
  optionsAutoDownloadFormat: 'Otomatik indirme formatı',
  optionsAutoDownloadFormatDesc: 'Otomatik indirilen yakalamaların görsel mi yoksa PDF mi olacağını seçin.',
  optionsAutoDownloadFormatImage: 'Görsel ({format})',
  optionsAutoDownloadFormatPdf: 'PDF belgesi',
  optionsGoogleDocsLimit: 'Pano kopyasını Google Docs sınırına sığdır',
  optionsGoogleDocsLimitDesc:
    'Ekran görüntüsünü panoya kopyalarken 25.000.000 piksel (Google Docs yapıştırma sınırı) aşılırsa görüntüyü otomatik küçültür.',
  optionsPrintPilotHeading: 'PrintPilot Masaüstü Entegrasyonu',
  optionsPrintPilotDesc:
    'Yakaladığınız PDF’leri tek tıkla E-posta veya WhatsApp ile göndermek için Windows PrintPilot uygulamasına bağlanın.',
  optionsAutoSend: 'Yakalama sonrası otomatik olarak PrintPilot Gönder penceresini aç',
  optionsAutoSendDesc:
    'Açık olduğunda, tam sayfa yakalanır yakalanmaz PDF oluşturulur ve PrintPilot Gönder ekranına eklenir.',
  optionsBridgeStatus: 'Masaüstü bağlantısı',
  optionsBridgeConnected: 'PrintPilot v{version} bağlı',
  optionsBridgeDisconnected: '{url} adresinde algılanamadı',
  optionsBridgeTest: 'Bağlantıyı test et',
  optionsBridgeChecking: 'Kontrol ediliyor...',
  optionsBridgeUrl: 'Yerel köprü adresi',
  optionsBridgeUrlDesc: 'PrintPilot ile yerel iletişim adresi (veriler bilgisayarınızdan dışarı çıkmaz).',
  optionsGetPrintPilot: 'PrintPilot hakkında daha fazla bilgi',
  optionsCaptureHeading: 'Yakalama ve Arayüz',
  optionsIframeScroll: 'İç iframe ve frameset kaydırma',
  optionsIframeScrollDesc:
    'İsteğe bağlı izin: gömülü iframe veya frameset içindeki kaydırılabilir içeriği tam sayfa yakalamanızı sağlar. Kapatıldığında izin geri alınır.',
  optionsIframePermDenied: 'İzin verilmedi; iframe kaydırma kapalı kalacaktır.',
  optionsCaptureDelay: 'Kaydırma bekleme süresi',
  optionsCaptureDelayDesc:
    'Kareler arası bekleme süresi (ms). Geç yüklenen görseller kaçıyorsa biraz artırabilirsiniz.',
  optionsLanguage: 'Dil',
  optionsLanguageDesc: 'Eklenti arayüz dilini seçin.',
  optionsLangAuto: 'Otomatik (tarayıcı dili)',
  optionsFooterOpenSource: 'GitHub’da Açık Kaynak (MIT)',
};

const DICT: Record<ResolvedLanguage, Record<I18nKey, string>> = { en: EN, tr: TR };

export function t(
  lang: ResolvedLanguage,
  key: I18nKey,
  vars?: Record<string, string | number>,
): string {
  let text = DICT[lang][key] ?? EN[key];
  if (vars) {
    for (const [k, v] of Object.entries(vars)) {
      text = text.replaceAll(`{${k}}`, String(v));
    }
  }
  return text;
}
