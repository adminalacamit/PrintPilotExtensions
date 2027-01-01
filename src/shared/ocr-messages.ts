import type { ResolvedLanguage } from './i18n';

type Messages = [
  button: string,
  area: string,
  title: string,
  language: string,
  auto: string,
  downloading: string,
  reading: string,
  empty: string,
  failed: string,
  downloadFailed: string,
  note: string,
  unsure: string,
];

const messages: Record<ResolvedLanguage, Messages> = {
  en: [
    'Copy text', 'Copy text from an area', 'Text in this capture', 'Text language', 'Detect automatically', 'Downloading the language file ({mb} MB, first use only)...',
    'Reading text... {percent}%', 'No text found. Check the text language.', 'The text could not be read.',
    'The language file could not be downloaded. Check your internet connection and try again.',
    'The text is read on this computer. Your capture is not uploaded. Check the result for mistakes.',
    'The text may be in another language. Choose it here.',
  ],
  tr: [
    'Metni kopyala', 'Alandaki metni kopyala', 'Bu görüntüdeki metin', 'Metnin dili', 'Otomatik algıla', 'Dil dosyası indiriliyor ({mb} MB, yalnızca ilk kullanımda)...',
    'Metin okunuyor... %{percent}', 'Metin bulunamadı. Metnin dilini kontrol edin.', 'Metin okunamadı.',
    'Dil dosyası indirilemedi. İnternet bağlantınızı kontrol edip yeniden deneyin.',
    'Metin bu bilgisayarda okunur. Görüntünüz hiçbir yere yüklenmez. Sonuçta hata olup olmadığını kontrol edin.',
    'Metin başka bir dilde olabilir. Dili buradan seçin.',
  ],
  de: [
    'Text kopieren', 'Text aus Bereich kopieren', 'Text in dieser Aufnahme', 'Textsprache', 'Automatisch erkennen', 'Sprachdatei wird geladen ({mb} MB, nur beim ersten Mal)...',
    'Text wird erkannt... {percent} %', 'Kein Text gefunden. Prüfen Sie die Textsprache.', 'Der Text konnte nicht erkannt werden.',
    'Die Sprachdatei konnte nicht geladen werden. Prüfen Sie die Internetverbindung und versuchen Sie es erneut.',
    'Die Texterkennung läuft auf diesem Computer. Ihre Aufnahme wird nicht hochgeladen. Prüfen Sie das Ergebnis auf Fehler.',
    'Der Text könnte in einer anderen Sprache sein. Wählen Sie sie hier aus.',
  ],
  fr: [
    'Copier le texte', 'Copier le texte d’une zone', 'Texte de cette capture', 'Langue du texte', 'Détection automatique', 'Téléchargement du fichier de langue ({mb} Mo, première utilisation seulement)...',
    'Lecture du texte... {percent} %', 'Aucun texte trouvé. Vérifiez la langue du texte.', 'Le texte n’a pas pu être lu.',
    'Le fichier de langue n’a pas pu être téléchargé. Vérifiez votre connexion Internet et réessayez.',
    'Le texte est lu sur cet ordinateur. Votre capture n’est pas envoyée. Vérifiez le résultat.',
    'Le texte est peut-être dans une autre langue. Choisissez-la ici.',
  ],
  es: [
    'Copiar texto', 'Copiar texto de un área', 'Texto de esta captura', 'Idioma del texto', 'Detectar automáticamente', 'Descargando el archivo de idioma ({mb} MB, solo la primera vez)...',
    'Leyendo el texto... {percent} %', 'No se encontró texto. Comprueba el idioma del texto.', 'No se pudo leer el texto.',
    'No se pudo descargar el archivo de idioma. Comprueba la conexión a Internet e inténtalo de nuevo.',
    'El texto se lee en este equipo. Tu captura no se sube. Revisa el resultado por si hay errores.',
    'El texto puede estar en otro idioma. Elígelo aquí.',
  ],
  pt_BR: [
    'Copiar texto', 'Copiar texto de uma área', 'Texto desta captura', 'Idioma do texto', 'Detectar automaticamente', 'Baixando o arquivo de idioma ({mb} MB, só no primeiro uso)...',
    'Lendo o texto... {percent}%', 'Nenhum texto encontrado. Verifique o idioma do texto.', 'Não foi possível ler o texto.',
    'Não foi possível baixar o arquivo de idioma. Verifique a conexão com a Internet e tente novamente.',
    'O texto é lido neste computador. Sua captura não é enviada. Confira se há erros no resultado.',
    'O texto pode estar em outro idioma. Escolha-o aqui.',
  ],
  it: [
    'Copia testo', 'Copia testo da un’area', 'Testo in questa cattura', 'Lingua del testo', 'Rileva automaticamente', 'Download del file della lingua ({mb} MB, solo al primo utilizzo)...',
    'Lettura del testo... {percent}%', 'Nessun testo trovato. Controlla la lingua del testo.', 'Impossibile leggere il testo.',
    'Impossibile scaricare il file della lingua. Controlla la connessione a Internet e riprova.',
    'Il testo viene letto su questo computer. La cattura non viene caricata. Controlla che il risultato sia corretto.',
    'Il testo potrebbe essere in un’altra lingua. Sceglila qui.',
  ],
  nl: [
    'Tekst kopiëren', 'Tekst uit een gebied kopiëren', 'Tekst in deze opname', 'Taal van de tekst', 'Automatisch detecteren', 'Taalbestand downloaden ({mb} MB, alleen de eerste keer)...',
    'Tekst lezen... {percent}%', 'Geen tekst gevonden. Controleer de taal van de tekst.', 'De tekst kon niet worden gelezen.',
    'Het taalbestand kon niet worden gedownload. Controleer je internetverbinding en probeer het opnieuw.',
    'De tekst wordt op deze computer gelezen. Je opname wordt niet geüpload. Controleer het resultaat op fouten.',
    'De tekst is misschien in een andere taal. Kies die hier.',
  ],
  pl: [
    'Kopiuj tekst', 'Kopiuj tekst z obszaru', 'Tekst na tym zrzucie', 'Język tekstu', 'Wykryj automatycznie', 'Pobieranie pliku językowego ({mb} MB, tylko za pierwszym razem)...',
    'Odczytywanie tekstu... {percent}%', 'Nie znaleziono tekstu. Sprawdź język tekstu.', 'Nie udało się odczytać tekstu.',
    'Nie udało się pobrać pliku językowego. Sprawdź połączenie z internetem i spróbuj ponownie.',
    'Tekst jest odczytywany na tym komputerze. Zrzut nie jest nigdzie przesyłany. Sprawdź, czy wynik nie zawiera błędów.',
    'Tekst może być w innym języku. Wybierz go tutaj.',
  ],
  ro: [
    'Copiază textul', 'Copiază textul dintr-o zonă', 'Textul din această captură', 'Limba textului', 'Detectare automată', 'Se descarcă fișierul de limbă ({mb} MB, doar la prima utilizare)...',
    'Se citește textul... {percent}%', 'Nu s-a găsit text. Verifică limba textului.', 'Textul nu a putut fi citit.',
    'Fișierul de limbă nu a putut fi descărcat. Verifică conexiunea la internet și încearcă din nou.',
    'Textul este citit pe acest computer. Captura nu este încărcată. Verifică dacă rezultatul conține greșeli.',
    'Textul poate fi în altă limbă. Alege limba aici.',
  ],
  bg: [
    'Копирай текста', 'Копирай текст от област', 'Текст в тази снимка', 'Език на текста', 'Автоматично разпознаване', 'Изтегляне на езиковия файл ({mb} MB, само първия път)...',
    'Разчитане на текста... {percent}%', 'Не е намерен текст. Проверете езика на текста.', 'Текстът не можа да бъде разчетен.',
    'Езиковият файл не можа да бъде изтеглен. Проверете интернет връзката и опитайте отново.',
    'Текстът се разчита на този компютър. Снимката не се качва никъде. Проверете резултата за грешки.',
    'Текстът може да е на друг език. Изберете го тук.',
  ],
  cs: [
    'Kopírovat text', 'Kopírovat text z oblasti', 'Text na tomto snímku', 'Jazyk textu', 'Rozpoznat automaticky', 'Stahování jazykového souboru ({mb} MB, jen při prvním použití)...',
    'Čtení textu... {percent} %', 'Nebyl nalezen žádný text. Zkontrolujte jazyk textu.', 'Text se nepodařilo přečíst.',
    'Jazykový soubor se nepodařilo stáhnout. Zkontrolujte připojení k internetu a zkuste to znovu.',
    'Text se čte v tomto počítači. Snímek se nikam nenahrává. Zkontrolujte, zda výsledek neobsahuje chyby.',
    'Text může být v jiném jazyce. Vyberte ho zde.',
  ],
  sv: [
    'Kopiera text', 'Kopiera text från ett område', 'Text i den här bilden', 'Textens språk', 'Identifiera automatiskt', 'Laddar ner språkfilen ({mb} MB, bara första gången)...',
    'Läser text... {percent} %', 'Ingen text hittades. Kontrollera textens språk.', 'Texten kunde inte läsas.',
    'Språkfilen kunde inte laddas ner. Kontrollera internetanslutningen och försök igen.',
    'Texten läses på den här datorn. Bilden laddas inte upp. Kontrollera att resultatet stämmer.',
    'Texten kan vara på ett annat språk. Välj det här.',
  ],
  ja: [
    'テキストをコピー', '選択範囲のテキストをコピー', 'この画像のテキスト', 'テキストの言語', '自動検出', '言語ファイルをダウンロード中（{mb} MB、初回のみ）...',
    'テキストを読み取り中... {percent}%', 'テキストが見つかりません。テキストの言語を確認してください。', 'テキストを読み取れませんでした。',
    '言語ファイルをダウンロードできませんでした。インターネット接続を確認して、もう一度お試しください。',
    'テキストはこのコンピューター上で読み取られます。画像はアップロードされません。結果に誤りがないか確認してください。',
    '別の言語のテキストかもしれません。ここで言語を選択してください。',
  ],
  ar: [
    'نسخ النص', 'نسخ النص من منطقة محددة', 'النص في هذه اللقطة', 'لغة النص', 'كشف تلقائي', 'جارٍ تنزيل ملف اللغة ({mb} MB، عند أول استخدام فقط)...',
    'جارٍ قراءة النص... {percent}%', 'لم يتم العثور على نص. تحقق من لغة النص.', 'تعذرت قراءة النص.',
    'تعذر تنزيل ملف اللغة. تحقق من اتصال الإنترنت وحاول مرة أخرى.',
    'تتم قراءة النص على هذا الكمبيوتر. لا يتم رفع لقطتك. تحقق من خلو النتيجة من الأخطاء.',
    'قد يكون النص بلغة أخرى. اخترها من هنا.',
  ],
};

export function ocrMessages(lang: ResolvedLanguage) {
  const [button, area, title, language, auto, downloading, reading, empty, failed, downloadFailed, note, unsure] = messages[lang];
  return { button, area, title, language, auto, downloading, reading, empty, failed, downloadFailed, note, unsure };
}
