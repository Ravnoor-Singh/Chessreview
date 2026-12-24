import type { Locale } from './index';

/**
 * Text of the privacy page. Not in the catalogues: English is part of every
 * page's download, and only this page needs it. A change here must match the
 * code and docs/PRIVACY.md.
 */
interface PrivacyText {
  title: string;
  description: string;
  intro: string;
  device: { heading: string; items: string[] };
  server: { heading: string; items: string[] };
  links: { heading: string; body: string };
  reports: { heading: string; body: string; toggle: string; blocked: string };
  remove: { heading: string; body: string; button: string; confirm: string; failed: string };
}

export const PRIVACY: Record<Locale, PrivacyText> = {
  en: {
    title: 'Privacy',
    description: 'What Chess Review stores, what it sends, and how to delete it.',
    intro:
      'Chess Review has no accounts, advertising, cookies or visitor statistics. Analysis and screenshot recognition run in your browser. Importing a game from Chess.com or Lichess is different: it goes through our server.',
    device: {
      heading: 'What stays on your device',
      items: [
        'Games you paste, positions you set up, and their analysis.',
        'Screenshots you import. They are read in the browser and not stored.',
        'Saved reviews, the position cache, your settings, your own background picture, and the last Chess.com username that led to a game.',
        'The app and engine files, so that it works offline.',
      ],
    },
    server: {
      heading: 'What goes through our server',
      items: [
        'When you import by username or link, the username or game ID goes to our server, which asks Chess.com or Lichess for the game.',
        'Answers can be kept for up to 8 days together with that username or game ID, so that the same request is not sent again.',
        'Your IP address is used to limit how many requests one visitor can make. The app does not write it to its log.',
        'If our server cannot get a game from Lichess, your browser asks lichess.org directly. Lichess then sees your IP address.',
        'The hosting provider (Vercel for our own site) can keep technical logs of every request, with your IP address and the address requested. For an import, that includes the username or game ID.',
      ],
    },
    links: {
      heading: 'Share links',
      body: 'A share link contains the whole game. It stands after the # sign, a part of the address that browsers do not send to a server. Anyone who has the link can read the game.',
    },
    reports: {
      heading: 'Error reports',
      body: 'When something breaks, the app sends a short report to our server: which part failed, the kind of error and its place in our program code, your browser’s name and version, and the app version. It never contains games, names, pictures or error messages.',
      toggle: 'Send error reports',
      blocked: 'Off, because your browser asks websites not to track you.',
    },
    remove: {
      heading: 'Delete your data',
      body: 'You can delete single reviews on the home page, and the engine files and position cache in the settings. This button deletes everything this site has stored in this browser: reviews, settings, background picture, username and offline files. It cannot be undone. The app files are downloaded again when you go on using the site.',
      button: 'Delete everything on this device',
      confirm: 'Click again to delete everything',
      failed:
        'Not everything could be deleted. Try again, or clear the data of this site in your browser’s settings.',
    },
  },
  hi: {
    title: 'निजता',
    description: 'Chess Review क्या सहेजता है, क्या भेजता है, और उसे कैसे मिटाएँ।',
    intro:
      'Chess Review में न खाता है, न विज्ञापन, न कुकी और न आगंतुकों के आँकड़े। विश्लेषण और स्क्रीनशॉट की पहचान आपके ब्राउज़र में ही होती है। Chess.com या Lichess से गेम आयात करना अलग है: वह हमारे सर्वर से होकर जाता है।',
    device: {
      heading: 'आपके डिवाइस पर क्या रहता है',
      items: [
        'आपके पेस्ट किए गेम, बनाई गई स्थितियाँ और उनका विश्लेषण।',
        'आयात किए गए स्क्रीनशॉट। वे ब्राउज़र में ही पढ़े जाते हैं और सहेजे नहीं जाते।',
        'सहेजी गई समीक्षाएँ, स्थिति कैश, आपकी सेटिंग्स, आपकी अपनी पृष्ठभूमि तस्वीर, और Chess.com का वह पिछला यूज़रनेम जिससे गेम मिला था।',
        'ऐप और इंजन की फ़ाइलें, ताकि वह ऑफ़लाइन चले।',
      ],
    },
    server: {
      heading: 'हमारे सर्वर से होकर क्या जाता है',
      items: [
        'यूज़रनेम या लिंक से आयात करने पर वह यूज़रनेम या गेम आईडी हमारे सर्वर पर जाता है, और सर्वर Chess.com या Lichess से गेम माँगता है।',
        'जवाब उस यूज़रनेम या गेम आईडी के साथ 8 दिन तक रखे जा सकते हैं, ताकि वही अनुरोध दोबारा न भेजना पड़े।',
        'आपका IP पता यह सीमित करने के काम आता है कि एक आगंतुक कितने अनुरोध कर सकता है। ऐप उसे अपने लॉग में नहीं लिखता।',
        'अगर हमारा सर्वर Lichess से गेम नहीं ला पाता, तो आपका ब्राउज़र सीधे lichess.org से माँगता है। तब Lichess को आपका IP पता दिखता है।',
        'होस्टिंग कंपनी (हमारी अपनी साइट के लिए Vercel) हर अनुरोध का तकनीकी लॉग रख सकती है, जिसमें आपका IP पता और माँगा गया वेब पता होता है। आयात के समय उसमें यूज़रनेम या गेम आईडी भी होता है।',
      ],
    },
    links: {
      heading: 'साझा लिंक',
      body: 'साझा लिंक में पूरा गेम होता है। वह # चिह्न के बाद रहता है, और पते का यह हिस्सा ब्राउज़र किसी सर्वर को नहीं भेजते। जिसके पास लिंक है, वह गेम पढ़ सकता है।',
    },
    reports: {
      heading: 'त्रुटि रिपोर्ट',
      body: 'कुछ ख़राब होने पर ऐप हमारे सर्वर को एक छोटी रिपोर्ट भेजता है: कौन-सा हिस्सा रुका, त्रुटि का प्रकार और हमारे प्रोग्राम कोड में उसकी जगह, आपके ब्राउज़र का नाम और संस्करण, और ऐप का संस्करण। उसमें गेम, नाम, तस्वीरें या त्रुटि संदेश कभी नहीं होते।',
      toggle: 'त्रुटि रिपोर्ट भेजें',
      blocked: 'बंद है, क्योंकि आपका ब्राउज़र वेबसाइटों से ट्रैक न करने को कहता है।',
    },
    remove: {
      heading: 'अपना डेटा मिटाएँ',
      body: 'अलग-अलग समीक्षाएँ होम पेज पर, और इंजन की फ़ाइलें व स्थिति कैश सेटिंग्स में मिटाए जा सकते हैं। यह बटन इस ब्राउज़र में इस साइट का सहेजा सब कुछ मिटाता है: समीक्षाएँ, सेटिंग्स, पृष्ठभूमि तस्वीर, यूज़रनेम और ऑफ़लाइन फ़ाइलें। इसे वापस नहीं लाया जा सकता। साइट का उपयोग जारी रखने पर ऐप की फ़ाइलें फिर से डाउनलोड होती हैं।',
      button: 'इस डिवाइस से सब कुछ मिटाएँ',
      confirm: 'सब कुछ मिटाने के लिए फिर से क्लिक करें',
      failed:
        'सब कुछ नहीं मिट पाया। फिर से कोशिश करें, या ब्राउज़र की सेटिंग्स में इस साइट का डेटा मिटाएँ।',
    },
  },
  es: {
    title: 'Privacidad',
    description: 'Qué guarda Chess Review, qué envía y cómo borrarlo.',
    intro:
      'Chess Review no tiene cuentas, publicidad, cookies ni estadísticas de visitas. El análisis y el reconocimiento de capturas se hacen en tu navegador. Importar una partida de Chess.com o Lichess es distinto: pasa por nuestro servidor.',
    device: {
      heading: 'Qué se queda en tu dispositivo',
      items: [
        'Las partidas que pegas, las posiciones que preparas y su análisis.',
        'Las capturas que importas. Se leen en el navegador y no se guardan.',
        'Las revisiones guardadas, la caché de posiciones, tus ajustes, tu propia imagen de fondo y el último usuario de Chess.com con el que se encontró una partida.',
        'Los archivos de la aplicación y del motor, para que funcione sin conexión.',
      ],
    },
    server: {
      heading: 'Qué pasa por nuestro servidor',
      items: [
        'Al importar por usuario o enlace, el nombre de usuario o el ID de la partida llega a nuestro servidor, que pide la partida a Chess.com o Lichess.',
        'Las respuestas pueden conservarse hasta 8 días junto con ese usuario o ID, para no repetir la misma petición.',
        'Tu dirección IP sirve para limitar cuántas peticiones puede hacer cada visitante. La aplicación no la escribe en su registro.',
        'Si nuestro servidor no puede obtener una partida de Lichess, tu navegador la pide directamente a lichess.org. Lichess ve entonces tu dirección IP.',
        'El proveedor de alojamiento (Vercel en nuestro propio sitio) puede guardar registros técnicos de cada petición, con tu dirección IP y la dirección solicitada. En una importación, esta incluye el usuario o el ID de la partida.',
      ],
    },
    links: {
      heading: 'Enlaces para compartir',
      body: 'Un enlace para compartir contiene la partida completa. Va detrás del signo #, una parte de la dirección que los navegadores no envían a ningún servidor. Cualquiera que tenga el enlace puede leer la partida.',
    },
    reports: {
      heading: 'Informes de errores',
      body: 'Cuando algo falla, la aplicación envía un breve informe a nuestro servidor: qué parte ha fallado, el tipo de error y su lugar en nuestro código, el nombre y la versión de tu navegador, y la versión de la aplicación. Nunca contiene partidas, nombres, imágenes ni mensajes de error.',
      toggle: 'Enviar informes de errores',
      blocked: 'Desactivado, porque tu navegador pide a los sitios web que no te rastreen.',
    },
    remove: {
      heading: 'Borrar tus datos',
      body: 'Puedes borrar revisiones sueltas en la página de inicio, y los archivos del motor y la caché de posiciones en los ajustes. Este botón borra todo lo que este sitio ha guardado en este navegador: revisiones, ajustes, imagen de fondo, usuario y archivos sin conexión. No se puede deshacer. Los archivos de la aplicación se descargan de nuevo si sigues usando el sitio.',
      button: 'Borrar todo en este dispositivo',
      confirm: 'Haz clic otra vez para borrar todo',
      failed:
        'No se pudo borrar todo. Inténtalo de nuevo o borra los datos de este sitio en los ajustes del navegador.',
    },
  },
  pa: {
    title: 'ਨਿੱਜਤਾ',
    description: 'Chess Review ਕੀ ਸੰਭਾਲਦਾ ਹੈ, ਕੀ ਭੇਜਦਾ ਹੈ, ਅਤੇ ਉਸ ਨੂੰ ਕਿਵੇਂ ਮਿਟਾਉਣਾ ਹੈ।',
    intro:
      'Chess Review ਵਿੱਚ ਨਾ ਖਾਤਾ ਹੈ, ਨਾ ਇਸ਼ਤਿਹਾਰ, ਨਾ ਕੁਕੀ ਅਤੇ ਨਾ ਹੀ ਆਉਣ ਵਾਲਿਆਂ ਦੇ ਅੰਕੜੇ। ਵਿਸ਼ਲੇਸ਼ਣ ਅਤੇ ਸਕ੍ਰੀਨਸ਼ੌਟ ਦੀ ਪਛਾਣ ਤੁਹਾਡੇ ਬ੍ਰਾਊਜ਼ਰ ਵਿੱਚ ਹੀ ਹੁੰਦੀ ਹੈ। Chess.com ਜਾਂ Lichess ਤੋਂ ਖੇਡ ਆਯਾਤ ਕਰਨਾ ਵੱਖਰਾ ਹੈ: ਉਹ ਸਾਡੇ ਸਰਵਰ ਰਾਹੀਂ ਜਾਂਦਾ ਹੈ।',
    device: {
      heading: 'ਤੁਹਾਡੇ ਡੀਵਾਈਸ ਤੇ ਕੀ ਰਹਿੰਦਾ ਹੈ',
      items: [
        'ਤੁਹਾਡੀਆਂ ਪੇਸਟ ਕੀਤੀਆਂ ਖੇਡਾਂ, ਬਣਾਈਆਂ ਸਥਿਤੀਆਂ ਅਤੇ ਉਹਨਾਂ ਦਾ ਵਿਸ਼ਲੇਸ਼ਣ।',
        'ਆਯਾਤ ਕੀਤੇ ਸਕ੍ਰੀਨਸ਼ੌਟ। ਉਹ ਬ੍ਰਾਊਜ਼ਰ ਵਿੱਚ ਹੀ ਪੜ੍ਹੇ ਜਾਂਦੇ ਹਨ ਅਤੇ ਸੰਭਾਲੇ ਨਹੀਂ ਜਾਂਦੇ।',
        'ਸੰਭਾਲੀਆਂ ਸਮੀਖਿਆਵਾਂ, ਸਥਿਤੀ ਕੈਸ਼, ਤੁਹਾਡੀਆਂ ਸੈਟਿੰਗਾਂ, ਤੁਹਾਡੀ ਆਪਣੀ ਪਿਛੋਕੜ ਤਸਵੀਰ, ਅਤੇ Chess.com ਦਾ ਉਹ ਪਿਛਲਾ ਯੂਜ਼ਰਨੇਮ ਜਿਸ ਨਾਲ ਖੇਡ ਮਿਲੀ ਸੀ।',
        'ਐਪ ਅਤੇ ਇੰਜਣ ਦੀਆਂ ਫ਼ਾਈਲਾਂ, ਤਾਂ ਜੋ ਉਹ ਔਫ਼ਲਾਈਨ ਚੱਲੇ।',
      ],
    },
    server: {
      heading: 'ਸਾਡੇ ਸਰਵਰ ਰਾਹੀਂ ਕੀ ਜਾਂਦਾ ਹੈ',
      items: [
        'ਯੂਜ਼ਰਨੇਮ ਜਾਂ ਲਿੰਕ ਨਾਲ ਆਯਾਤ ਕਰਨ ਤੇ ਉਹ ਯੂਜ਼ਰਨੇਮ ਜਾਂ ਖੇਡ ਆਈਡੀ ਸਾਡੇ ਸਰਵਰ ਤੇ ਜਾਂਦੀ ਹੈ, ਅਤੇ ਸਰਵਰ Chess.com ਜਾਂ Lichess ਤੋਂ ਖੇਡ ਮੰਗਦਾ ਹੈ।',
        'ਜਵਾਬ ਉਸ ਯੂਜ਼ਰਨੇਮ ਜਾਂ ਖੇਡ ਆਈਡੀ ਦੇ ਨਾਲ 8 ਦਿਨਾਂ ਤੱਕ ਰੱਖੇ ਜਾ ਸਕਦੇ ਹਨ, ਤਾਂ ਜੋ ਉਹੀ ਬੇਨਤੀ ਦੁਬਾਰਾ ਨਾ ਭੇਜਣੀ ਪਵੇ।',
        'ਤੁਹਾਡਾ IP ਪਤਾ ਇਹ ਸੀਮਤ ਕਰਨ ਲਈ ਵਰਤਿਆ ਜਾਂਦਾ ਹੈ ਕਿ ਇੱਕ ਵਿਅਕਤੀ ਕਿੰਨੀਆਂ ਬੇਨਤੀਆਂ ਕਰ ਸਕਦਾ ਹੈ। ਐਪ ਉਸ ਨੂੰ ਆਪਣੇ ਲੌਗ ਵਿੱਚ ਨਹੀਂ ਲਿਖਦੀ।',
        'ਜੇ ਸਾਡਾ ਸਰਵਰ Lichess ਤੋਂ ਖੇਡ ਨਹੀਂ ਲਿਆ ਸਕਦਾ, ਤਾਂ ਤੁਹਾਡਾ ਬ੍ਰਾਊਜ਼ਰ ਸਿੱਧਾ lichess.org ਤੋਂ ਮੰਗਦਾ ਹੈ। ਫਿਰ Lichess ਨੂੰ ਤੁਹਾਡਾ IP ਪਤਾ ਦਿਸਦਾ ਹੈ।',
        'ਹੋਸਟਿੰਗ ਕੰਪਨੀ (ਸਾਡੀ ਆਪਣੀ ਸਾਈਟ ਲਈ Vercel) ਹਰ ਬੇਨਤੀ ਦਾ ਤਕਨੀਕੀ ਲੌਗ ਰੱਖ ਸਕਦੀ ਹੈ, ਜਿਸ ਵਿੱਚ ਤੁਹਾਡਾ IP ਪਤਾ ਅਤੇ ਮੰਗਿਆ ਗਿਆ ਵੈੱਬ ਪਤਾ ਹੁੰਦਾ ਹੈ। ਆਯਾਤ ਵੇਲੇ ਉਸ ਵਿੱਚ ਯੂਜ਼ਰਨੇਮ ਜਾਂ ਖੇਡ ਆਈਡੀ ਵੀ ਹੁੰਦੀ ਹੈ।',
      ],
    },
    links: {
      heading: 'ਸਾਂਝੇ ਲਿੰਕ',
      body: 'ਸਾਂਝੇ ਲਿੰਕ ਵਿੱਚ ਪੂਰੀ ਖੇਡ ਹੁੰਦੀ ਹੈ। ਉਹ # ਨਿਸ਼ਾਨ ਤੋਂ ਬਾਅਦ ਹੁੰਦੀ ਹੈ, ਅਤੇ ਪਤੇ ਦਾ ਇਹ ਹਿੱਸਾ ਬ੍ਰਾਊਜ਼ਰ ਕਿਸੇ ਸਰਵਰ ਨੂੰ ਨਹੀਂ ਭੇਜਦੇ। ਜਿਸ ਕੋਲ ਲਿੰਕ ਹੈ, ਉਹ ਖੇਡ ਪੜ੍ਹ ਸਕਦਾ ਹੈ।',
    },
    reports: {
      heading: 'ਗਲਤੀ ਰਿਪੋਰਟਾਂ',
      body: 'ਕੁਝ ਖ਼ਰਾਬ ਹੋਣ ਤੇ ਐਪ ਸਾਡੇ ਸਰਵਰ ਨੂੰ ਇੱਕ ਛੋਟੀ ਰਿਪੋਰਟ ਭੇਜਦੀ ਹੈ: ਕਿਹੜਾ ਹਿੱਸਾ ਰੁਕਿਆ, ਗਲਤੀ ਦੀ ਕਿਸਮ ਅਤੇ ਸਾਡੇ ਪ੍ਰੋਗਰਾਮ ਕੋਡ ਵਿੱਚ ਉਸ ਦੀ ਥਾਂ, ਤੁਹਾਡੇ ਬ੍ਰਾਊਜ਼ਰ ਦਾ ਨਾਂ ਅਤੇ ਸੰਸਕਰਣ, ਅਤੇ ਐਪ ਦਾ ਸੰਸਕਰਣ। ਉਸ ਵਿੱਚ ਖੇਡਾਂ, ਨਾਂ, ਤਸਵੀਰਾਂ ਜਾਂ ਗਲਤੀ ਸੁਨੇਹੇ ਕਦੇ ਨਹੀਂ ਹੁੰਦੇ।',
      toggle: 'ਗਲਤੀ ਰਿਪੋਰਟਾਂ ਭੇਜੋ',
      blocked: 'ਬੰਦ ਹੈ, ਕਿਉਂਕਿ ਤੁਹਾਡਾ ਬ੍ਰਾਊਜ਼ਰ ਵੈੱਬਸਾਈਟਾਂ ਨੂੰ ਟ੍ਰੈਕ ਨਾ ਕਰਨ ਲਈ ਕਹਿੰਦਾ ਹੈ।',
    },
    remove: {
      heading: 'ਆਪਣਾ ਡੇਟਾ ਮਿਟਾਓ',
      body: 'ਇਕੱਲੀਆਂ ਸਮੀਖਿਆਵਾਂ ਹੋਮ ਪੰਨੇ ਤੇ, ਅਤੇ ਇੰਜਣ ਦੀਆਂ ਫ਼ਾਈਲਾਂ ਤੇ ਸਥਿਤੀ ਕੈਸ਼ ਸੈਟਿੰਗਾਂ ਵਿੱਚ ਮਿਟਾਏ ਜਾ ਸਕਦੇ ਹਨ। ਇਹ ਬਟਨ ਇਸ ਬ੍ਰਾਊਜ਼ਰ ਵਿੱਚ ਇਸ ਸਾਈਟ ਦਾ ਸੰਭਾਲਿਆ ਸਭ ਕੁਝ ਮਿਟਾਉਂਦਾ ਹੈ: ਸਮੀਖਿਆਵਾਂ, ਸੈਟਿੰਗਾਂ, ਪਿਛੋਕੜ ਤਸਵੀਰ, ਯੂਜ਼ਰਨੇਮ ਅਤੇ ਔਫ਼ਲਾਈਨ ਫ਼ਾਈਲਾਂ। ਇਸ ਨੂੰ ਵਾਪਸ ਨਹੀਂ ਲਿਆਂਦਾ ਜਾ ਸਕਦਾ। ਸਾਈਟ ਵਰਤਦੇ ਰਹਿਣ ਤੇ ਐਪ ਦੀਆਂ ਫ਼ਾਈਲਾਂ ਫਿਰ ਡਾਊਨਲੋਡ ਹੁੰਦੀਆਂ ਹਨ।',
      button: 'ਇਸ ਡੀਵਾਈਸ ਤੋਂ ਸਭ ਕੁਝ ਮਿਟਾਓ',
      confirm: 'ਸਭ ਕੁਝ ਮਿਟਾਉਣ ਲਈ ਫਿਰ ਕਲਿੱਕ ਕਰੋ',
      failed:
        'ਸਭ ਕੁਝ ਨਹੀਂ ਮਿਟਾਇਆ ਜਾ ਸਕਿਆ। ਫਿਰ ਕੋਸ਼ਿਸ਼ ਕਰੋ, ਜਾਂ ਬ੍ਰਾਊਜ਼ਰ ਦੀਆਂ ਸੈਟਿੰਗਾਂ ਵਿੱਚ ਇਸ ਸਾਈਟ ਦਾ ਡੇਟਾ ਮਿਟਾਓ।',
    },
  },
};
