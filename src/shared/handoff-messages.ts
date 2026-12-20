import type { ResolvedLanguage } from './i18n';

type Messages = [stale: string, unknown: string, confirm: string, large: string, scaled: string];

const messages: Record<ResolvedLanguage, Messages> = {
  en: [
    'The earlier PrintPilot PDF does not reflect changes here. Close it without sending, then use the envelope for this version.',
    'Transfer not confirmed. Check PrintPilot before trying again.',
    'Have you closed the previous PrintPilot draft without sending? Open this PDF in a new window?',
    'PrintPilot accepts PDFs up to 50 MiB.',
    'This large capture was resized to save memory.',
  ],
  tr: [
    'Önceki PrintPilot PDF’si buradaki değişiklikleri içermez. Göndermeden kapatın ve bu sürüm için zarf simgesine tıklayın.',
    'Aktarım doğrulanamadı. Tekrar denemeden önce PrintPilot’u kontrol edin.',
    'Önceki PrintPilot taslağını göndermeden kapattınız mı? Bu PDF yeni bir pencerede açılsın mı?',
    'PrintPilot en fazla 50 MiB büyüklüğünde PDF kabul eder.',
    'Bu büyük görüntü bellek tasarrufu için küçültüldü.',
  ],
  de: [
    'Die frühere PDF in PrintPilot enthält diese Änderungen nicht. Ohne Senden schließen und für diese Version den Umschlag wählen.',
    'Übertragung unbestätigt. Vor dem erneuten Versuch PrintPilot prüfen.',
    'Vorigen Entwurf ohne Senden geschlossen? Diese PDF in einem neuen Fenster öffnen?',
    'PrintPilot akzeptiert PDFs bis 50 MiB.',
    'Die große Aufnahme wurde verkleinert, um Speicher zu sparen.',
  ],
  fr: [
    'Le PDF précédent dans PrintPilot ne contient pas ces modifications. Fermez-le sans envoyer et cliquez sur l’enveloppe pour cette version.',
    'Transfert non confirmé. Vérifiez PrintPilot avant de réessayer.',
    'Avez-vous fermé le brouillon précédent sans l’envoyer ? Ouvrir ce PDF dans une nouvelle fenêtre ?',
    'PrintPilot accepte les PDF de 50 Mio maximum.',
    'Cette grande capture a été réduite pour économiser la mémoire.',
  ],
  es: [
    'El PDF anterior de PrintPilot no incluye estos cambios. Ciérralo sin enviar y usa el sobre para esta versión.',
    'Transferencia sin confirmar. Comprueba PrintPilot antes de reintentar.',
    '¿Has cerrado el borrador anterior sin enviarlo? ¿Abrir este PDF en una ventana nueva?',
    'PrintPilot admite PDF de hasta 50 MiB.',
    'Se redujo esta captura grande para ahorrar memoria.',
  ],
  pt_BR: [
    'O PDF anterior do PrintPilot não inclui estas alterações. Feche sem enviar e use o envelope para esta versão.',
    'Transferência não confirmada. Confira o PrintPilot antes de tentar novamente.',
    'Fechou o rascunho anterior sem enviar? Abrir este PDF em uma nova janela?',
    'O PrintPilot aceita PDFs de até 50 MiB.',
    'Esta captura grande foi reduzida para economizar memória.',
  ],
  it: [
    'Il PDF precedente in PrintPilot non contiene queste modifiche. Chiudilo senza inviare e usa la busta per questa versione.',
    'Trasferimento non confermato. Controlla PrintPilot prima di riprovare.',
    'Hai chiuso la bozza precedente senza inviarla? Aprire questo PDF in una nuova finestra?',
    'PrintPilot accetta PDF fino a 50 MiB.',
    'Questa acquisizione è stata ridotta per risparmiare memoria.',
  ],
  nl: [
    'De vorige pdf in PrintPilot bevat deze wijzigingen niet. Sluit zonder te verzenden en klik voor deze versie op de envelop.',
    'Overdracht niet bevestigd. Controleer PrintPilot voordat je het opnieuw probeert.',
    'Vorig concept gesloten zonder te verzenden? Deze pdf in een nieuw venster openen?',
    'PrintPilot accepteert pdf’s tot 50 MiB.',
    'Deze grote opname is verkleind om geheugen te besparen.',
  ],
  pl: [
    'Poprzedni PDF w PrintPilot nie zawiera tych zmian. Zamknij go bez wysyłania i użyj koperty dla tej wersji.',
    'Nie potwierdzono przesłania. Sprawdź PrintPilot przed ponowną próbą.',
    'Czy zamknięto poprzedni szkic bez wysyłania? Otworzyć ten PDF w nowym oknie?',
    'PrintPilot przyjmuje pliki PDF do 50 MiB.',
    'Zmniejszono duży zrzut, aby oszczędzić pamięć.',
  ],
  ro: [
    'PDF-ul anterior din PrintPilot nu include aceste modificări. Închide-l fără a trimite și folosește plicul pentru această versiune.',
    'Transfer neconfirmat. Verifică PrintPilot înainte de a încerca din nou.',
    'Ai închis ciorna anterioară fără a trimite? Deschizi acest PDF într-o fereastră nouă?',
    'PrintPilot acceptă fișiere PDF de până la 50 MiB.',
    'Captura a fost micșorată pentru a economisi memorie.',
  ],
  bg: [
    'Предишният PDF в PrintPilot не съдържа тези промени. Затворете го без изпращане и натиснете плика за тази версия.',
    'Прехвърлянето не е потвърдено. Проверете PrintPilot преди нов опит.',
    'Затворихте ли предишната чернова без изпращане? Да отворя ли този PDF в нов прозорец?',
    'PrintPilot приема PDF файлове до 50 MiB.',
    'Размерът на снимката е намален за пестене на памет.',
  ],
  cs: [
    'Předchozí PDF v PrintPilot neobsahuje tyto změny. Zavřete jej bez odeslání a pro tuto verzi klikněte na obálku.',
    'Přenos nepotvrzen. Před dalším pokusem zkontrolujte PrintPilot.',
    'Zavřeli jste předchozí koncept bez odeslání? Otevřít tento PDF v novém okně?',
    'PrintPilot přijímá PDF do 50 MiB.',
    'Velký snímek byl zmenšen pro úsporu paměti.',
  ],
  sv: [
    'Den tidigare PDF-filen i PrintPilot saknar ändringarna. Stäng den utan att skicka och välj kuvertet för den här versionen.',
    'Överföringen är inte bekräftad. Kontrollera PrintPilot innan du försöker igen.',
    'Har du stängt det tidigare utkastet utan att skicka? Öppna denna PDF i ett nytt fönster?',
    'PrintPilot tar emot PDF-filer på upp till 50 MiB.',
    'Den stora bilden har förminskats för att spara minne.',
  ],
  ja: [
    '以前の PrintPilot の PDF に変更は反映されません。送信せずに閉じて、封筒アイコンでこの版を開いてください。',
    '転送を確認できません。再試行の前に PrintPilot を確認してください。',
    '前の下書きを送信せずに閉じましたか？ この PDF を新しいウィンドウで開きますか？',
    'PrintPilot の PDF の上限は 50 MiB です。',
    'メモリ節約のため大きな画像を縮小しました。',
  ],
  ar: [
    'لا يتضمن ملف PDF السابق في PrintPilot هذه التغييرات. أغلقه دون إرسال واستخدم رمز الظرف لهذه النسخة.',
    'لم يتم تأكيد النقل. تحقق من PrintPilot قبل المحاولة مجددًا.',
    'هل أغلقت المسودة السابقة دون إرسالها؟ هل تريد فتح ملف PDF هذا في نافذة جديدة؟',
    'يقبل PrintPilot ملفات PDF بحجم يصل إلى 50 MiB.',
    'تم تصغير اللقطة الكبيرة لتوفير الذاكرة.',
  ],
};

export function handoffMessages(lang: ResolvedLanguage) {
  const [stale, unknown, confirm, large, scaled] = messages[lang];
  return { stale, unknown, confirm, large, scaled };
}
