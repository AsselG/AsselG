import type { Lang } from './types';

/**
 * The privacy notes (/privacy). Every sentence describes what the code does today: when storage, cookies, sharing or
 * hosting change, change this text in the same commit. Days come from config; cookie days from lib/http.ts.
 */
export interface PrivacyVars { party: number; plan: number; cookie: number }
export interface PrivacyText {
  title: string; intro: string; keep: string; who: string; gone: string;
  uses: { id: string; title: string; keep: string; who: string; gone: string }[];
  more: { title: string; text: string[] }[];
  contactTitle: string; contact: (to: string) => string; noContact: string; rights: string; updated: string;
}

export const PRIVACY: Record<Lang, (v: PrivacyVars) => PrivacyText> = {
  en: (v) => ({
    title: 'Privacy notes', intro: 'What Kiddu keeps, who can see it and when it is deleted, in plain words.',
    keep: 'We keep', who: 'Who sees it', gone: 'Deleted',
    uses: [
      { id: 'look', title: 'Looking at the map', keep: 'Nothing about you. If you tap “Near me”, your location is used on your phone only.', who: 'Nobody.', gone: 'Nothing to delete.' },
      { id: 'party', title: 'Birthday invitations', keep: 'What the host writes (first names, age, date, place, picture) and what families answer (coming or not, food, brothers and sisters, adults, the parent’s first name, notes and questions). Location and camera data are removed from pictures.', who: 'Anyone with the link sees the invitation, the children’s first names, who is coming and their food. The page shows notes, the number of adults and the parent’s name only to the host. A question is shown to everyone once the host answers it.', gone: `${v.party} days after the party, or earlier if the host deletes it.` },
      { id: 'plan', title: 'Plans with friends', keep: 'Title, place, date, note, and the first name and answer of each person.', who: 'Anyone with the link, or only the class or friends you choose.', gone: `${v.plan} days after the plan.` },
      { id: 'family', title: 'Your family profile (optional)', keep: 'A parent’s first name, children’s ages, interests, languages, your classes, connected families and casal weeks. Never children’s names.', who: 'Families in your class see your first name and your children’s ages. Families you connect with also see your interests and languages. Your casal weeks stay private unless you share them with friends.', gone: 'When you tap “Delete my family”. It has no end date until then. A class’s name and invitation link stay after families leave. Birthday events are separate and follow their own date.' },
    ],
    more: [
      { title: 'Allergies and other sensitive notes', text: ['Write only what the host needs to keep your child safe. For a serious allergy, also tell the host in person.'] },
      { title: 'Who else is involved', text: [
        'The person who runs Kiddu can open what is stored, including notes, to fix problems.',
        'Netlify hosts the site and stores this information in the United States. Like any host, it handles technical data such as your IP address.',
        'Map pictures come from OpenStreetMap, which receives your IP address when you open a map. WhatsApp and Google Maps open only when you tap them.',
        'We do not sell or share your information for advertising. AI helps us read public event listings; it is never given your family’s information.'] },
      { title: 'Cookies', text: [`Only the ones that let this phone remember your family, plans and events, for up to ${v.cookie} days. None of them track you.`] },
      { title: 'Children', text: ['Kiddu is for parents. Please add first names only, and avoid photos in which children can be recognised.'] },
    ],
    contactTitle: 'Your choices', contact: (to) => `To see, correct or delete something, write to ${to}.`,
    noContact: 'You can change an answer on the invitation, and the host can delete any answer or the whole event. For anything else, ask the parent who shared Kiddu with you to pass it on to the person who runs it.',
    rights: 'You can also complain to the Spanish data protection agency (aepd.es).', updated: 'Last updated: 28 December 2026',
  }),
  ca: (v) => ({
    title: 'Notes de privacitat', intro: 'Què guarda Kiddu, qui ho pot veure i quan s’esborra, amb paraules clares.',
    keep: 'Guardem', who: 'Qui ho veu', gone: 'S’esborra',
    uses: [
      { id: 'look', title: 'Mirar el mapa', keep: 'Res sobre tu. Si toques «A prop meu», la teva ubicació només s’utilitza al teu mòbil.', who: 'Ningú.', gone: 'No hi ha res per esborrar.' },
      { id: 'party', title: 'Invitacions d’aniversari', keep: 'El que escriu l’amfitrió (noms de pila, edat, data, lloc, imatge) i el que responen les famílies (si venen, menjar, germans, adults, nom de pila del pare o la mare, notes i preguntes). De les imatges se n’esborren les dades de lloc i de càmera.', who: 'Qualsevol persona amb l’enllaç veu la invitació, els noms de pila dels nens, qui ve i què menja. La pàgina només mostra les notes, el nombre d’adults i el nom del pare o la mare a l’amfitrió. Una pregunta la veu tothom quan l’amfitrió la respon.', gone: `${v.party} dies després de la festa, o abans si l’amfitrió l’esborra.` },
      { id: 'plan', title: 'Plans amb amics', keep: 'Títol, lloc, data, nota, i el nom de pila i la resposta de cada persona.', who: 'Qualsevol persona amb l’enllaç, o només la classe o els amics que triïs.', gone: `${v.plan} dies després del pla.` },
      { id: 'family', title: 'El teu perfil familiar (opcional)', keep: 'El nom de pila d’un pare o mare, les edats dels fills, interessos, idiomes, les classes, les famílies connectades i les setmanes de casal. Mai els noms dels fills.', who: 'Les famílies de la teva classe veuen el teu nom de pila i les edats dels fills. Les famílies amb qui connectes veuen també els interessos i els idiomes. Les setmanes de casal són privades si no les comparteixes amb els amics.', gone: 'Quan toques «Esborrar la meva família». Fins llavors no té data de caducitat. El nom i l’enllaç d’una classe es queden quan les famílies marxen. Els aniversaris van a part, amb la seva pròpia data.' },
    ],
    more: [
      { title: 'Al·lèrgies i altres notes delicades', text: ['Escriu només el que l’amfitrió necessita per cuidar el teu fill o filla. Si l’al·lèrgia és greu, digues-l’hi també en persona.'] },
      { title: 'Qui més hi intervé', text: [
        'La persona que porta Kiddu pot obrir el que hi ha guardat, també les notes, per resoldre problemes.',
        'Netlify allotja el web i guarda aquesta informació als Estats Units. Com qualsevol allotjament, tracta dades tècniques com la teva adreça IP.',
        'Les imatges del mapa venen d’OpenStreetMap, que rep la teva adreça IP quan obres un mapa. WhatsApp i Google Maps només s’obren si els toques.',
        'No venem ni compartim la teva informació per fer publicitat. La IA ens ajuda a llegir agendes públiques; mai no rep la informació de la teva família.'] },
      { title: 'Galetes', text: [`Només les que permeten que aquest mòbil recordi la teva família, els plans i els events, fins a ${v.cookie} dies. Cap et segueix.`] },
      { title: 'Infants', text: ['Kiddu és per a pares i mares. Posa-hi només noms de pila i evita fotos on es reconeguin nens.'] },
    ],
    contactTitle: 'Què pots fer', contact: (to) => `Per veure, corregir o esborrar alguna cosa, escriu a ${to}.`,
    noContact: 'Pots canviar una resposta a la invitació, i l’amfitrió pot esborrar qualsevol resposta o tot l’event. Per a la resta, demana a la família que t’ha passat Kiddu que ho faci arribar a la persona que el porta.',
    rights: 'També pots reclamar a l’Agència Espanyola de Protecció de Dades (aepd.es).', updated: 'Última actualització: 28 de desembre de 2026',
  }),
  es: (v) => ({
    title: 'Notas de privacidad', intro: 'Qué guarda Kiddu, quién puede verlo y cuándo se borra, con palabras claras.',
    keep: 'Guardamos', who: 'Quién lo ve', gone: 'Se borra',
    uses: [
      { id: 'look', title: 'Mirar el mapa', keep: 'Nada sobre ti. Si tocas «Cerca de mí», tu ubicación solo se usa en tu móvil.', who: 'Nadie.', gone: 'No hay nada que borrar.' },
      { id: 'party', title: 'Invitaciones de cumpleaños', keep: 'Lo que escribe el anfitrión (nombres de pila, edad, fecha, lugar, imagen) y lo que responden las familias (si vienen, comida, hermanos, adultos, nombre de pila del padre o la madre, notas y preguntas). De las imágenes se borran los datos de lugar y de cámara.', who: 'Cualquiera con el enlace ve la invitación, los nombres de pila de los niños, quién viene y qué come. La página solo muestra las notas, el número de adultos y el nombre del padre o la madre al anfitrión. Una pregunta la ve todo el mundo cuando el anfitrión la responde.', gone: `${v.party} días después de la fiesta, o antes si el anfitrión la borra.` },
      { id: 'plan', title: 'Planes con amigos', keep: 'Título, lugar, fecha, nota, y el nombre de pila y la respuesta de cada persona.', who: 'Cualquiera con el enlace, o solo la clase o los amigos que elijas.', gone: `${v.plan} días después del plan.` },
      { id: 'family', title: 'Tu perfil familiar (opcional)', keep: 'El nombre de pila de un padre o madre, las edades de los hijos, intereses, idiomas, las clases, las familias conectadas y las semanas de casal. Nunca los nombres de los hijos.', who: 'Las familias de tu clase ven tu nombre de pila y las edades de tus hijos. Las familias con las que conectas ven también los intereses y los idiomas. Las semanas de casal son privadas si no las compartes con tus amigos.', gone: 'Cuando tocas «Borrar mi familia». Hasta entonces no tiene fecha de caducidad. El nombre y el enlace de una clase se quedan cuando las familias se van. Los cumpleaños van aparte, con su propia fecha.' },
    ],
    more: [
      { title: 'Alergias y otras notas delicadas', text: ['Escribe solo lo que el anfitrión necesita para cuidar de tu hijo o hija. Si la alergia es grave, díselo también en persona.'] },
      { title: 'Quién más interviene', text: [
        'La persona que lleva Kiddu puede abrir lo que está guardado, también las notas, para resolver problemas.',
        'Netlify aloja la web y guarda esta información en Estados Unidos. Como cualquier alojamiento, trata datos técnicos como tu dirección IP.',
        'Las imágenes del mapa vienen de OpenStreetMap, que recibe tu dirección IP cuando abres un mapa. WhatsApp y Google Maps solo se abren si los tocas.',
        'No vendemos ni compartimos tu información para publicidad. La IA nos ayuda a leer agendas públicas; nunca recibe la información de tu familia.'] },
      { title: 'Cookies', text: [`Solo las que permiten que este móvil recuerde tu familia, tus planes y tus eventos, hasta ${v.cookie} días. Ninguna te sigue.`] },
      { title: 'Niños y niñas', text: ['Kiddu es para padres y madres. Pon solo nombres de pila y evita fotos en las que se reconozca a niños.'] },
    ],
    contactTitle: 'Qué puedes hacer', contact: (to) => `Para ver, corregir o borrar algo, escribe a ${to}.`,
    noContact: 'Puedes cambiar una respuesta en la invitación, y el anfitrión puede borrar cualquier respuesta o todo el evento. Para lo demás, pide a la familia que te pasó Kiddu que se lo haga llegar a la persona que lo lleva.',
    rights: 'También puedes reclamar ante la Agencia Española de Protección de Datos (aepd.es).', updated: 'Última actualización: 28 de diciembre de 2026',
  }),
};
